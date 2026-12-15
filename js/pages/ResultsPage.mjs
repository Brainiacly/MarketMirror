import { PublicPage } from "../core/PublicPage.mjs";
import { Html } from "../core/Html.mjs";
import { Format } from "../core/Format.mjs";
import { Dialog } from "../components/Dialog.mjs";
import { LineChart } from "../components/LineChart.mjs";
import { ResultViews } from "../components/ResultViews.mjs";
import { PrototypeApi } from "../core/PrototypeApi.mjs";
import { Roadmap } from "../data/Roadmap.mjs";

const BLUE = "#175ca7";
const GREEN = "#137257";
const RED = "#a12424";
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

  #data = {};
  #view = "current";
  #tab = "overview";
  #rows = "year";
  #marketKey = "home";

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
    const columns = [["Month", "month"], ["Data type", "month_data_type"], ["Buying wealth", "buy"], ["Renting wealth", "rent"], ["Home value", "home"],
      ["Loan owed", "loan"], ["Home equity", "home_equity"], ["Buyer's investments", "buyer_investment"], ["Owning cost", "owner_cost"], ["Renting cost", "rent_cost"], ["Stock return", "stock_return"]];
    const cell = (value) => {
      const text = typeof value === "number" ? String(Math.round(value * 10000) / 10000) : String(value ?? "");
      return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    return [columns.map((c) => c[0]).join(","), ...(result.monthly || []).map((row) => columns.map(([, key]) => cell(row[key])).join(","))].join("\n");
  }

  static prototypeData(saved) {
    const pinned = saved.pinned || { ...PrototypeApi.emptyResult(PrototypeApi.defaultBody()), id: "pinned-preview" };
    const result = saved.result || { ...PrototypeApi.emptyResult(PrototypeApi.defaultBody({ loan: "fha" })), id: "current-preview" };
    return { ...saved, pinned, result };
  }

  start() {
    this.#data = this.isPrototype ? ResultsPage.prototypeData(this.session.load()) : this.session.load();
    if (this.isPrototype) {
      this.byId("prototypeNote").hidden = false;
      this.byId("prototypeNote").textContent = "In the working site, this page fills in after you select Compare, and Scenario 1 appears after you pin a scenario. The values are calculated starting in Week 2.";
    }
    if (!this.#data.result) {
      this.byId("noResults").hidden = false;
      return;
    }
    this.#bindEvents();
    this.byId("survey").hidden = Boolean(this.#data.surveyDone);
    this.byId("report").hidden = false;
    this.#renderSummary();
  }

  #scenarios() {
    const pinned = this.#data.pinned;
    const current = this.#data.result;
    return { pinned, current, two: Boolean(pinned) && pinned.id !== current.id };
  }

  #selected() {
    return this.#view === "pinned" ? this.#data.pinned : this.#data.result;
  }

  #renderSummary() {
    const { pinned, two } = this.#scenarios();
    this.byId("scenarioSwitch").hidden = !pinned;
    this.byId("show-2").disabled = this.byId("show-both").disabled = !two;
    this.byId("switchNote").textContent = two ? "" : "Change your inputs on Compare and select Compare to create Scenario 2. Then you can compare the two.";
    this.byId("show-1").setAttribute("aria-selected", String(this.#view === "pinned"));
    this.byId("show-2").setAttribute("aria-selected", String(this.#view === "current"));
    this.byId("show-both").setAttribute("aria-selected", String(this.#view === "both"));
    this.byId("pinScenario").textContent = pinned ? (two ? "Unpin scenario 1" : "Unpin scenario") : "Pin scenario";
    this.byId("single").hidden = this.#view === "both";
    this.byId("both").hidden = this.#view !== "both";
    this.byId("details").hidden = this.#view === "both";
    if (this.#view === "both") {
      this.byId("scenarioContext").textContent = "Scenario 1 and Scenario 2 side by side.";
      this.byId("both").innerHTML = ResultViews.sideBySide(this.#data.pinned, this.#data.result);
      this.byId("pinnedBadge").hidden = true;
      return;
    }
    const result = this.#selected();
    this.byId("pinnedBadge").hidden = !(pinned && result.id === pinned.id);
    this.byId("scenarioContext").textContent = ResultViews.context(result);
    this.byId("headline").textContent = result.summary;
    this.byId("metrics").innerHTML = ResultViews.metrics(result);
    this.byId("notices").innerHTML = ResultViews.notices(result);
    this.byId("explanation").textContent = ResultViews.EXPLANATION;
    this.#renderTab();
  }

  #chartWidth() {
    return (this.byId("chart").clientWidth || 720) - 18;
  }

  #renderTab() {
    const result = this.#selected();
    const spec = TABS[this.#tab];
    for (const key of Object.keys(TABS)) {
      this.byId(`tab-${key}`).setAttribute("aria-selected", String(key === this.#tab));
      this.byId(`tab-${key}`).tabIndex = key === this.#tab ? 0 : -1;
    }
    this.byId("panel").setAttribute("aria-labelledby", `tab-${this.#tab}`);
    this.byId("panelTitle").textContent = spec.title;
    this.byId("panelNote").textContent = spec.note;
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
    this.byId("readout").textContent = "Select a point on the graph to see its month and values.";
    LineChart.attachReadout(this.byId("chart").querySelector("svg"), this.byId("readout"), months.length, describe);
  }

  #renderPath(spec, monthly, months, shownRows) {
    const series = spec.series.map(([name, key, color]) => ({ name, color, values: monthly.map((m) => m[key]) }));
    const kinds = monthly.map(ResultsPage.kindOf);
    this.byId("chart").innerHTML = LineChart.render({ months, series, kinds, format: Format.compactMoney, title: spec.title, width: this.#chartWidth() });
    this.byId("legend").innerHTML = LineChart.legend(series, { forecast: kinds.includes("Forecast"), estimated: kinds.includes("Estimated") });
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
      months, series: [{ name, values, color: BLUE }], kinds, format: axis, title: `${name} by month`, width: this.#chartWidth(),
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

  #save(name, blob) {
    const url = URL.createObjectURL(blob);
    const link = this.document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    URL.revokeObjectURL(url);
  }

  #reportResult() {
    return this.#view === "both" ? this.#data.result : this.#selected();
  }

  async #downloadReport() {
    const status = this.byId("reportStatus");
    status.textContent = "Preparing your report…";
    status.className = "status busy";
    try {
      this.#save("MarketMirror-report.pdf", await this.api.download("/api/report.pdf", this.#reportResult().scenario));
      status.textContent = "Report downloaded.";
    } catch (error) {
      status.textContent = error.message;
    }
    status.className = "status";
  }

  #exportData() {
    const result = this.#reportResult();
    if (result.prototype) {
      this.byId("reportStatus").textContent = "Exporting the monthly values arrives in Week 3: forecasts, reports and status.";
      return;
    }
    this.#save("MarketMirror-monthly.csv", new Blob([ResultsPage.exportCsv(result)], { type: "text/csv" }));
    this.byId("reportStatus").textContent = "Spreadsheet file downloaded.";
  }

  #togglePin() {
    if (this.isPrototype) {
      this.byId("actionStatus").textContent = Roadmap.notReady("Pinning a scenario", 3);
      return;
    }
    if (this.#data.pinned) {
      this.session.store({ pinned: undefined });
      this.#view = "current";
      this.byId("actionStatus").textContent = "Scenario unpinned. Your next calculation will replace it.";
    } else {
      this.session.store({ pinned: this.#data.result });
      this.byId("actionStatus").textContent = "Scenario pinned. Change your inputs on Compare and select Compare to add Scenario 2.";
    }
    this.#data = this.session.load();
    this.#renderSummary();
  }

  #finishSurvey(message) {
    if (this.isPrototype) {
      this.byId("feedbackStatus").textContent = Roadmap.notReady("The survey", 3);
      return;
    }
    this.session.store({ surveyDone: true });
    this.byId("survey").hidden = true;
    this.byId("feedbackStatus").textContent = message;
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
    this.byId("show-1").addEventListener("click", () => { this.#view = "pinned"; this.#renderSummary(); });
    this.byId("show-2").addEventListener("click", () => { this.#view = "current"; this.#renderSummary(); });
    this.byId("show-both").addEventListener("click", () => { this.#view = "both"; this.#renderSummary(); });
    this.byId("pinScenario").addEventListener("click", () => this.#togglePin());
    this.byId("downloadReport").addEventListener("click", () => this.#downloadReport());
    this.byId("previewDownload").addEventListener("click", () => this.#downloadReport());
    this.byId("previewReport").addEventListener("click", () => {
      this.byId("previewBody").innerHTML = ResultViews.reportPreview(this.#reportResult());
      Dialog.open(this.byId("previewDialog"));
    });
    this.byId("exportData").addEventListener("click", () => this.#exportData());
    this.byId("skipSurvey").addEventListener("click", () => this.#finishSurvey(""));
    this.byId("feedback").addEventListener("submit", async (event) => {
      event.preventDefault();
      try {
        await this.api.request("/api/feedback", { answer: this.byId("answer").value });
        this.#finishSurvey("Thank you. Your response was recorded.");
      } catch (error) {
        this.byId("feedbackStatus").textContent = error.message;
      }
    });
  }
}

ResultsPage.boot();
