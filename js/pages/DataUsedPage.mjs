/* /js/pages/DataUsedPage.mjs — Data used: every month of market data behind a comparison, where each value came from (the downloaded source file, its link and when it was downloaded), and whether it was historical, estimated or a forecast. */
import { PublicPage } from "../core/PublicPage.mjs";
import { Html } from "../core/Html.mjs";
import { Format } from "../core/Format.mjs";
import { RunHistory } from "../core/RunHistory.mjs";
import { ResultViews } from "../components/ResultViews.mjs";
import { LineChart } from "../components/LineChart.mjs";

const TIERS = { lower: "home_lower", middle: "home", upper: "home_upper" };
// How a missing value was filled, in everyday words (the same wording as "In plain words" on Results).
const METHODS = { "mean rent-to-home-value ratio": "from home values, using the usual ratio of rent to home value in the years that have rent data",
  "estimated backward from the compound growth of the first ten years of data": "by running the growth of the first ten years of data backward",
  "estimated backward from the average of the first ten years of data": "from the average of the first ten years of data" };
const KIND_NAMES = { Historical: "Historical (published)", Estimated: "Estimated", Forecast: "Forecast", "User-entered": "You entered it", Calculated: "Calculated" };

export class DataUsed {
  static SERIES = Object.freeze([
    { key: "home", name: "Home value", note: "The typical home value for the price level you chose, each month." },
    { key: "rent", name: "Rent", note: "The typical monthly rent, each month." },
    { key: "stock", name: "Stock market return", note: "What the stock market (with dividends) returned that month; investments grow by this." },
    { key: "cpi", name: "Inflation (CPI)", note: "The Consumer Price Index; costs like insurance and upkeep rise with it each year." },
    { key: "rate", name: "Mortgage rate", note: "A fixed-rate loan keeps the rate of its starting month for its whole life." }
  ]);

  /** The downloaded source file(s) behind a series in this run. */
  static sources(result, key) {
    const all = result?.sources || [];
    const pick = (k) => all.find((s) => s.key === k);
    if (key === "home") return [pick(TIERS[result?.scenario?.price_tier] || "home"), pick("fhfa")].filter(Boolean);
    if (key === "rate") return [pick("rate30"), pick("rate15")].filter(Boolean);
    return [pick(key)].filter(Boolean);
  }

  /** One row per month: the value used, its type, and how it was obtained. */
  static rows(result, key) {
    const monthly = result?.monthly || [];
    if (key === "rate") {
      const p = monthly[0]?.market_provenance?.rate || {};
      return [{ month: p.as_of || monthly[0]?.month, value: p.value, kind: p.classification || "Historical",
                how: p.method || (p.classification === "User-entered" ? "Entered by you under Change assumptions" : "Published rate for the starting month") }];
    }
    return monthly.map((m) => {
      const p = m.market_provenance?.[key] || {};
      const kind = p.classification || "Historical";
      const how = kind === "Estimated" ? `Estimated${p.method ? ` ${METHODS[p.method.toLowerCase()] ?? `(${p.method})`}` : ""}${p.source && p.source !== key ? ` (from ${ResultViews.SOURCES[p.source] ?? p.source})` : ""}`
        : kind === "Forecast" ? `Forecast${p.method ? ` (${p.method === "lstm" ? "LSTM model" : p.method === "statistical" ? "trend baseline" : p.method === "blend" ? `blend${Number.isFinite(p.weight) ? `: ${Math.round(p.weight * 100)}% LSTM, ${Math.round((1 - p.weight) * 100)}% baseline` : " of LSTM and baseline"}` : p.method})` : ""}`
        : kind === "Historical" ? "Published value from the downloaded file" : KIND_NAMES[kind] || kind;
      return { month: m.month, value: p.value, kind, how };
    });
  }

  static counts(rows) {
    const c = { Historical: 0, Estimated: 0, Forecast: 0, other: 0 };
    for (const r of rows) c[r.kind in c ? r.kind : "other"] += 1;
    return c;
  }

  static format(key, value) {
    if (!Number.isFinite(value)) return "—";
    if (key === "home" || key === "rent") return Format.money(value);
    if (key === "stock") return `${(value * 100).toFixed(2)}%`;
    if (key === "rate") return `${value.toFixed(2)}%`;
    return value.toFixed(1);
  }

  /** Every series side by side, one row per month, for a spreadsheet. */
  static csv(result) {
    const keys = ["home", "rent", "stock", "cpi"];
    const cell = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
    const head = ["Month", ...keys.flatMap((k) => [`${DataUsed.SERIES.find((s) => s.key === k).name}`, `${DataUsed.SERIES.find((s) => s.key === k).name} type`])];
    const rows = (result?.monthly || []).map((m) => [m.month, ...keys.flatMap((k) => {
      const p = m.market_provenance?.[k] || {};
      return [Number.isFinite(p.value) ? p.value : "", p.classification || ""];
    })]);
    const rate = DataUsed.rows(result, "rate")[0];
    return [head, ...rows].map((r) => r.map(cell).join(",")).join("\n")
      + `\n\nMortgage rate (fixed for the loan),${rate ? `${rate.value},${rate.kind},as of ${rate.month}` : ""}\n`
      + (result?.sources || []).map((s) => `Source ${cell(s.key)},${cell(s.url)},downloaded ${String(s.retrieved_at || "").slice(0, 10)},sha256 ${s.sha256 || ""}`).join("\n");
  }
}

export class DataUsedPage extends PublicPage {
  #run = null;
  #key = "home";
  #filter = "all";

  start() {
    const history = new RunHistory(this.session);
    const wanted = new URLSearchParams(this.window?.location?.search || "").get("run");
    this.#run = RunHistory.shown((wanted && history.find(wanted)) || history.current);
    if (!this.#run) { this.byId("noData").hidden = false; return; }
    this.byId("dataUsed").hidden = false;
    const r = this.#run;
    this.byId("dataContext").textContent = `Run ${r.number}: ${Format.monthName(r.monthly?.[0]?.month || r.comparison_start)} to ${Format.monthName(r.monthly?.at(-1)?.month || r.data_through)}, `
      + `${Format.plural(r.monthly?.length || 0, "month")}. ${r.summary || ""}`;
    this.byId("seriesTabs").innerHTML = DataUsed.SERIES.map((s) => `<button type="button" role="tab" id="series-${s.key}" aria-selected="${s.key === this.#key}" aria-controls="seriesPanel">${Html.escape(s.name)}</button>`).join("");
    this.byId("seriesTabs").addEventListener("click", (e) => { const b = e.target.closest("[role=tab]"); if (b) { this.#key = b.id.replace("series-", ""); this.#render(); } });
    this.byId("seriesTabs").addEventListener("keydown", (e) => {
      const keys = DataUsed.SERIES.map((s) => s.key), i = keys.indexOf(this.#key);
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!step) return;
      e.preventDefault(); this.#key = keys[(i + step + keys.length) % keys.length]; this.#render(); this.byId(`series-${this.#key}`).focus();
    });
    for (const f of ["all", "Historical", "Estimated", "Forecast"]) this.byId(`filter-${f}`)?.addEventListener("click", () => { this.#filter = f; this.#render(); });
    this.byId("downloadData").addEventListener("click", () => {
      const blob = new Blob([DataUsed.csv(r)], { type: "text/csv" });
      const a = this.document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = `market-mirror-run-${r.number}-data-used.csv`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
    this.document.addEventListener("themechange", () => this.#render());
    this.#render();
  }

  #render() {
    const r = this.#run, key = this.#key, series = DataUsed.SERIES.find((s) => s.key === key);
    for (const s of DataUsed.SERIES) {
      const tab = this.byId(`series-${s.key}`);
      tab.setAttribute("aria-selected", String(s.key === key)); tab.tabIndex = s.key === key ? 0 : -1;
    }
    const rows = DataUsed.rows(r, key), counts = DataUsed.counts(rows);
    this.byId("seriesNote").textContent = series.note;
    this.byId("seriesCounts").innerHTML = [["Historical", "historical"], ["Estimated", "estimated"], ["Forecast", "forecast"]]
      .map(([k, label]) => `<span class="count-chip ${k}"><strong>${counts[k]}</strong> ${label}</span>`).join("");
    this.byId("seriesSources").innerHTML = DataUsed.sources(r, key).map((s) => `<li><strong>${Html.escape(ResultViews.SOURCES[s.key] ?? s.key)}</strong>`
      + `<span>Downloaded ${Html.escape(Format.displayDates(String(s.retrieved_at || "").slice(0, 10)) || "—")}</span>`
      + (s.url ? `<a href="${Html.escape(s.url)}" target="_blank" rel="noopener">Open the original file</a>` : "")
      + (s.sha256 ? `<span class="fingerprint" title="SHA-256 fingerprint of the downloaded file">File fingerprint ${Html.escape(s.sha256.slice(0, 12))}…</span>` : "") + "</li>").join("")
      || "<li>No source file is recorded for this series in this run.</li>";
    for (const f of ["all", "Historical", "Estimated", "Forecast"]) this.byId(`filter-${f}`)?.setAttribute("aria-pressed", String(f === this.#filter));
    const shown = this.#filter === "all" ? rows : rows.filter((x) => x.kind === this.#filter);
    const chart = this.byId("seriesChart");
    if (key === "rate" || rows.length < 2) {
      chart.innerHTML = ""; chart.hidden = true;
    } else {
      chart.hidden = false;
      chart.innerHTML = LineChart.render({ months: rows.map((x) => x.month), series: [{ name: series.name, values: rows.map((x) => x.value), color: "var(--chart-buy)" }],
        kinds: rows.map((x) => x.kind), format: (v) => DataUsed.format(key, v), title: `${series.name} by month`, width: 900 });
    }
    this.byId("seriesTable").innerHTML = Html.table(`${series.name}: every month used`, [{ title: "Month" }, { title: "Value", num: true }, { title: "Type" }, { title: "Where it came from" }],
      shown.map((x) => [Html.escape(Format.monthName(x.month)), Html.escape(DataUsed.format(key, x.value)), Html.tag(x.kind), Html.escape(x.how)]), { raw: true })
      + (shown.length ? "" : '<p class="note">No months of this type in this comparison.</p>');
  }
}

DataUsedPage.boot();
