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
  "san diego rent index (bls), monthly shape from the u.s. rent index, scaled to zillow rent": "from the government's San Diego rent index (once a year), with the month-to-month shape of its national rent index, scaled to Zillow's rent" };
const KIND_NAMES = { Historical: "Published", Estimated: "Estimated", Forecast: "Forecast", "User-entered": "You entered it", Calculated: "Calculated" };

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
    if (key === "rate") {
      const term = Number(result?.scenario?.term);
      return (term === 15 || term === 30 ? [pick(`rate${term}`)] : [pick("rate15"), pick("rate30")]).filter(Boolean);
    }
    return [pick(key)].filter(Boolean);
  }

  /** One row per month: the value used, its type, and how it was obtained. */
  static rows(result, key) {
    const monthly = result?.monthly || [];
    if (key === "rate") {
      const p = monthly[0]?.market_provenance?.rate || {};
      const month = p.as_of || monthly[0]?.month;
      const kind = p.classification || "Historical";
      return [{ month, value: p.value, kind, how: DataUsed.rateSource(result, p, month) }];
    }
    return monthly.map((m) => {
      const p = m.market_provenance?.[key] || {};
      const kind = p.classification || "Historical";
      const how = kind === "Estimated" ? `Estimated${p.method ? ` ${METHODS[p.method.toLowerCase()] ?? `(${p.method})`}` : ""}${p.source && p.source !== key ? ` (from ${ResultViews.SOURCES[p.source] ?? p.source})` : ""}`
        : kind === "Forecast" ? `Forecast${p.method ? ` (${p.method === "lstm" ? "LSTM model" : p.method === "statistical" ? "standard baseline" : p.method})` : ""}`
          + (p.tested === true ? ", tested on months the model never saw" : p.tested === false ? `, a predictive estimate past the tested months${Number.isFinite(p.baseline) ? `; the standard baseline is ${key === "stock" ? `${(p.baseline * 100).toFixed(2)}%` : `$${Math.round(p.baseline).toLocaleString("en-US")}`}` : ""}` : "")
        : kind === "Historical" ? "Published value from the downloaded file" : KIND_NAMES[kind] || kind;
      return { month: m.month, value: p.value, kind, how };
    });
  }

  /** Where the starting mortgage rate came from, in plain words: the published series, the calculation, an estimate, a forecast, or the visitor's own rate. */
  static rateSource(result, p, month) {
    const term = Number(result?.scenario?.term) || 30;
    const kind = p.classification || "Historical";
    const when = Format.monthName(month);
    if (kind === "User-entered") {
      const from = Number(result?.rate_typed_for);
      return from && from !== term
        ? `Typed by you under Change assumptions for the ${from}-year loan, and still used for this ${term}-year loan. The ${term}-year rate for ${when} was not used.`
        : `Typed by you under Change assumptions for this ${term}-year loan. The ${term === 15 || term === 30 ? "published" : "calculated"} rate for ${when} was not used.`;
    }
    if (kind === "Calculated") return `${p.method || `Estimated for a ${term}-year loan from the 15- and 30-year rates`} published by Freddie Mac for ${when}. Only the 15- and 30-year rates are published, so this rate is an estimate.`;
    const from = p.source === "rate" ? `rate${term}` : p.source;
    if (kind === "Estimated") return `Estimated${p.method ? ` ${METHODS[p.method.toLowerCase()] ?? `(${p.method})`}` : ""}${from ? ` (from the ${ResultViews.SOURCES[from] ?? from})` : ""}. Freddie Mac has no ${term}-year rate for ${when}.`;
    if (kind === "Forecast") return `Forecast${p.method ? ` (${p.method})` : ""}: ${when} is after the last published rate.`;
    return `${ResultViews.SOURCES[`rate${term}`] ?? `Freddie Mac ${term}-year mortgage rate`}, published for ${when}.`;
  }

  static counts(rows) {
    const c = { Historical: 0, Estimated: 0, Forecast: 0, Calculated: 0, "User-entered": 0, other: 0 };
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
    const saved = (wanted && history.find(wanted)) || history.current;
    this.#run = RunHistory.shown(saved);
    if (!this.#run) { this.byId("noData").hidden = false; return; }
    this.byId("dataUsed").hidden = false;
    this.#levelPicker(saved);
    this.#context();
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
      const now = this.#run;
      const blob = new Blob([DataUsed.csv(now)], { type: "text/csv" });
      const a = this.document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = `market-mirror-run-${now.number}${now.levels ? `-${now.level}` : ""}-data-used.csv`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
    this.document.addEventListener("themechange", () => this.#render());
    this.#render();
  }

  /** When Results shows more than one price level, the same levels are offered here, one at a time, since each level has its own home values. */
  #levelPicker(saved) {
    const views = RunHistory.views(saved);
    const box = this.byId("levelPicker");
    if (!box || views.length < 2) return;
    box.innerHTML = `<span class="group-label" id="levelPickerLabel">Price level</span><div class="level-chips single" role="group" aria-labelledby="levelPickerLabel">`
      + views.map((v) => `<button type="button" class="level-chip" data-tier="${v.tier}" aria-pressed="${v.tier === this.#run.level}">${Html.escape(v.name)}</button>`).join("") + "</div>";
    box.hidden = false;
    box.addEventListener("click", (event) => {
      const button = event.target.closest?.("[data-tier]");
      if (!button) return;
      this.#run = RunHistory.shown(saved, button.dataset.tier);
      for (const b of box.querySelectorAll("[data-tier]")) b.setAttribute("aria-pressed", String(b === button));
      this.#context();
      this.#render();
    });
  }

  #context() {
    const r = this.#run;
    this.byId("dataContext").textContent = `Run ${r.number}${r.levels ? `, ${r.level} price level` : ""}: ${Format.monthName(r.monthly?.[0]?.month || r.comparison_start)} to ${Format.monthName(r.monthly?.at(-1)?.month || r.data_through)}, `
      + `${Format.plural(r.monthly?.length || 0, "month")}. ${r.summary || ""}`;
  }

  #render() {
    const r = this.#run, key = this.#key, series = DataUsed.SERIES.find((s) => s.key === key);
    for (const s of DataUsed.SERIES) {
      const tab = this.byId(`series-${s.key}`);
      tab.setAttribute("aria-selected", String(s.key === key)); tab.tabIndex = s.key === key ? 0 : -1;
    }
    const rows = DataUsed.rows(r, key), counts = DataUsed.counts(rows);
    this.byId("seriesNote").textContent = series.note;
    const chips = [["Historical", "published", "Historical"], ["Estimated", "estimated", "Estimated"], ["Forecast", "forecast", "Forecast"], ["Calculated", "calculated", "Calculated"], ["User-entered", "typed by you", "User"]]
      .filter(([k]) => key !== "rate" ? ["Historical", "Estimated", "Forecast"].includes(k) || counts[k] : counts[k]);
    this.byId("seriesCounts").innerHTML = chips.map(([k, label, css]) => `<span class="count-chip ${css}"><strong>${counts[k]}</strong> ${label}</span>`).join("");
    const one = key === "rate";
    const title = one ? "One rate, fixed when the loan starts" : "Every month used";
    if (this.byId("seriesTableTitle")) this.byId("seriesTableTitle").textContent = title;
    this.byId("seriesTable")?.setAttribute("aria-label", title);
    this.byId("monthFilters")?.toggleAttribute("hidden", one);
    if (one) this.#filter = "all";
    this.byId("seriesSources").innerHTML = DataUsed.sources(r, key).map((s) => `<li><strong>${Html.escape(ResultViews.SOURCES[s.key] ?? s.key)}</strong>`
      + `<span>Downloaded ${Html.escape(Format.displayDates(String(s.retrieved_at || "").slice(0, 10)) || "—")}</span>`
      + (s.url || s.sha256 ? `<details class="source-details"><summary>Source details</summary>`
        + (s.url ? `<a href="${Html.escape(s.url)}" target="_blank" rel="noopener">Open the original file</a>` : "")
        + (s.sha256 ? `<span class="fingerprint" title="SHA-256 fingerprint of the downloaded file">File fingerprint ${Html.escape(s.sha256.slice(0, 12))}…</span>` : "")
        + "</details>" : "") + "</li>").join("")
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
    this.byId("seriesTable").innerHTML = Html.table(key === "rate" ? "One rate, fixed when the loan starts" : `${series.name}: every month used`, [{ title: key === "rate" ? "Starting month" : "Month" }, { title: "Value", num: true }, { title: "Type" }, { title: "Where it came from" }],
      shown.map((x) => [Html.escape(Format.monthName(x.month)), Html.escape(DataUsed.format(key, x.value)), Html.kind(x.kind), Html.escape(x.how)]), { raw: true })
      + (shown.length ? "" : '<p class="note">No months of this type in this comparison.</p>');
  }
}

DataUsedPage.boot();
