import { PublicPage } from "../core/PublicPage.mjs";
import { Html } from "../core/Html.mjs";
import { Format } from "../core/Format.mjs";
import { MoneyField } from "../core/MoneyField.mjs";
import { ScenarioDraft } from "../core/ScenarioDraft.mjs";
import { RunHistory } from "../core/RunHistory.mjs";
import { ResultViews } from "../components/ResultViews.mjs";
import { MessageBox } from "../components/MessageBox.mjs";
import { InputRules } from "../core/InputRules.mjs";
import { Controls } from "../components/Controls.mjs";
import { LivePreview } from "../components/LivePreview.mjs";

const { PERCENT, MONEY, FILLED, OVERRIDES } = ScenarioDraft;
const PRIMARY = Object.freeze(["city", "year", "cash", "years", "loan", "term"]);

export class AssumptionsPage extends PublicPage {
  #draft = null;
  #filled = {};
  #busy = false;

  get #form() {
    return this.byId("assumptions");
  }

  get #fields() {
    return this.#form.elements;
  }

  // "Your details": the main values at the top of the Comparison page.
  get #primary() {
    return this.byId("primary").elements;
  }

  static coverageMessage(limit) {
    return `There is not enough market data to run this comparison. It needs data from ${Format.monthName(limit.needed_from)} through ${Format.monthName(limit.needed_through)}, `
      + `and the data covers ${Format.monthName(limit.data_start)} to ${Format.monthName(limit.data_end)}. Choose an earlier starting year or a shorter investment period.`;
  }

  /** FR-MISS-02: why the starting years begin and end where they do, said where the year is chosen. */
  static rangeNote(data) {
    const first = data.data_start, last = data.data_end;
    const published = data.verified_start && data.verified_end ? ` Published data for every series runs from ${Format.monthName(data.verified_start)} to ${Format.monthName(data.verified_end)}.` : "";
    return `Comparisons can run from ${Format.monthName(first)} to ${Format.monthName(last)}. They start where San Diego's market data begins: home prices from the Federal Housing Finance Agency reach back to the mid-1970s, and no earlier month is guessed. `
      + `Rent before 2015 comes from government rent indexes and is labeled estimated, and months after the latest data are forecast, up to 10 years.${published}`;
  }

  /** Table 10, Forecast limit: the comparison uses forecast months past the period the model was tested on, so they are a predictive estimate. */
  static forecastLimitMessage(result) {
    const months = Number(result.beyond_supported_months) || 0;
    const years = Number(result.supported_years) || 0;
    return `The tested forecast ends in ${Format.monthName(result.supported_through)}. The last ${Format.plural(months, "month")} of this comparison `
      + "use the model's predictive estimate, which was not tested that far ahead; the results show it next to the standard baseline. "
      + (years >= 1 ? `A fully tested period from your starting year is up to ${Format.plural(years, "year")}.` : "Choose a later starting year for a fully tested period.");
  }

  /** Buttons for short choices and sliders for percentages; the fields underneath stay the source of truth. */
  #enhanceControls() {
    try {
      if (this.#primary.term.options.length <= 4) Controls.choices(this.#primary.term, (o) => `${o.value} yr`);
      Controls.choices(this.#primary.loan, (o) => ({ conventional: "Conv." })[o.value] || o.textContent);
      Controls.choices(this.#fields.price_tier);
      const slide = { rate_override: [0, 15, 0.05], closing: [0, 10, 0.1], tax: [0, 5, 0.05], maintenance: [0, 5, 0.1], selling: [0, 12, 0.1] };
      for (const [name, [min, max, step]] of Object.entries(slide)) Controls.slider(this.#fields[name] || this.byId(`f-${name}`), { min, max, step });
    } catch { /* plain fields still work */ }
  }

  async start() {
    new LivePreview(this.document).start();   // Sidebar view only; hidden otherwise
    this.#draft = new ScenarioDraft(this.session);
    // One comparison page: your details, then the assumptions (collapsed), then Run comparison.
    if (!this.#draft.started) this.#draft.saveInputs(this.#draft.inputs);
    // Assumptions stay collapsed by default, even when arriving from "Change details or assumptions".
    for (const name of MONEY) MoneyField.attach(this.#fields[name]);
    MoneyField.attach(this.#primary.cash);
    MoneyField.attach(this.byId("f-monthly_budget"));
    await this.#loadPrimary();
    if (InputRules.cashProblem(this.#primary.cash.value) === "") this.#draft.saveInputs(Object.fromEntries(PRIMARY.map((name) => [name, this.#primary[name].value])));
    this.showPrototypeNote("System values are filled in from market data starting in Week 2, so each field is empty for now. You can type your own values, and Reset to default clears them.");
    this.#fillYearsInHome();
    this.#fields.price_tier.value = this.#draft.assumptions.price_tier;
    await this.#loadDefaults();
    this.#restore();
    this.#restoreBudget();
    this.#explainRate();
    this.#budgetLabel();
    this.#enhanceControls();
    this.#bindEvents();
  }

  async #loadPrimary() {
    // Fill what needs no server data first, so anything typed while the dates load is kept.
    const early = this.#draft.inputs;
    for (const name of ["city", "cash", "loan", "term"]) {
      const field = this.#primary[name];
      if ([...(field.options || [{ value: early[name] }])].some((o) => o.value === String(early[name]))) field.value = early[name];
    }
    MoneyField.refresh(this.#primary.cash);
    const fill = (select, values, label) => {
      select.innerHTML = values.map((v) => `<option value="${Html.escape(v)}">${Html.escape(label(v))}</option>`).join("");
    };
    try {
      const data = await this.api.request("/api/data");
      this.#minimums = data.minimum_cash || {};
      this.#margin = Number.isFinite(data.low_cash_margin) ? data.low_cash_margin : 10000;
      fill(this.#primary.year, InputRules.years(data), String);
      const terms = Array.isArray(data.loan_terms) ? data.loan_terms.map(Number).filter((t) => Number.isInteger(t) && t >= 5 && t <= 50) : [];
      if (terms.length) {
        const keep = this.#primary.term.value;
        fill(this.#primary.term, terms.map(String), (v) => InputRules.termLabel(v));
        this.#primary.term.value = terms.includes(Number(keep)) ? keep : String(terms.includes(30) ? 30 : terms[terms.length - 1]);
      }
      this.byId("dataRange").textContent = AssumptionsPage.rangeNote(data);
    } catch (error) {
      fill(this.#primary.year, [String(this.#draft.inputs.year)], String);
      this.byId("dataRange").textContent = error.connection ? "Dates could not be loaded. Select Try again at the top of the page." : "Dates could not be loaded. Refresh the page to try again.";
      if (!error.connection) this.say("primaryStatus", error.message, "error");
    }
    fill(this.#primary.years, Array.from({ length: ScenarioDraft.LONGEST_PERIOD }, (_, i) => String(i + 1)), (v) => Format.plural(Number(v), "year"));
    const inputs = { ...this.#draft.inputs, ...this.#typed() };
    for (const name of ["year", "years", "term"]) {
      const field = this.#primary[name];
      if ([...(field.options || [{ value: inputs[name] }])].some((o) => o.value === String(inputs[name]))) field.value = inputs[name];
    }
    MoneyField.refresh(this.#primary.cash);
    this.#primaryNotes();
  }

  // Values typed before the dates finished loading.
  #typed() {
    return Object.fromEntries(["city", "cash", "loan", "term"].map((name) => [name, this.#primary[name].value]));
  }

  #minimums = {};
  #margin = 10000;

  /** What a typed home price or closing cost changes in the minimum. */
  #overrides() {
    const a = this.#draft.assumptions;
    const price = MoneyField.number(String(a.price_override ?? ""));
    const closing = String(a.closing ?? "").trim();
    return { price: Number.isFinite(price) && price > 0 ? price : undefined, closingRate: closing === "" || !Number.isFinite(Number(closing)) ? undefined : Number(closing) / 100 };
  }

  #minimum() {
    const tier = this.#draft.assumptions.price_tier || "";
    return InputRules.minimumFor(this.#minimums, this.#primary.year.value, tier, this.#primary.loan.value, this.#overrides());
  }

  /** FR-CALC-05: the short minimum line under Total available cash (its working folds out), and the separate low-cash warning in the assumptions before Run. */
  #cashChecks() {
    const line = this.byId("minimumCash");
    const m = this.#minimum();
    if (line) {
      const doc = line.ownerDocument;
      const short = doc.createElement("strong");
      short.textContent = InputRules.minimumShort(this.#primary.year.value, m);
      const more = doc.createElement("details");
      const why = doc.createElement("summary");
      why.textContent = "How";
      const full = doc.createElement("span");
      full.textContent = InputRules.minimumText(this.#primary.year.value, m, !this.#draft.assumptions.price_tier);
      more.append(why, full);
      line.replaceChildren(short, more);
      line.hidden = !m;
    }
    const warn = this.byId("lowCashWarning");
    if (warn) {
      const cash = MoneyField.number(this.#primary.cash.value);
      const short = m && Number.isFinite(cash) && cash < m.total;
      warn.textContent = short ? "" : InputRules.lowCashWarning(this.#minimums, this.#primary.year.value, cash, this.#margin, this.#overrides().closingRate);
      warn.hidden = !warn.textContent;
    }
    return m;
  }

  /** The months a comparison covers: it opens in January of the starting year and ends the same month the chosen number of years later. */
  static periodText(year, years) {
    const y = Number(year), n = Number(years);
    if (!Number.isInteger(y) || !Number.isInteger(n) || n < 1) return "How long the comparison runs.";
    return `Runs from January ${y} to January ${y + n}.`;
  }

  #primaryNotes() {
    const period = this.byId("msg-p_years");
    if (period && !this.document.documentElement?.dataset?.edition?.startsWith?.("week1")) period.textContent = AssumptionsPage.periodText(this.#primary.year.value, this.#primary.years.value);
    this.byId("msg-p_loan").textContent = InputRules.LOAN_NOTES[this.#primary.loan.value] || "";
    this.byId("msg-p_term").textContent = InputRules.termNote(this.#primary.term.value);
    this.#cashChecks();
  }

  #cashValid() {
    const problem = InputRules.cashProblem(this.#primary.cash.value);
    const note = this.byId("msg-p_cash");
    note.textContent = problem || "Include money for closing costs.";
    note.className = problem ? "field-msg error" : "field-msg";
    if (problem) this.#primary.cash.setAttribute("aria-invalid", "true");
    else this.#primary.cash.removeAttribute("aria-invalid");
    return !problem;
  }

  // A change to the main values saves them, then refreshes the system values for the new year, loan and period.
  async #primaryChanged() {
    this.#primaryNotes();
    if (!this.#cashValid()) return;
    this.#draft.saveInputs(Object.fromEntries(PRIMARY.map((name) => [name, this.#primary[name].value])));
    this.#fillYearsInHome();
    this.#save();
    await this.#refreshSystemValues();
    const carried = this.#explainRate();
    this.say("primaryStatus", carried
      ? `Assumptions updated for your details. Your own mortgage rate of ${carried.rate}% is still used; see the note under Mortgage rate.`
      : "Assumptions updated for your details.");
  }

  async #refreshSystemValues() {
    await this.#loadDefaults();
    for (const name of OVERRIDES) {
      if (!this.#draft.assumptions[name]) this.#fields[name].value = this.#system(name);
      MoneyField.refresh(this.#fields[name]);
    }
    this.#markSources();
  }

  #fillYearsInHome() {
    const years = Number(this.#draft.inputs.years);
    const select = this.#fields.years_in_home;
    const chosen = this.#draft.assumptions.years_in_home;
    const values = ["", ...Array.from({ length: Math.max(0, years - 1) }, (_, i) => String(i + 1))];
    select.innerHTML = values.map((v) => `<option value="${v}">${v === "" ? "Whole period" : Format.plural(Number(v), "year")}</option>`).join("");
    select.value = values.includes(String(chosen)) ? String(chosen) : "";
    this.#explainStay();
  }

  static stayNote(stay, years) {
    if (!stay) return "Sell earlier and invest the money for the rest of the period.";
    return `The home is sold after ${Format.plural(stay, "year")}, and the money is invested for the remaining ${Format.plural(years - stay, "year")} of the ${years}-year period.`;
  }

  #explainStay() {
    this.byId("msg-years_in_home").textContent = AssumptionsPage.stayNote(Number(this.#fields.years_in_home.value), Number(this.#draft.inputs.years));
  }

  async #loadDefaults() {
    try {
      const d = await this.api.request("/api/defaults", { ...this.#draft.payload(), price_tier: this.#fields.price_tier.value || "middle" });
      this.#filled = Object.fromEntries(Object.values(FILLED).map((key) => [key, d[key]]));
      this.#draft.saveFilled(this.#filled);
    } catch (error) {
      this.#filled = this.#draft.filled;
      if (!error.connection) this.say("status", error.message, "error");
    }
  }

  #system(name) {
    return ScenarioDraft.display(name, this.#filled[FILLED[name]]);
  }

  #restore() {
    const saved = this.#draft.assumptions;
    for (const name of OVERRIDES) {
      this.#fields[name].value = saved[name] !== "" ? saved[name] : this.#system(name);
      this.#fields[name].placeholder = this.#system(name) === "" && this.isPrototype ? "Filled in from Week 2" : "";
      MoneyField.refresh(this.#fields[name]);
    }
    this.#markSources();
  }

  #isUser(name) {
    return ScenarioDraft.typed(name, this.#fields[name].value, this.#filled[FILLED[name]]);
  }

  #markSources() {
    let changed = false;
    for (const name of OVERRIDES) {
      const user = this.#isUser(name);
      changed ||= user;
      this.byId(`src-${name}`).textContent = user ? "Your value" : "System value";
      this.byId(`src-${name}`).className = `source${user ? " user" : ""}`;
      this.document.querySelector(`[data-reset="${name}"]`).disabled = !user;
    }
    // Change assumptions stays collapsed; its heading says how many values are the visitor's own.
    this.#countOwn();
  }

  /** "2 changed" beside the collapsed heading, counting changed assumptions and the monthly budget. */
  #countOwn() {
    const badge = this.document.getElementById?.("assumptionCount");
    if (!badge) return;
    const own = OVERRIDES.filter((name) => this.#isUser(name)).length + (this.byId("f-use_budget")?.checked ? 1 : 0);
    badge.textContent = own ? `${own} changed` : "";
    badge.hidden = !own;
  }

  /** Monthly budget: the checkbox shows the amount field; unchecked, the budget is kept but not used. */
  #restoreBudget() {
    const box = this.byId("f-use_budget"), amount = this.byId("f-monthly_budget");
    if (!box || !amount) return;
    const saved = this.#draft.assumptions;
    box.checked = saved.use_budget === "on";
    amount.value = saved.monthly_budget || "";
    MoneyField.refresh(amount);
    this.byId("f-budget_inflation").checked = saved.budget_inflation !== "";
    this.byId("f-budget_growth").value = saved.budget_growth || "";
    this.byId("budgetGrowthBox").hidden = this.byId("f-budget_inflation").checked;
    this.byId("budgetBox").hidden = !box.checked;
    this.#countOwn();
  }

  /** "Starting monthly budget" when it rises each year; "Monthly budget (fixed)" when it stays the same. */
  #budgetLabel() {
    const label = this.byId("budgetLabel");
    if (!label) return;
    const inflation = this.byId("f-budget_inflation")?.checked;
    const growth = Number(String(this.byId("f-budget_growth")?.value ?? "").trim() || 0);
    label.textContent = inflation || growth ? "Starting monthly budget ($)" : "Monthly budget, fixed ($)";
  }

  #budgetValid() {
    const box = this.byId("f-use_budget"), amount = this.byId("f-monthly_budget");
    if (!box || !box.checked) return true;
    const value = MoneyField.number(String(amount.value));
    const message = !String(amount.value).trim() ? "Enter your monthly budget, or uncheck the box."
      : !Number.isFinite(value) || value <= 0 ? "Enter an amount above $0." : value > 10000000 ? "Enter $10,000,000 or less." : "";
    const growthField = this.byId("f-budget_growth"), growth = Number(String(growthField.value).trim());
    const growthMessage = this.byId("f-budget_inflation").checked || !String(growthField.value).trim() ? ""
      : !Number.isFinite(growth) ? "Enter a percent, for example 3, or leave it empty." : growth < -20 || growth > 50 ? "Enter a percent from -20 to 50." : "";
    const growthNote = this.byId("msg-budget_growth");
    growthNote.textContent = growthMessage;
    growthNote.className = growthMessage ? "field-msg error" : "field-msg";
    if (growthMessage) growthField.setAttribute("aria-invalid", "true"); else growthField.removeAttribute("aria-invalid");
    const note = this.byId("msg-monthly_budget");
    note.textContent = message;
    note.className = message ? "field-msg error" : "field-msg";
    if (message) amount.setAttribute("aria-invalid", "true"); else amount.removeAttribute("aria-invalid");
    return !message && !growthMessage;
  }

  #saveBudget() {
    const box = this.byId("f-use_budget"), amount = this.byId("f-monthly_budget");
    if (box && amount) this.#draft.saveAssumptions({ use_budget: box.checked ? "on" : "", monthly_budget: String(amount.value),
      budget_inflation: this.byId("f-budget_inflation").checked ? "on" : "", budget_growth: String(this.byId("f-budget_growth").value) });
  }

  #save() {
    this.#saveBudget();
    const values = { price_tier: this.#fields.price_tier.value, years_in_home: this.#fields.years_in_home.value };
    for (const name of OVERRIDES) values[name] = this.#isUser(name) ? this.#fields[name].value : "";
    const before = this.#draft.assumptions;
    const term = String(this.#draft.inputs.term);
    values.rate_term = !values.rate_override ? "" : before.rate_override === values.rate_override && before.rate_term ? before.rate_term : term;
    this.#draft.saveAssumptions(values);
    this.#explainRate();
    this.#cashChecks();
  }

  /** Under the mortgage rate: say plainly when a rate typed for one loan term is still being used for another. */
  #explainRate() {
    const field = this.#fields.rate_override;
    if (!field) return null;
    let note = this.byId("carry-rate_override");
    if (!note) {
      note = this.document.createElement("p");
      note.id = "carry-rate_override";
      note.className = "field-msg carry-note";
      note.setAttribute("role", "status");
      (this.byId("msg-rate_override") || field).after(note);
    }
    const carried = ScenarioDraft.rateCarried(this.#draft.assumptions, this.#draft.inputs.term);
    note.textContent = carried
      ? `You typed ${carried.rate}% for the ${carried.from}-year loan. It is still used for this ${carried.to}-year loan. Select Reset to default to use the ${InputRules.published(carried.to) ? "published" : "calculated"} ${carried.to}-year rate.`
      : "";
    note.hidden = !carried;
    return carried;
  }

  #validate(name) {
    const field = this.#fields[name];
    if (!field || field.tagName === "SELECT") return true;
    let message = "";
    const raw = String(field.value).trim();
    // A number box reports "5%" or "1,5" as empty; without this check the default would be used quietly instead of what was typed.
    if (field.validity?.badInput) message = "Enter just the number, for example 5 for 5%.";
    else if (raw !== "") {
      const value = ScenarioDraft.numberOf(name, raw);
      const min = Number(field.min || field.dataset.moneyMin || 0);
      const max = Number(field.max || field.dataset.moneyMax || 100000000);
      if (!Number.isFinite(value)) message = "Enter a number.";
      else if (value < min || value > max) message = `Enter a value from ${min.toLocaleString("en-US")} to ${max.toLocaleString("en-US")}.`;
    }
    const note = this.byId(`msg-${name}`);
    note.textContent = message;
    note.className = message ? "field-msg error" : "field-msg";
    if (message) field.setAttribute("aria-invalid", "true");
    else field.removeAttribute("aria-invalid");
    return !message;
  }

  #reset(name) {
    this.#fields[name].value = this.#system(name);
    MoneyField.refresh(this.#fields[name]);
    this.#validate(name);
    this.#markSources();
    this.#save();
    const label = this.byId(`f-${name}`).labels?.[0]?.textContent ?? "The field";
    this.say("status", `${label} reset to its default.`);
  }

  /** One saved run holding every price level; Results shows the middle level first with a switch for the others. */
  static allLevels(levels, results) {
    const byTier = Object.fromEntries(levels.map((tier, i) => [tier, results[i]]));
    const shown = byTier.middle || results[0];
    return { ...shown, scenario: { ...shown.scenario, price_tier: "all" }, levels: byTier, level: "middle",
      coverage_limited: results.some((r) => r.coverage_limited), coverage_end: shown.coverage_end,
      beyond_supported_months: Math.max(0, ...results.map((r) => Number(r.beyond_supported_months) || 0)),
      supported_years: Math.min(...results.map((r) => Number(r.supported_years) || 0)) };
  }

  #setBusy(busy) {
    this.#busy = busy;
    const button = this.byId("runComparison");
    button.disabled = busy;
    button.textContent = busy ? "Running…" : "Run comparison";
    if (busy) this.#form.setAttribute("aria-busy", "true");
    else this.#form.removeAttribute("aria-busy");
  }

  async #run(event) {
    event.preventDefault();
    if (this.#busy) return;
    if (!this.#cashValid()) {
      // Input Error (Figure 30): say what needs attention, then return to the field.
      this.byId("inputErrorList").innerHTML = `<li><strong>Total available cash:</strong> ${Html.escape(InputRules.cashProblem(this.#primary.cash.value))}</li>`;
      await MessageBox.show(this.byId("inputError"));
      this.#primary.cash.focus?.();
      return;
    }
    this.#draft.saveInputs(Object.fromEntries(PRIMARY.map((name) => [name, this.#primary[name].value])));
    const valid = [...OVERRIDES.map((name) => this.#validate(name)), this.#budgetValid()].every(Boolean);
    this.#save();
    const minimum = this.#cashChecks();
    const cash = MoneyField.number(this.#primary.cash.value);
    if (valid && minimum && cash < minimum.total) {
      // FR-CALC-05: too little cash for the closing costs and minimum down payment is an input error; no comparison runs.
      this.byId("inputErrorList").innerHTML = `<li><strong>Total available cash:</strong> ${Html.escape(`At least $${Math.round(minimum.total).toLocaleString("en-US")} is needed `
        + `for ${this.#primary.year.value} (${this.#draft.assumptions.price_tier ? `${minimum.tier} price level` : `the ${minimum.tier} price level, the highest of the three that run`}): `
        + `$${Math.round(minimum.down).toLocaleString("en-US")} down payment plus $${Math.round(minimum.closing).toLocaleString("en-US")} closing costs. `
        + `$${Math.round(cash).toLocaleString("en-US")} is $${Math.round(minimum.total - cash).toLocaleString("en-US")} short, so a reliable comparison cannot be completed. `
        + "Enter more cash, choose a lower price level under Change assumptions, or choose a different loan type.")}</li>`;
      await MessageBox.show(this.byId("inputError"));
      this.#primary.cash.focus?.();
      return;
    }
    if (!valid) {
      this.say("status", "Some values need attention. Check the messages under the highlighted fields.", "error");
      const details = this.document.getElementById?.("assumptionDetails");
      if (details && this.#form.querySelector("[aria-invalid=true]")) details.open = true;
      this.#form.querySelector("[aria-invalid=true]")?.focus?.();
      return;
    }
    this.#save();
    this.#setBusy(true);
    this.say("status", "Running your comparison. This usually takes a few seconds.", "busy");
    try {
      const levels = this.#draft.levels();
      const results = [];
      const typedFor = this.#draft.assumptions.rate_override ? Number(this.#draft.assumptions.rate_term || this.#draft.inputs.term) : null;
      for (const tier of levels) {
        const one = await this.api.request("/api/compare", { ...this.#draft.payload(), price_tier: tier });
        results.push(typedFor ? { ...one, rate_typed_for: typedFor } : one);
      }
      const result = levels.length > 1 ? AssumptionsPage.allLevels(levels, results) : results[0];
      if (result.coverage_limited) {
        this.say("status", "");
        this.byId("coverageText").textContent = AssumptionsPage.coverageMessage(result);
        await MessageBox.show(this.byId("coverageLimit"));
        this.#setBusy(false);
        this.byId("runComparison").focus?.();
        return;
      }
      if (Number(result.beyond_supported_months) > 0) {
        this.say("status", "");
        this.byId("forecastLimitText").textContent = AssumptionsPage.forecastLimitMessage(result);
        const years = Number(result.supported_years) || 0;
        const use = this.byId("useSupported");
        if (use) use.hidden = years < 1;
        const choice = await MessageBox.show(this.byId("forecastLimit"));
        if (choice === "supported" && years >= 1) {
          // Shorten the investment period to the longest fully supported one and run again.
          this.#primary.years.value = String(Math.min(years, ScenarioDraft.LONGEST_PERIOD));
          this.#primary.years.dispatchEvent?.(new Event("change", { bubbles: true }));
          this.#setBusy(false);
          return this.#run({ preventDefault() {} });
        }
        // The button is turned back on first, so focus can return to it (a disabled button cannot take focus).
        if (choice !== "continue") { this.#setBusy(false); this.byId("runComparison").focus?.(); return; }
      }
      new RunHistory(this.session).add(result);
      this.go("results.html");
    } catch (error) {
      this.say("status", error.connection ? "Not run: Market Mirror is temporarily unavailable. Your values are still here; see the message at the top of the page." : `${error.message} Your values are still here.`, "error");
    } finally {
      this.#setBusy(false);
    }
  }

  #bindEvents() {
    this.#form.addEventListener("submit", (event) => this.#run(event));
    this.byId("f-use_budget")?.addEventListener("change", (event) => {
      this.byId("budgetBox").hidden = !event.target.checked;
      if (event.target.checked) this.byId("f-monthly_budget").focus?.();
      else { this.byId("msg-monthly_budget").textContent = ""; this.byId("f-monthly_budget").removeAttribute("aria-invalid"); }
      this.#saveBudget();
      this.#countOwn();
    });
    this.byId("f-monthly_budget")?.addEventListener("input", () => { this.#budgetValid(); this.#saveBudget(); });
    this.byId("f-budget_inflation")?.addEventListener("change", (event) => {
      this.byId("budgetGrowthBox").hidden = event.target.checked;
      this.#budgetLabel();
      this.#budgetValid(); this.#saveBudget();
    });
    this.byId("f-budget_growth")?.addEventListener("input", () => { this.#budgetLabel(); this.#budgetValid(); this.#saveBudget(); });
    for (const button of this.document.querySelectorAll("[data-reset]")) {
      button.addEventListener("click", () => this.#reset(button.dataset.reset));
    }
    this.#form.addEventListener("input", (event) => {
      const name = event.target?.name;
      if (OVERRIDES.includes(name)) this.#validate(name);
      if (!this.#form.querySelector("[aria-invalid=true]") && this.byId("status").classList.contains("error")) this.say("status", "");
      this.#markSources();
      this.#save();
    });
    this.#fields.years_in_home.addEventListener("change", () => {
      this.#explainStay();
      this.#save();
    });
    this.#fields.price_tier.addEventListener("change", async () => {
      this.#save();
      await this.#refreshSystemValues();
    });
    const primary = this.byId("primary");
    primary.addEventListener("change", () => this.#primaryChanged());
    // Enter in any of the main fields runs the comparison, the same as the Run comparison button.
    primary.addEventListener("submit", (event) => { event.preventDefault(); this.#form.requestSubmit?.(this.byId("runComparison")); });
    this.#primary.cash.addEventListener("input", () => this.#cashChecks());
  }
}

AssumptionsPage.boot();
