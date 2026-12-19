import { PublicPage } from "../core/PublicPage.mjs";
import { Html } from "../core/Html.mjs";
import { Format } from "../core/Format.mjs";
import { LineChart } from "../components/LineChart.mjs";
import { ResultViews } from "../components/ResultViews.mjs";
import { PrototypeApi } from "../core/PrototypeApi.mjs";
import { Roadmap } from "../data/Roadmap.mjs";
import { RunHistory } from "../core/RunHistory.mjs";

const BLUE = "#2b7de9";
const GREEN = "#14a77b";
const RED = "#e0525a";
const GOLD = "#e3a21a";
const PURPLE = "#8b5cf6";
const STYLES = Object.freeze(["line", "area", "bars", "pie"]);
const SERIES_NAMES = Object.freeze({ home: "Home value", rent: "Rent", stock: "Stock market return", cpi: "Consumer Price Index" });

const TABS = Object.freeze({
  overview: {
    title: "Value of each path",
    note: "Ending wealth of each path over the comparison period, and the difference between them.",
    series: [["Buying", "buy", BLUE], ["Renting", "rent", GREEN]],
    columns: [
      ["Buying wealth", (r) => Format.money(r.buy)],
      ["Renting wealth", (r) => Format.money(r.rent)],
      ["Difference (buying − renting)", (r) => Format.money(Number.isFinite(r.buy) && Number.isFinite(r.rent) ? r.buy - r.rent : NaN)]
    ]
  },
  housing: {
    title: "Monthly housing costs",
    note: "What each path spends on housing each month, and in total. The cheaper path invests the difference.",
    series: [["Owning", "owner_cost", BLUE], ["Renting", "rent_cost", GREEN]],
    columns: [
      ["Owning cost", (r) => Format.money(r.owner_cost)],
      ["Renting cost", (r) => Format.money(r.rent_cost)],
      ["Owning total to date", (r) => Format.money(r.owner_total)],
      ["Renting total to date", (r) => Format.money(r.rent_total)],
      ["Invested that month", (r) => r.owner_cost > r.rent_cost ? `${Format.money(r.owner_cost - r.rent_cost)} by renter` : r.rent_cost > r.owner_cost ? `${Format.money(r.rent_cost - r.owner_cost)} by owner` : "—"]
    ]
  },
  investments: {
    title: "Investment portfolios",
    note: "Money each path invested, what it earned, and the value of each portfolio.",
    series: [["Buyer's investments", "buyer_investment", BLUE], ["Renter's investments", "rent", GREEN]],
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
      if (!known) return { ...row, owner_total: null, rent_total: null };
      owner += row.owner_cost;
      rent += row.rent_cost;
      return { ...row, owner_total: owner, rent_total: rent };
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
    this.#renderSummary();
    this.#compareWith(history);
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

  #renderSummary() {
    const result = this.#run;
    this.byId("runBadge").textContent = `Run ${result.number}`;
    this.byId("scenarioContext").textContent = ResultViews.context(result);
    this.byId("headline").textContent = result.summary;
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

  /** Ending breakdowns for the pie view of each tab. */
  #rings(monthly) {
    const result = this.#run, last = monthly[monthly.length - 1] || {};
    const sum = (key) => monthly.reduce((t, m) => t + (Number(m[key]) || 0), 0);
    const buyerStart = Number(result.initial_buyer_investment) || 0, renterStart = Number(result.initial_renter_investment) || 0;
    switch (this.#tab) {
      case "overview": return [
        { name: "Buying: what the wealth is made of", center: "Buying wealth", total: last.buy, slices: [
          { name: "Home equity after selling costs", value: last.equity, color: BLUE }, { name: "Investments", value: last.buyer_investment, color: GOLD }] },
        { name: "Renting: what the wealth is made of", center: "Renting wealth", total: last.rent, slices: [
          { name: "Starting cash", value: renterStart, color: GREEN }, { name: "Money added", value: sum("renter_contribution"), color: PURPLE }, { name: "Market growth", value: sum("renter_gain"), color: GOLD }] }];
      case "housing": return [
        { name: "Total spent on housing", center: "Both paths", total: (last.owner_total || 0) + (last.rent_total || 0), slices: [
          { name: "Owning", value: last.owner_total, color: BLUE }, { name: "Renting", value: last.rent_total, color: GREEN }] }];
      case "investments": return [
        { name: "Buyer's portfolio", center: "Ending value", total: last.buyer_investment, slices: [
          { name: "Left after buying", value: buyerStart, color: BLUE }, { name: "Money added", value: sum("owner_contribution"), color: PURPLE }, { name: "Market growth", value: sum("buyer_gain"), color: GOLD }] },
        { name: "Renter's portfolio", center: "Ending value", total: last.rent, slices: [
          { name: "Starting cash", value: renterStart, color: GREEN }, { name: "Money added", value: sum("renter_contribution"), color: PURPLE }, { name: "Market growth", value: sum("renter_gain"), color: GOLD }] }];
      default: return [
        { name: "Home value at the end", center: "Home value", total: last.home, slices: [
          { name: "Loan still owed", value: last.loan, color: RED }, { name: "Selling costs", value: last.selling_cost, color: GOLD }, { name: "Equity after selling", value: last.equity, color: GREEN }] }];
    }
  }

  #renderPath(spec, monthly, months, shownRows) {
    const series = spec.series.map(([name, key, color]) => ({ name, color, values: monthly.map((m) => m[key]) }));
    const kinds = monthly.map(ResultsPage.kindOf);
    if (this.#style === "pie") {
      this.byId("chart").innerHTML = LineChart.donuts(this.#rings(monthly), { format: Format.money, title: spec.title });
      this.byId("legend").innerHTML = '<p class="note">Values at the end of the comparison. Point at a slice for its amount and share.</p>';
    } else {
      this.byId("chart").innerHTML = LineChart.render({ months, series, kinds, format: Format.compactMoney, title: spec.title, width: this.#chartWidth(), style: this.#style });
      this.byId("legend").innerHTML = LineChart.legend(series, { forecast: kinds.includes("Forecast"), estimated: kinds.includes("Estimated") });
    }
    this.byId("table").innerHTML = Html.table(spec.title, [{ title: "Month" }, ...spec.columns.map(([title]) => ({ title, num: true })), { title: "Type" }],
      shownRows.map((m) => [Html.escape(Format.monthName(m.month)), ...spec.columns.map(([, get]) => Html.escape(get(m))), Html.tag(ResultsPage.kindOf(m))]), { raw: true });
    return (i) => `${Format.monthName(months[i])}: ${series.map((s) => `${s.name} ${Format.money(s.values[i])}`).join(", ")} (${kinds[i]}).`;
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
    this.byId("legend").innerHTML = LineChart.legend([{ name, color: BLUE }], { forecast: kinds.includes("Forecast"), estimated: kinds.includes("Estimated") });
    this.byId("table").innerHTML = Html.table(`${name} by month`, [{ title: "Month" }, { title: name, num: true }, { title: "Type" }, { title: "Low", num: true }, { title: "High", num: true }, { title: "Method" }],
      shownRows.map((m) => {
        const range = ranges.get(m.month);
        const value = ResultsPage.marketValue(m, key);
        const info = m.market_provenance?.[key] || {};
        const kind = ResultsPage.marketKind(m, key);
        return [Html.escape(Format.monthName(m.month)), Number.isFinite(value) ? Html.escape(format(value)) : "—", Html.tag(kind),
          range ? Html.escape(format(range.low)) : "—", range ? Html.escape(format(range.high)) : "—",
          Html.escape(info.method || (kind === "Forecast" ? info.method_name || "Forecast" : "—"))];
      }), { raw: true });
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
    this.byId("exportYearly").addEventListener("click", () => this.#exportYearly());
  }
}

ResultsPage.boot();
