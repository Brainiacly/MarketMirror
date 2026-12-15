import { PublicPage } from "../core/PublicPage.mjs";
import { Html } from "../core/Html.mjs";
import { Format } from "../core/Format.mjs";
import { MoneyField } from "../core/MoneyField.mjs";
import { Tabs } from "../components/Tabs.mjs";
import { ResultViews } from "../components/ResultViews.mjs";
import { PrototypeApi } from "../core/PrototypeApi.mjs";
import { Roadmap } from "../data/Roadmap.mjs";

const PERCENT = Object.freeze(["closing", "selling", "tax", "maintenance"]);
const MONEY = Object.freeze(["price_override", "rent_override", "insurance", "renter_insurance"]);
const FILLED = Object.freeze({
  price_override: "home", rate_override: "rate", rent_override: "rent", closing: "closing", selling: "selling",
  tax: "tax", maintenance: "maintenance", insurance: "insurance", renter_insurance: "renter_insurance"
});
const ASSUMPTIONS = Object.freeze(Object.keys(FILLED));
const DEFAULT_CASH = "80,000";
const DEFAULT_START = "2016-01";

export class ComparePage extends PublicPage {
  static LOAN_NOTES = Object.freeze({
    conventional: "Needs at least 3% down. Mortgage insurance is added with less than 20% down.",
    fha: "Needs at least 3.5% down. Adds an upfront fee and yearly mortgage insurance.",
    va: "For eligible service members and veterans. No down payment is required; a funding fee is added. Eligibility is not checked."
  });

  static TERM_NOTES = Object.freeze({
    "30": "Lower monthly payments; more interest over the life of the loan.",
    "15": "Higher monthly payments; less interest over the life of the loan."
  });

  #options = {};
  #filled = {};
  #busy = false;
  #categories = null;

  get #form() {
    return this.byId("scenario");
  }

  get #fields() {
    return this.#form.elements;
  }

  static round(value, digits = 2) {
    return Math.round(value * 10 ** digits) / 10 ** digits;
  }

  async start() {
    for (const name of ["cash", ...MONEY]) MoneyField.attach(this.#fields[name]);
    this.#categories = new Tabs(this.document, this.byId("categoryTabs")).start();
    this.#bindEvents();
    await this.#restore();
  }

  #say(text, kind = "") {
    this.byId("status").textContent = text;
    this.byId("status").className = `status ${kind}`;
  }

  #limits() {
    const f = this.#fields;
    return this.#options?.[f.city.value]?.[f.price_tier.value]?.[f.term.value] || {};
  }

  #firstMonth(year) {
    return Object.keys(this.#limits()).sort().find((month) => month.startsWith(`${year}-`));
  }

  #startKey() {
    return this.#firstMonth(this.byId("startYear").value) || "";
  }

  #duration() {
    return Number(this.byId("periodYears").value) * 12;
  }

  #fill(select, values, label, chosen) {
    select.innerHTML = values.map((value) => `<option value="${Html.escape(value)}">${Html.escape(label(value))}</option>`).join("");
    if (values.map(String).includes(String(chosen))) select.value = String(chosen);
    else if (values.length) select.value = String(values[0]);
    select.disabled = values.length === 0;
  }

  #updateDates(preferStart, preferMonths, explain = true) {
    const all = this.#limits();
    const f = this.#fields;
    const years = [...new Set(Object.keys(all).sort().map((month) => Number(month.slice(0, 4))))].filter((year) => all[this.#firstMonth(year)] >= 12);
    this.byId("msg-period").textContent = "";
    if (!years.length) {
      for (const id of ["startYear", "periodYears"]) this.#fill(this.byId(id), [], String);
      this.byId("dateAvailability").textContent = "No comparison years are available for these choices. Try another loan term or price level.";
      this.#refreshButtons();
      return;
    }
    const current = Number(this.byId("startYear").value);
    const wantedYear = preferStart && years.includes(Number(preferStart.slice(0, 4))) ? Number(preferStart.slice(0, 4))
      : years.includes(current) ? current : years.includes(2016) ? 2016 : years[0];
    this.#fill(this.byId("startYear"), years, String, wantedYear);
    const maxYears = Math.floor(all[this.#startKey()] / 12);
    const asked = Math.round((preferMonths || this.#duration() || 120) / 12);
    this.#fill(this.byId("periodYears"), Array.from({ length: maxYears }, (_, i) => i + 1), (v) => Format.plural(v, "year"), Math.min(maxYears, Math.max(1, asked)));
    if (explain && asked > maxYears) {
      this.byId("msg-period").textContent = `Changed to ${Format.plural(maxYears, "year")}: a comparison starting in ${this.byId("startYear").value} can run at most ${Format.plural(maxYears, "year")} with the available data.`;
    }
    const stays = Number(this.byId("periodYears").value);
    const stay = f.years_in_home.value;
    this.#fill(f.years_in_home, ["", ...Array.from({ length: Math.max(0, stays - 1) }, (_, i) => i + 1)], (v) => (v === "" ? "Whole period" : Format.plural(v, "year")), stay);
    f.years_in_home.disabled = false;
    this.byId("dateAvailability").textContent = this.api.isPrototype
      ? "Every starting year and period is offered in this prototype. Only years with market data are offered once data is connected in Week 2."
      : `Starting years ${years[0]} to ${years.at(-1)} have data. Starting in ${this.byId("startYear").value}, the investment period can be up to ${Format.plural(maxYears, "year")}.`;
    this.#refreshButtons();
  }

  #shown(name) {
    const value = this.#filled[FILLED[name]];
    if (value === undefined || value === null) return "";
    if (PERCENT.includes(name)) return String(ComparePage.round(value * 100, 4));
    if (MONEY.includes(name)) return String(Math.round(value));
    return String(ComparePage.round(value, 2));
  }

  #numberOf(name) {
    return MONEY.includes(name) ? MoneyField.number(this.#fields[name].value) : Number(this.#fields[name].value);
  }

  #isUser(name) {
    const raw = this.#fields[name].value;
    const system = this.#filled[FILLED[name]];
    if (raw === "" || system === undefined || system === null) return false;
    let value = this.#numberOf(name);
    if (PERCENT.includes(name)) value /= 100;
    const tolerance = MONEY.includes(name) ? 0.5 : name === "rate_override" ? 0.005 : 1e-7;
    return !(Math.abs(value - system) <= tolerance);
  }

  #markSources() {
    for (const name of ASSUMPTIONS) {
      const user = this.#isUser(name);
      this.byId(`src-${name}`).textContent = user ? "Your value" : "System value";
      this.byId(`src-${name}`).className = `source${user ? " user" : ""}`;
      this.document.querySelector(`[data-reset="${name}"]`).disabled = !user;
    }
  }

  #showFilled(names = ASSUMPTIONS) {
    for (const name of names) {
      this.#fields[name].value = this.#shown(name);
      MoneyField.refresh(this.#fields[name]);
      this.#validate(name);
    }
    this.#markSources();
  }

  async #loadDefaults() {
    if (!Object.keys(this.#limits()).length) return;
    try {
      const d = await this.api.request("/api/defaults", this.#payload(true));
      const user = Object.fromEntries(ASSUMPTIONS.filter((name) => this.#isUser(name)).map((name) => [name, this.#fields[name].value]));
      this.#filled = {
        home: d.home, rate: d.rate, rent: d.rent, closing: d.closing, selling: d.selling,
        tax: d.tax, maintenance: d.maintenance, insurance: d.insurance, renter_insurance: d.renter_insurance
      };
      this.#showFilled(ASSUMPTIONS.filter((name) => !(name in user)));
      this.byId("filledNote").textContent = this.api.isPrototype
        ? "System values for each starting year are filled in here once market data is connected in Week 2. You can type your own values now."
        : `System values are for ${Format.monthName(this.#startKey())}. Change any value you know; Reset field restores the system value.`;
    } catch (error) {
      this.#say(error.message, "error");
    }
  }

  #validate(name) {
    const field = this.#fields[name];
    if (!field || field.tagName === "SELECT") return true;
    let message = "";
    const raw = field.value.trim();
    if (name === "cash") {
      if (raw === "") message = "Enter your total available cash.";
      else if (!Number.isFinite(MoneyField.number(raw))) message = "Enter a dollar amount, such as 80,000.";
    } else if (raw !== "") {
      const value = this.#numberOf(name);
      const min = Number(field.min || 0);
      const max = Number(field.max || 100000000);
      if (!Number.isFinite(value)) message = "Enter a number.";
      else if (value < min || value > max) message = `Enter a value from ${min} to ${max}.`;
    }
    const note = this.byId(`msg-${name}`);
    if (message) {
      note.textContent = message;
      note.className = "field-msg error";
      field.setAttribute("aria-invalid", "true");
    } else {
      field.removeAttribute("aria-invalid");
      if (note.classList.contains("error")) {
        note.textContent = name === "cash" ? "Include money for closing costs." : "";
        note.className = "field-msg";
      }
    }
    return !message;
  }

  #allValid() {
    return ["cash", ...ASSUMPTIONS].map((name) => this.#validate(name)).every(Boolean);
  }

  #payload(defaultsOnly = false) {
    const f = this.#fields;
    const body = {
      city: f.city.value, year: Number(this.byId("startYear").value), start_month: Number(this.#startKey().slice(5)),
      duration_months: this.#duration(), years: this.#duration() / 12, cash: MoneyField.number(f.cash.value),
      loan: f.loan.value, term: Number(f.term.value), price_tier: f.price_tier.value
    };
    if (defaultsOnly) return body;
    if (f.years_in_home.value) body.years_in_home = Number(f.years_in_home.value);
    for (const name of ASSUMPTIONS) {
      if (!this.#isUser(name)) continue;
      const value = this.#numberOf(name);
      body[name] = PERCENT.includes(name) ? ComparePage.round(value / 100, 6) : value;
    }
    return body;
  }

  #refreshButtons() {
    const ready = Object.keys(this.#limits()).length > 0 && !this.byId("startYear").disabled;
    this.byId("calculate").disabled = this.#busy || !ready;
    this.byId("calculate").title = ready ? "" : "Choose a supported starting year first.";
  }

  #notes() {
    this.byId("msg-loan").textContent = ComparePage.LOAN_NOTES[this.#fields.loan.value];
    this.byId("msg-term").textContent = ComparePage.TERM_NOTES[this.#fields.term.value];
  }

  #save(extra = {}) {
    const inputs = Object.fromEntries([...this.#fields].filter((element) => element.name).map((element) => [element.name, element.value]));
    this.session.store({ inputs, start: this.#startKey(), months: this.#duration(), filled: this.#filled, ...extra });
    if (this.isPrototype && !this.session.load().result) this.#renderSummary();
  }

  #showPrototypeNote(saved) {
    const note = this.byId("prototypeNote");
    note.hidden = !this.isPrototype;
    note.textContent = saved
      ? "Comparison saved. The values in this section are calculated starting in Week 2."
      : "In the working site, this section stays hidden until you select Compare. The values are calculated starting in Week 2.";
  }

  #renderSummary() {
    const data = this.session.load();
    const preview = this.isPrototype && !data.result && this.#startKey() ? PrototypeApi.emptyResult(this.#payload(true)) : null;
    const result = data.result || preview;
    this.byId("summary").hidden = !result;
    if (!result) return;
    this.#showPrototypeNote(Boolean(data.result));
    this.byId("summaryContext").textContent = ResultViews.context(result);
    this.byId("headline").textContent = result.summary;
    this.byId("metrics").innerHTML = ResultViews.metrics(result);
    this.byId("notices").innerHTML = ResultViews.notices(result);
    this.byId("explanation").textContent = ResultViews.EXPLANATION;
    if (this.isPrototype) {
      this.byId("pinnedBadge").hidden = true;
      this.byId("pinScenario").textContent = "Pin scenario";
      this.byId("pinStatus").textContent = "";
      return;
    }
    const pinnedHere = data.pinned && data.pinned.id === result.id;
    this.byId("pinnedBadge").hidden = !pinnedHere;
    const pin = this.byId("pinScenario");
    if (data.pinned && !pinnedHere) {
      pin.textContent = "Unpin scenario 1";
      this.byId("pinStatus").textContent = "Scenario 1 is pinned. View detailed results to see both scenarios or compare them side by side.";
    } else if (pinnedHere) {
      pin.textContent = "Unpin scenario";
      this.byId("pinStatus").textContent = "This scenario is pinned. Change your inputs and select Compare to create a second scenario.";
    } else {
      pin.textContent = "Pin scenario";
      this.byId("pinStatus").textContent = "";
    }
  }

  #markStale() {
    if (this.session.load().result) this.byId("stale").hidden = false;
  }

  #openAssumptions(open) {
    this.byId("assumptions").hidden = !open;
    this.byId("assumptionsToggle").setAttribute("aria-expanded", String(open));
    this.byId("assumptionsToggle").textContent = open ? "Hide assumptions" : "Assumptions";
    this.session.store({ assumptionsOpen: open });
  }

  async #compare(event) {
    event.preventDefault();
    if (this.#busy) return;
    if (!this.#allValid()) {
      this.#say("Some values need attention. Check the messages under the highlighted fields.", "error");
      const bad = this.document.querySelector("#scenario [aria-invalid=true]");
      const panel = bad?.closest?.("[role=tabpanel]");
      if (panel) {
        this.#openAssumptions(true);
        this.#categories.select(panel.id);
      }
      bad?.focus?.();
      return;
    }
    this.#busy = true;
    this.#refreshButtons();
    this.byId("retry").hidden = true;
    this.byId("calculate").textContent = "Processing…";
    this.#form.setAttribute("aria-busy", "true");
    this.#say("Processing your comparison. This usually takes a few seconds.", "busy");
    try {
      const body = this.#payload();
      const check = await this.api.request("/api/cash-check", body).catch(() => undefined);
      if (check?.blocked) {
        this.byId("msg-cash").textContent = check.blocked;
        this.byId("msg-cash").className = "field-msg error";
        this.#fields.cash.setAttribute("aria-invalid", "true");
        this.#say("This comparison cannot be calculated. Increase your available cash or choose a lower home price.", "error");
        return;
      }
      if (check?.warning && !(await this.shell.confirm({ title: "Low available cash", message: check.warning, action: "Compare anyway" }))) {
        this.#say("Not calculated. Change your inputs, or select Compare again.");
        return;
      }
      const result = await this.api.request("/api/compare", body);
      result.id = `${Date.now()}`;
      this.#save({ result });
      this.byId("stale").hidden = true;
      this.#renderSummary();
      this.#say(this.api.isPrototype ? "Comparison saved. Values are calculated starting in Week 2." : "Comparison complete. Your results are below.", "success");
      this.shell.refreshResultsLink();
      this.byId("summary").focus?.();
      this.byId("summary").scrollIntoView?.({ behavior: "smooth", block: "start" });
    } catch (error) {
      this.#say(`${error.message} Your inputs are still here.`, "error");
      this.byId("retry").hidden = false;
    } finally {
      this.#busy = false;
      this.byId("calculate").textContent = "Compare";
      this.#form.removeAttribute("aria-busy");
      this.#refreshButtons();
    }
  }

  async #resetAll() {
    if (this.isPrototype) {
      this.#say(Roadmap.notReady("Resetting all values", 2));
      return;
    }
    const f = this.#fields;
    const changed = ASSUMPTIONS.filter((name) => this.#isUser(name)).length + (f.cash.value !== DEFAULT_CASH ? 1 : 0);
    if (changed && !(await this.shell.confirm({
      title: "Reset all values?",
      message: `This restores the form to its starting state and removes ${Format.plural(changed, "value")} you entered. Your results and pinned scenario are kept.`,
      action: "Reset all",
      danger: true
    }))) return;
    f.cash.value = DEFAULT_CASH;
    f.loan.value = "conventional";
    f.term.value = "30";
    f.price_tier.value = "middle";
    f.years_in_home.value = "";
    MoneyField.refresh(f.cash);
    this.#validate("cash");
    this.#notes();
    this.#updateDates(DEFAULT_START, 120, false);
    await this.#loadDefaults();
    this.#showFilled();
    this.#save();
    this.#markStale();
    this.#say("All values were reset.");
  }

  #togglePin() {
    if (this.isPrototype) {
      this.byId("pinStatus").textContent = Roadmap.notReady("Pinning a scenario", 3);
      return;
    }
    const data = this.session.load();
    if (data.pinned) {
      this.session.store({ pinned: undefined });
      this.#renderSummary();
      this.#say("Scenario unpinned. The next calculation will replace it.");
      return;
    }
    this.session.store({ pinned: data.result });
    this.#renderSummary();
    this.#say("Scenario pinned for this session.");
  }

  #bindEvents() {
    const f = this.#fields;
    this.#form.addEventListener("submit", (event) => this.#compare(event));
    this.byId("retry").addEventListener("click", () => this.#form.requestSubmit());
    for (const button of this.document.querySelectorAll("[data-reset]")) {
      button.addEventListener("click", () => {
        const name = button.dataset.reset;
        this.#showFilled([name]);
        this.#save();
        this.#markStale();
        this.#say(`${this.byId(`f-${name}`).labels?.[0]?.textContent ?? "The field"} reset to its system value.`);
      });
    }
    this.byId("resetAll").addEventListener("click", () => this.#resetAll());
    this.byId("pinScenario").addEventListener("click", () => this.#togglePin());
    this.byId("assumptionsToggle").addEventListener("click", () => {
      const open = this.byId("assumptions").hidden;
      this.#openAssumptions(open);
      if (open) this.byId("assumptions").scrollIntoView?.({ behavior: "smooth", block: "start" });
    });
    this.byId("dismissDisclaimer").addEventListener("click", () => {
      this.byId("disclaimer").hidden = true;
      this.session.store({ disclaimerDismissed: true });
    });
    const refreshDates = async () => {
      this.#notes();
      this.#updateDates(this.#startKey(), this.#duration());
      this.#save();
      this.#markStale();
      await this.#loadDefaults();
      this.#save();
    };
    for (const name of ["city", "price_tier", "term"]) f[name].addEventListener("change", refreshDates);
    f.loan.addEventListener("change", () => {
      this.#notes();
      this.#save();
      this.#markStale();
    });
    this.byId("startYear").addEventListener("change", async () => {
      this.#updateDates(this.#startKey(), this.#duration());
      this.#save();
      this.#markStale();
      await this.#loadDefaults();
      this.#save();
    });
    this.byId("periodYears").addEventListener("change", () => {
      this.#updateDates(this.#startKey(), this.#duration());
      this.#save();
      this.#markStale();
    });
    this.#form.addEventListener("input", (event) => {
      const name = event.target?.name;
      if (name) this.#validate(name);
      this.#markSources();
      this.#save();
      this.#markStale();
    });
  }

  async #restore() {
    const params = new URLSearchParams(this.window.location.search || "");
    if (params.get("expired")) {
      this.session.clear();
      this.byId("expiredNotice").hidden = false;
    }
    const saved = this.session.load();
    if (saved.disclaimerDismissed) this.byId("disclaimer").hidden = true;
    if (saved.assumptionsOpen) this.#openAssumptions(true);
    this.#notes();
    try {
      const data = await this.api.request("/api/data");
      this.#options = data.comparison_month_options || {};
      const upcoming = data.maintenance || [];
      this.byId("maintenanceNotice").hidden = !upcoming.length;
      this.byId("maintenanceNotice").innerHTML = upcoming.map((n) => `<p><strong>${n.active ? "Maintenance in progress" : "Scheduled maintenance"}:</strong> ${Html.escape(Format.displayDates(n.starts_at))} to ${Html.escape(Format.displayDates(n.ends_at))} (UTC). ${Html.escape(n.message)}</p>`).join("");
      for (const [name, value] of Object.entries(saved.inputs || {})) {
        if (this.#fields[name] && name !== "years_in_home") this.#fields[name].value = value;
      }
      MoneyField.refresh(this.#fields.cash);
      this.#notes();
      this.#updateDates(saved.start, saved.months, Boolean(saved.months));
      if (saved.inputs?.years_in_home !== undefined) this.#fields.years_in_home.value = saved.inputs.years_in_home;
      if (saved.filled && Object.keys(saved.filled).length) {
        this.#filled = saved.filled;
        this.#markSources();
      } else {
        await this.#loadDefaults();
      }
      this.#renderSummary();
      if (!Object.keys(this.#limits()).length) this.#say("Comparison data is not available yet. Please check back later.", "error");
      else this.#say(saved.result ? "Your inputs and results from this session are shown." : "Ready. Enter your details and select Compare.");
    } catch (error) {
      this.#say(error.message, "error");
      this.byId("dateAvailability").textContent = "Dates could not be loaded. Refresh the page to try again.";
    }
  }
}

ComparePage.boot();
