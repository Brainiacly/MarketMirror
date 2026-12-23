import { PublicPage } from "../core/PublicPage.mjs";
import { Html } from "../core/Html.mjs";
import { Format } from "../core/Format.mjs";
import { LineChart } from "../components/LineChart.mjs";
import { ResultViews } from "../components/ResultViews.mjs";
import { PrototypeApi } from "../core/PrototypeApi.mjs";
import { Roadmap } from "../data/Roadmap.mjs";
import { RunHistory } from "../core/RunHistory.mjs";
import { Dialog } from "../components/Dialog.mjs";

// Chart colors are theme names (css/base/variables.css); LineChart looks up their current values when it draws.
const BLUE = "var(--chart-buy)";
const GREEN = "var(--chart-rent)";
const RED = "var(--chart-red)";
const GOLD = "var(--chart-gold)";
const PURPLE = "var(--chart-purple)";
const BLUE_LIGHT = "var(--chart-buy-light)";
const GREEN_LIGHT = "var(--chart-rent-light)";
const BLUE_DARK = "var(--chart-buy-dark)";
const BLUE_MID = "var(--chart-buy-mid)";
const BLUE_PALE = "var(--chart-buy-pale)";
const STYLES = Object.freeze(["line", "area", "bars", "pie"]);
const SERIES_NAMES = Object.freeze({ home: "Home value", rent: "Rent", stock: "Stock market return", cpi: "Consumer Price Index" });

const TABS = Object.freeze({
  overview: {
    title: "Value of each path",
    note: "Wealth of each path over time. The shaded space between the lines is how far ahead one path is, in that path's color.",
    series: [["Buying", "buy", BLUE], ["Renting", "rent", GREEN]],
    lead: (d) => (Math.abs(d) < 0.5 ? "Even" : `${d > 0 ? "Buying" : "Renting"} ahead by ${Format.compactMoney(Math.abs(d))}`),
    columns: [
      ["Buying wealth", (r) => Format.money(r.buy)],
      ["Renting wealth", (r) => Format.money(r.rent)],
      ["Ahead", (r) => {
        if (!Number.isFinite(r.buy) || !Number.isFinite(r.rent)) return "—";
        const d = r.buy - r.rent;
        return Math.abs(d) < 0.5 ? "Even" : `${d > 0 ? "Buying" : "Renting"} by ${Format.money(Math.abs(d))}`;
      }]
    ]
  },
  housing: {
    title: "Monthly housing costs",
    note: "Monthly housing cost of each path. The shaded space between the lines is the monthly saving, in the cheaper path's color; that path invests it.",
    series: [["Owning", "owner_cost", BLUE], ["Renting", "rent_cost", GREEN]],
    lowerLeads: true,
    lead: (d) => (Math.abs(d) < 0.5 ? "Same cost" : `${d > 0 ? "Renting" : "Owning"} costs ${Format.compactMoney(Math.abs(d))} less a month`),
    columns: [
      ["Owning cost", (r) => Format.money(r.owner_cost)],
      ["Renting cost", (r) => Format.money(r.rent_cost)],
      ["Owning total to date", (r) => Format.money(r.owner_total)],
      ["Renting total to date", (r) => Format.money(r.rent_total)],
      ["Monthly budget", (r) => (r.budget_mode ? Format.money(r.shared_spending) : "")],
      ["Buyer invested", (r) => Format.money(r.owner_contribution)],
      ["Renter invested", (r) => Format.money(r.renter_contribution)]
    ]
  },
  investments: {
    title: "Investment portfolios",
    note: "Money each path invested, what it earned, and the value of each portfolio.",
    series: [["Buyer", "buyer_investment", BLUE], ["Renter", "rent", GREEN]],
    columns: [
      ["Stock return", (r) => Format.percent(r.stock_return)],
      ["Buyer added", (r) => Format.money(r.owner_contribution)],
      ["Buyer growth", (r) => Format.money(r.buyer_gain)],
      ["Buyer portfolio", (r) => Format.money(r.buyer_investment)],
      ["Renter added", (r) => Format.money(r.renter_contribution)],
      ["Renter growth", (r) => Format.money(r.renter_gain)],
      ["Renter portfolio", (r) => Format.money(r.rent)]
    ]
  },
  equity: {
    title: "Home value, loan and equity",
    note: "The home value, what is still owed on the mortgage, and the equity between them.",
    series: [["Home value", "home", BLUE], ["Loan owed", "loan", RED], ["Equity", "home_equity", GREEN]],
    columns: [
      ["Home value", (r) => Format.money(r.home)],
      ["Loan owed", (r) => Format.money(r.loan)],
      ["Home equity", (r) => Format.money(r.home_equity)],
      ["Equity after selling costs", (r) => Format.money(r.equity)]
    ]
  },
  market: {
    title: "Market data used",
    note: "The market values behind this comparison. Historical values are solid, forecasts are dashed with a shaded range, and estimated values are hollow diamonds."
  }
});

export class ResultsPage extends PublicPage {
  static TABS = TABS;

  #run = null;
  #tab = "overview";
  #rows = "year";
  #marketKey = "home";
  #style = "line";

  static kindOf(row) {
    return row.month_data_type || "Historical";
  }

  static withTotals(rows) {
    let owner = 0;
    let rent = 0;
    return rows.map((row) => {
      const known = Number.isFinite(row.owner_cost) && Number.isFinite(row.rent_cost);
      const difference = Number.isFinite(row.buy) && Number.isFinite(row.rent) ? row.buy - row.rent : null;
      if (!known) return { ...row, owner_total: null, rent_total: null, difference, cost_difference: null };
      owner += row.owner_cost;
      rent += row.rent_cost;
      return { ...row, owner_total: owner, rent_total: rent, difference, cost_difference: row.owner_cost - row.rent_cost };
    });
  }

  static marketValue(row, key) {
    return row.market_provenance?.[key]?.value;
  }

  static marketKind(row, key) {
    return row.market_provenance?.[key]?.classification || ResultsPage.kindOf(row);
  }

  static exportCsv(result) {
    const columns = [["Year", "year"], ["Month ending", "month"], ["Figures", "label"], ["Buying wealth", "buy"], ["Renting wealth", "rent"],
      ["Home value", "home"], ["Loan owed", "loan"], ["Home equity", "home_equity"], ["Buyer's investments", "buyer_investment"],
      ["Owning cost that month", "owner_cost"], ["Rent and insurance that month", "rent_cost"], ["Buyer invested that month", "owner_contribution"],
      ["Renter invested that month", "renter_contribution"], ["Monthly spending (both paths)", "shared_spending"]];
    const cell = (value) => {
      const text = typeof value === "number" ? String(Math.round(value * 10000) / 10000) : String(value ?? "");
      return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    return [columns.map((c) => c[0]).join(","), ...(result.yearly || []).map((row) => columns.map(([, key]) => cell(row[key])).join(","))].join("\n");
  }

  static surveyMessage(answer, prototype) {
    if (answer === "submitted") return prototype ? Roadmap.notReady("Saving survey answers", 3) : "Thank you. Your answer was recorded.";
    return "";
  }

  start() {
    const history = new RunHistory(this.session);
    this.#run = history.current || (this.isPrototype ? PrototypeApi.preview() : null);
    if (!this.#run) {
      this.byId("noResults").hidden = false;
      return;
    }
    this.showPrototypeNote(history.current
      ? "This run is saved for this session. Its values are calculated starting in Week 2."
      : "In the working site, Results opens after Run comparison and stays empty until then. The values are calculated starting in Week 2.");
    const survey = new URLSearchParams(this.window.location.search || "").get("survey");
    this.byId("actionStatus").textContent = ResultsPage.surveyMessage(survey, this.isPrototype);
    this.#bindEvents();
    this.byId("report").hidden = false;
    this.#renderLevels(history);
    this.#renderSummary();
    this.#savedRuns(history);
    this.#compareWith(history);
  }

  // Saved results: how many are kept, which one is showing, and View or Delete for each.
  #savedRuns(history) {
    const box = this.byId("savedRuns");
    if (!box) return;
    const runs = history.runs;
    if (!runs.length) return;
    this.byId("runCount").textContent = RunHistory.count(runs.length);
    this.byId("runList").innerHTML = [...runs].reverse().map((run) => {
      const showing = run.id === this.#run.id;
      return `<li class="${showing ? "showing" : ""}"><span class="run-name">${Html.escape(RunHistory.label(run))}${showing ? ' <span class="tag">Showing</span>' : ""}</span>`
        + `<span class="run-actions">${showing ? "" : `<button type="button" class="btn btn-secondary btn-small" data-view="${Html.escape(run.id)}">View</button>`}`
        + `<button type="button" class="btn btn-danger btn-small" data-delete="${Html.escape(run.id)}" aria-label="Delete ${Html.escape(RunHistory.label(run))}">Delete</button></span></li>`;
    }).join("");
    this.byId("runList").addEventListener("click", (event) => {
      const view = event.target.closest?.("[data-view]");
      if (view) { history.select(view.dataset.view); this.window.location.reload(); return; }
      const del = event.target.closest?.("[data-delete]");
      if (!del) return;
      // Two steps, so a stray click never deletes: the first asks, the second deletes.
      if (del.dataset.armed !== "1") {
        del.dataset.armed = "1"; del.textContent = "Confirm delete";
        setTimeout(() => { if (del.isConnected) { del.dataset.armed = ""; del.textContent = "Delete"; } }, 4000);
        return;
      }
      history.remove(del.dataset.delete);
      this.window.location.reload();
    });
    box.hidden = false;
  }

  // Two drop-downs of this session's runs (Run 1 and Run 2), so any two can be seen side by side in one step.
  #compareWith(history) {
    const box = this.byId("compareWith");
    if (!box) return;
    const runs = history.runs;
    const a = this.byId("compareRunA"), b = this.byId("compareWithRun"), go = this.byId("compareWithGo");
    const options = runs.map((run) => `<option value="${Html.escape(run.id)}">${Html.escape(RunHistory.label(run))}</option>`).join("");
    a.innerHTML = options; b.innerHTML = options;
    const others = runs.filter((run) => run.id !== this.#run.id);
    a.value = others.length ? others.at(-1).id : this.#run.id;
    b.value = this.#run.id;
    const ready = runs.length > 1;
    const link = () => {
      const same = a.value === b.value;
      go.href = `runs.html?a=${encodeURIComponent(a.value)}&b=${encodeURIComponent(b.value)}`;
      go.classList.toggle("disabled", !ready || same);
      go.setAttribute("aria-disabled", String(!ready || same));
      go.textContent = !ready ? "Run again to compare" : same ? "Pick two different runs" : "View side by side";
    };
    a.disabled = b.disabled = !ready;
    a.addEventListener("change", link); b.addEventListener("change", link);
    go.addEventListener("click", (event) => { if (go.getAttribute("aria-disabled") === "true") event.preventDefault(); });
    link();
    box.hidden = false;
  }

  /** A run made for every price level shows one level at a time; the switch changes which level every view shows. */
  static LEVELS = [["lower", "Lower"], ["middle", "Middle"], ["upper", "Upper"]];

  static showLevel(run, tier) {
    return RunHistory.shown(run?.levels ? { ...run, level: tier } : run);
  }

  #renderLevels(history) {
    const box = this.byId("levelSwitch");
    if (!box) return;
    const levels = this.#run.levels;
    box.hidden = !levels;
    if (!levels) return;
    this.#run = RunHistory.shown(this.#run);
    const choices = ResultsPage.LEVELS.filter(([tier]) => levels[tier]).map(([tier, name]) =>
      `<label class="check"><input type="radio" name="level" value="${tier}"${tier === this.#run.level ? " checked" : ""}> ${name}</label>`).join("");
    box.innerHTML = `<legend>Home price level</legend>${choices}<p class="hint">Each level is its own comparison with that level's home price.</p>`;
    box.addEventListener("change", (event) => {
      if (event.target?.name !== "level") return;
      this.#run = ResultsPage.showLevel(this.#run, event.target.value);
      history?.setLevel(this.#run.id, event.target.value);
      this.#renderSummary();
      this.byId("actionStatus").textContent = `Showing the ${event.target.value} price level.`;
    });
  }

  #renderSummary() {
    const result = this.#run;
    this.byId("runBadge").textContent = `Run ${result.number}`;
    this.byId("scenarioContext").textContent = ResultViews.context(result);
    this.byId("headline").textContent = result.summary;
    // In plain words: the server's explanation of this run (runs saved before this feature have none).
    const story = Array.isArray(result.plain_story) ? result.plain_story : [];
    const plain = this.byId("plainWords");
    if (plain) {
      plain.hidden = !story.length;
      this.byId("plainStory").innerHTML = story.map((s) => `<section class="plain-part"><h3>${Html.escape(s.title)}</h3><p>${Html.escape(s.text)}</p></section>`).join("");
    }
    const easy = this.byId("easyBody");
    if (easy) easy.innerHTML = story.length ? this.byId("plainStory").innerHTML : `<p>${Html.escape(result.summary || "")}</p>`;
    const forecast = this.byId("forecastNote");
    if (forecast) {
      const months = Number((result.coverage_counts || {}).Forecast) || 0;
      forecast.hidden = !months;
      forecast.textContent = months ? `Includes ${months} month${months === 1 ? "" : "s"} of forecasts. Forecasts are estimates based on past data, not guarantees.` : "";
    }
    this.byId("metrics").innerHTML = ResultViews.metrics(result);
    this.byId("notices").innerHTML = ResultViews.notices(result);
    const picture = this.byId("picture");
    if (picture) picture.innerHTML = ResultViews.picture(result);
    this.byId("explanation").textContent = ResultViews.EXPLANATION;
    this.#renderTab();
  }

  #chartWidth() {
    return (this.byId("chart").clientWidth || 720) - 18;
  }

  #renderTab() {
    const result = this.#run;
    const spec = TABS[this.#tab];
    for (const key of Object.keys(TABS)) {
      this.byId(`tab-${key}`).setAttribute("aria-selected", String(key === this.#tab));
      this.byId(`tab-${key}`).tabIndex = key === this.#tab ? 0 : -1;
    }
    this.byId("panel").setAttribute("aria-labelledby", `tab-${this.#tab}`);
    this.byId("panelTitle").textContent = spec.title;
    this.byId("panelNote").textContent = spec.note;
    const pieOk = this.#tab !== "market";
    if ((this.#style === "pie" && !pieOk) || this.document.documentElement?.dataset.view === "classic") this.#style = "line";
    for (const name of STYLES) {
      const button = this.byId(`style-${name}`);
      if (!button) continue;
      button.setAttribute("aria-pressed", String(name === this.#style));
      button.hidden = name === "pie" && !pieOk;
    }
    this.byId("marketPicker").hidden = this.#tab !== "market";
    const monthly = ResultsPage.withTotals(result.monthly || []);
    const months = monthly.map((m) => m.month);
    const yearlyMonths = new Set((result.yearly || []).map((y) => y.month));
    const shownRows = this.#rows === "year" ? monthly.filter((m) => yearlyMonths.has(m.month)) : monthly;
    this.byId("rows-year").setAttribute("aria-pressed", String(this.#rows === "year"));
    this.byId("rows-month").setAttribute("aria-pressed", String(this.#rows === "month"));
    this.byId("tableTitle").textContent = `${spec.title}: ${this.#rows === "year" ? "end of each year" : "every month"}`;
    const describe = this.#tab === "market"
      ? this.#renderMarket(result, monthly, months, shownRows)
      : this.#renderPath(spec, monthly, months, shownRows);
    const svg = this.byId("chart").querySelector("svg");
    const interactive = this.#style !== "pie" && svg?.getAttribute("data-empty") !== "true";
    this.byId("readout").textContent = interactive ? "Select a point on the graph to see its month and values." : "";
    this.byId("readout").hidden = !interactive;
    this.byId("detailsNote").textContent = interactive
      ? "Select a tab. Each graph is followed by its table. Select or tap the graph, or use the arrow keys, to read a month."
      : "Select a tab. Each graph is followed by its table.";
    if (interactive) LineChart.attachReadout(svg, this.byId("readout"), months.length, describe);
  }

  /** The pie view: one whole for each tab, split into the parts that make it up. */
  #pie(monthly) {
    const result = this.#run, last = monthly[monthly.length - 1] || {};
    const sum = (key) => monthly.reduce((t, m) => t + (Number(m[key]) || 0), 0);
    const p = result.monthly_picture || {};
    const money = Format.money;
    switch (this.#tab) {
      case "overview": return LineChart.pie({ title: "Ending wealth of both paths", center: "Both paths", total: (last.buy || 0) + (last.rent || 0), format: money,
        note: "Each slice is a share of everything both paths end with, so the two paths can be compared at a glance.",
        slices: [
          { group: "Buying", name: "Home equity after selling costs", value: last.equity, color: BLUE },
          { group: "Buying", name: "Investments", value: last.buyer_investment, color: BLUE_LIGHT },
          { group: "Renting and investing", name: "Investments", value: last.rent, color: GREEN }] });
      case "housing": return LineChart.pie({ title: "Where the housing money went", center: "Total spent", total: sum("owner_cost") + sum("rent_cost"), format: money,
        note: "All monthly housing payments over the period. Loan repaid builds equity; the other owning costs do not. Down payment and closing costs are not included.",
        slices: [
          { group: "Owning", name: "Mortgage interest", value: sum("interest_paid"), color: BLUE_DARK },
          { group: "Owning", name: "Loan repaid (principal)", value: sum("principal_paid"), color: BLUE },
          { group: "Owning", name: "Property tax", value: sum("property_tax"), color: BLUE_MID },
          { group: "Owning", name: "Insurance and upkeep", value: sum("upkeep_insurance"), color: BLUE_PALE },
          { group: "Owning", name: "Mortgage insurance", value: sum("mortgage_insurance"), color: PURPLE },
          { group: "Renting", name: "Rent and renters insurance", value: sum("rent_cost"), color: GREEN }].filter((s) => s.value !== 0) });
      case "investments": {
        const buyIn = (p.buyer_start ?? result.initial_buyer_investment ?? 0) + (p.buyer_added ?? sum("owner_contribution"));
        const rentIn = (p.renter_start ?? result.initial_renter_investment ?? 0) + (p.renter_added ?? sum("renter_contribution"));
        return LineChart.pie({ title: "What the portfolios are made of", center: "Both portfolios", total: (last.buyer_investment || 0) + (last.rent || 0), format: money,
          note: "Money put in is the starting amount plus everything invested monthly; growth is what the market added.",
          slices: [
            { group: "Buyer", name: "Money put in", value: buyIn, color: BLUE },
            { group: "Buyer", name: "Market growth", value: p.buyer_growth ?? sum("buyer_gain"), color: BLUE_LIGHT },
            { group: "Renter", name: "Money put in", value: rentIn, color: GREEN },
            { group: "Renter", name: "Market growth", value: p.renter_growth ?? sum("renter_gain"), color: GREEN_LIGHT }] });
      }
      default: return LineChart.pie({ title: "The home at the end", center: "Home value", total: last.home, format: money,
        note: "What the home is worth, split into what is still owed, the cost of selling, and the owner's equity.",
        slices: [
          { name: "Loan still owed", value: last.loan, color: RED },
          { name: "Selling costs", value: last.selling_cost, color: GOLD },
          { name: "Equity after selling", value: last.equity, color: GREEN }] });
    }
  }


  #renderPath(spec, monthly, months, shownRows) {
    const series = spec.series.map(([name, key, color]) => ({ name, color, values: monthly.map((m) => m[key]) }));
    const kinds = monthly.map(ResultsPage.kindOf);
    if (this.#style === "pie") {
      this.byId("chart").innerHTML = this.#pie(monthly);
      // The pie totals every month, so say how many of them rest on estimated or forecast data.
      const est = monthly.filter((m) => ResultsPage.kindOf(m) === "Estimated").length;
      const fc = monthly.filter((m) => ResultsPage.kindOf(m) === "Forecast").length;
      const parts = [est && `${est} month${est === 1 ? "" : "s"} with estimated data`, fc && `${fc} forecast month${fc === 1 ? "" : "s"}`].filter(Boolean);
      this.byId("legend").innerHTML = parts.length ? `<p class="note">Includes ${parts.join(" and ")} out of ${monthly.length}. Switch to Line or Bars to see which.</p>` : "";
    } else {
      const gap = spec.lead ? { a: 0, b: 1, describe: spec.lead, lowerLeads: Boolean(spec.lowerLeads) } : null;
      this.byId("chart").innerHTML = LineChart.render({ months, series, kinds, format: Format.compactMoney, title: spec.title, width: this.#chartWidth(), style: this.#style, gap });
      let legend = LineChart.legend(series, { forecast: kinds.includes("Forecast"), estimated: kinds.includes("Estimated"), style: this.#style });
      // The final gap in words, under every chart style, so it never sits on top of the lines or labels.
      const end = series[0].values.length - 1;
      if (spec.lead && Number.isFinite(series[0].values[end]) && Number.isFinite(series[1].values[end])) {
        legend = `<p class="lead-line"><strong>${Html.escape(Format.monthName(months[end]))}:</strong> ${Html.escape(spec.lead(series[0].values[end] - series[1].values[end]))}</p>` + legend;
      }
      this.byId("legend").innerHTML = legend;
    }
    const budgetMode = Boolean(this.#run?.monthly_picture?.budget);
    const [cols, cells] = ResultsPage.withoutBlankColumns([{ title: "Month" }, ...spec.columns.map(([title]) => ({ title, num: true })), { title: "Type" }],
      shownRows.map((m) => [Html.escape(Format.monthName(m.month)), ...spec.columns.map(([, get]) => Html.escape(get({ ...m, budget_mode: budgetMode }))), Html.tag(ResultsPage.kindOf(m))]));
    this.byId("table").innerHTML = Html.table(spec.title, cols, cells, { raw: true });
    return (i) => {
      const lead = spec.lead && Number.isFinite(series[0].values[i]) && Number.isFinite(series[1].values[i]) ? `. ${spec.lead(series[0].values[i] - series[1].values[i])}` : "";
      return `${Format.monthName(months[i])}: ${series.map((s) => `${s.name} ${Format.money(s.values[i])}`).join(", ")}${lead} (${kinds[i]}).`;
    };
  }

  /** Leave out columns that have nothing in them for the rows shown (for example forecast ranges in a run with no forecasts). */
  static withoutBlankColumns(columns, rows) {
    const empty = (v) => v === "" || v === "—" || v === undefined || v === null;
    const keep = columns.map((_, i) => i === 0 || rows.some((r) => !empty(r[i])));
    return [columns.filter((_, i) => keep[i]), rows.map((r) => r.filter((_, i) => keep[i]))];
  }

  #renderMarket(result, monthly, months, shownRows) {
    const key = this.#marketKey;
    const name = SERIES_NAMES[key];
    const values = monthly.map((m) => ResultsPage.marketValue(m, key));
    const kinds = monthly.map((m) => ResultsPage.marketKind(m, key));
    const ranges = new Map((result.forecast_ranges || []).filter((x) => x.series === key).map((x) => [x.month, x]));
    const format = key === "stock" ? (v) => Format.percent(v) : key === "cpi" ? (v) => (Number.isFinite(v) ? v.toFixed(1) : "—") : (v) => Format.money(v);
    const axis = key === "home" || key === "rent" ? Format.compactMoney : format;
    this.byId("chart").innerHTML = LineChart.render({
      months, series: [{ name, values, color: BLUE }], kinds, format: axis, title: `${name} by month`, width: this.#chartWidth(), style: this.#style,
      range: { low: months.map((m) => ranges.get(m)?.low), high: months.map((m) => ranges.get(m)?.high) }
    });
    this.byId("legend").innerHTML = LineChart.legend([{ name, color: BLUE }], { forecast: kinds.includes("Forecast"), estimated: kinds.includes("Estimated"), style: this.#style });
    const marketColumns = [{ title: "Month" }, { title: name, num: true }, { title: "Type" }, { title: "Forecast low", num: true }, { title: "Forecast high", num: true }, { title: "Where it comes from" }];
    const marketRows = shownRows.map((m) => {
        const range = ranges.get(m.month);
        const value = ResultsPage.marketValue(m, key);
        const info = m.market_provenance?.[key] || {};
        const kind = ResultsPage.marketKind(m, key);
        return [Html.escape(Format.monthName(m.month)), Number.isFinite(value) ? Html.escape(format(value)) : "—", Html.tag(kind),
          range ? Html.escape(format(range.low)) : "—", range ? Html.escape(format(range.high)) : "—",
          Html.escape(info.method || (kind === "Forecast" ? info.method_name || "Forecast" : kind === "Estimated" ? "Estimated" : "Real downloaded value"))];
      });
    const [mCols, mCells] = ResultsPage.withoutBlankColumns(marketColumns, marketRows);
    this.byId("table").innerHTML = Html.table(`${name} by month`, mCols, mCells, { raw: true });
    return (i) => {
      const info = monthly[i].market_provenance?.[key] || {};
      const how = kinds[i] === "Estimated" ? ` Estimated by ${info.method || "a documented method"}${info.source ? ` from ${ResultViews.SOURCES[info.source] ?? info.source}` : ""}.` : "";
      const range = ranges.get(months[i]);
      return `${Format.monthName(months[i])}: ${name} ${Number.isFinite(values[i]) ? format(values[i]) : "not available"} (${kinds[i]}).${range ? ` Range ${format(range.low)} to ${format(range.high)}.` : ""}${how}`;
    };
  }

  #exportYearly() {
    const result = this.#run;
    if (result.prototype) {
      this.byId("actionStatus").textContent = Roadmap.notReady("Exporting the yearly values as a spreadsheet", 3);
      return;
    }
    const url = URL.createObjectURL(new Blob([ResultsPage.exportCsv(result)], { type: "text/csv" }));
    const link = this.document.createElement("a");
    link.href = url;
    link.download = "MarketMirror-yearly.csv";
    link.click();
    URL.revokeObjectURL(url);
    this.byId("actionStatus").textContent = "Spreadsheet file downloaded.";
  }

  #bindEvents() {
    const tabs = Object.keys(TABS);
    for (const key of tabs) {
      this.byId(`tab-${key}`).addEventListener("click", () => {
        this.#tab = key;
        this.#renderTab();
      });
      this.byId(`tab-${key}`).addEventListener("keydown", (event) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
        if (!step) return;
        event.preventDefault();
        this.#tab = tabs[(tabs.indexOf(key) + step + tabs.length) % tabs.length];
        this.#renderTab();
        this.byId(`tab-${this.#tab}`).focus?.();
      });
    }
    this.byId("rows-year").addEventListener("click", () => { this.#rows = "year"; this.#renderTab(); });
    this.byId("rows-month").addEventListener("click", () => { this.#rows = "month"; this.#renderTab(); });
    this.byId("marketSeries").addEventListener("change", () => { this.#marketKey = this.byId("marketSeries").value; this.#renderTab(); });
    for (const name of STYLES) this.byId(`style-${name}`)?.addEventListener("click", () => { this.#style = name; this.#renderTab(); });
    this.document.addEventListener?.("viewchange", () => { if (this.#run) this.#renderTab(); });
    // Charts draw with the theme's colors, so redraw them when Day, Night or Eye comfort is chosen.
    this.document.addEventListener?.("themechange", () => { if (this.#run) this.#renderTab(); });
    this.byId("exportYearly").addEventListener("click", () => this.#exportYearly());
    const dialog = this.byId("easyDialog");
    this.byId("easyReport")?.addEventListener("click", () => { if (dialog) Dialog.open(dialog); });
    this.byId("easyClose")?.addEventListener("click", () => { if (dialog) Dialog.close(dialog); this.byId("easyReport")?.focus?.(); });
    this.byId("jumpMonthly")?.addEventListener("click", () => { this.#rows = "month"; this.#renderTab(); });
    for (const [id, target, why] of [["jumpCompare", "compareWith", "Run the comparison again with a change to have two runs to compare."], ["jumpSaved", "savedRuns", "Saved runs appear here after your first run."]]) {
      this.byId(id)?.addEventListener("click", (event) => {
        const box = this.byId(target);
        if (box && (box.hidden || box.closest?.("[hidden]"))) { event.preventDefault(); this.byId("actionStatus").textContent = why; }
      });
    }
  }
}

ResultsPage.boot();
