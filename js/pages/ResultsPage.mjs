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
const VIEW_KEY = "resultsView";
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
    note: "The market values behind this comparison. Published values are solid, forecasts are dashed with a shaded range, and estimated values are hollow diamonds."
  }
});

export class ResultsPage extends PublicPage {
  static TABS = TABS;

  #run = null;
  #pickRows = (rows) => rows;
  #saved = null;
  #views = [];
  #chartTiers = {};
  #view = "plain";
  #estimatesRuns = [];
  #hasStory = false;

  /** The tabs under the outcome: In plain words, Graphs and tables (end of each year) and Monthly breakdown (every month). */
  #showView(name) {
    const story = this.#hasStory && !this.byId("plainWords")?.hasAttribute("data-item-hidden");
    const view = name === "plain" && !story ? "graphs" : name;
    this.#view = view;
    for (const key of ["plain", "graphs", "monthly"]) {
      const tab = this.byId(`view-${key}`);
      if (!tab) continue;
      tab.setAttribute("aria-selected", String(key === view));
      tab.tabIndex = key === view ? 0 : -1;
      if (key === "plain") tab.hidden = !story;
    }
    const plain = this.byId("plainWords"), details = this.byId("details");
    if (plain) plain.hidden = view !== "plain";
    if (details) details.hidden = view === "plain";
    if (view !== "plain") {
      const rows = view === "monthly" ? "month" : "year";
      if (this.#rows !== rows) { this.#rows = rows; if (this.#run) this.#renderTab(); }
    }
  }
  /** A view tab chosen by the visitor. Graphs and Monthly breakdown live in the card further down, so bring it into view;
   *  coming from In plain words, start on the main Overview graph. */
  #openView(name) {
    const from = this.#view;
    if (name !== "plain" && from === "plain" && this.#tab !== "overview") {
      this.#tab = "overview";
      if (this.#run) this.#renderTab();
    }
    this.#showView(name);
    if (name === "plain") return;
    const details = this.byId("details");
    if (!details || details.hidden) return;
    const still = this.window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    details.scrollIntoView?.({ behavior: still ? "auto" : "smooth", block: "start" });
    const heading = this.byId("detailsHeading");
    if (heading) {
      if (!heading.hasAttribute?.("tabindex")) heading.setAttribute("tabindex", "-1");
      heading.focus?.({ preventScroll: true });
    }
  }

  #history = null;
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

  static exportCsv(result, views = null) {
    if (views && views.length > 1) {
      const head = ResultsPage.exportCsv(views[0].run).split("\n")[0];
      const lines = views.flatMap((v) => ResultsPage.exportCsv(v.run).split("\n").slice(1).map((line) => `${v.name},${line}`));
      return [`Price level,${head}`, ...lines].join("\n");
    }
    const columns = [["Year", "year"], ["Month ending", "month"], ["Figures", "label"], ["Buying wealth (after estimated selling costs)", "buy"], ["Renting wealth", "rent"],
      ["Home value", "home"], ["Loan owed", "loan"], ["Home equity (before selling costs)", "home_equity"], ["Buyer's investments", "buyer_investment"],
      ["Owning cost in the ending month", "owner_cost"], ["Rent and insurance in the ending month", "rent_cost"], ["Buyer invested in the ending month", "owner_contribution"],
      ["Renter invested in the ending month", "renter_contribution"], ["Spending in the ending month (both paths)", "shared_spending"]];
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

  /** The tint of a color for one price level: deeper for lower-priced homes, lighter for higher-priced homes, so several levels can share one graph. */
  static tint(color, tier) {
    const hex = /^#([0-9a-f]{6})$/i.exec(String(LineChart.color(color)).trim());
    if (!hex || tier === "middle") return color;
    const n = parseInt(hex[1], 16), mix = tier === "lower" ? [0, 0.32] : [255, 0.42];
    const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (mix[0] - v) * mix[1]));
    return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
  }

  /** Lines for one graph across the price levels shown. A line that is the same at every level is drawn once. */
  static levelSeries(views, spec, valueOf) {
    return spec.flatMap(([name, key, color]) => {
      const per = views.map((v) => ({ v, values: valueOf(v, key) }));
      const same = per.every((p) => p.values.length === per[0].values.length && p.values.every((x, i) => x === per[0].values[i] || (!Number.isFinite(x) && !Number.isFinite(per[0].values[i]))));
      if (views.length < 2 || same) return [{ name, color, values: per[0].values }];
      return per.map((p) => ({ name: `${name} · ${p.v.name}`, color: ResultsPage.tint(color, p.v.tier), values: p.values }));
    });
  }

  start() {
    const history = new RunHistory(this.session);
    this.#history = history;
    this.#saved = history.current || (this.isPrototype ? PrototypeApi.preview() : null);
    this.#run = this.#saved;
    if (!this.#run) {
      this.byId("noResults").hidden = false;
      return;
    }
    this.showPrototypeNote(history.current
      ? "This run is saved for this session. Its values are calculated starting in Week 2."
      : "In the working site, Results opens after Run comparison and stays empty until then. The values are calculated starting in Week 2.");
    const survey = new URLSearchParams(this.window.location.search || "").get("survey");
    this.byId("actionStatus").textContent = ResultsPage.surveyMessage(survey, this.isPrototype);
    const place = this.#restoreView();
    this.#bindEvents();
    this.byId("report").hidden = false;
    this.#renderFilter(history);
    this.#renderSummary();
    this.#savedRuns(history);
    this.#compareWith(history);
    this.#keepView(place);
  }

  /** Back to results returns to the same run, price levels, tab, graph type and scroll position. */
  #restoreView() {
    const view = this.session.load()[VIEW_KEY];
    if (!view || view.id !== this.#saved?.id) return null;
    if (TABS[view.tab]) this.#tab = view.tab;
    if (view.rows === "year" || view.rows === "month") this.#rows = view.rows;
    if (STYLES.includes(view.style)) this.#style = view.style;
    if (SERIES_NAMES[view.marketKey]) this.#marketKey = view.marketKey;
    return view;
  }

  #scroller() {
    const frame = this.byId("main");
    return frame && frame.scrollHeight > frame.clientHeight + 1 && this.window.getComputedStyle?.(frame).overflowY !== "visible" ? frame : this.document.scrollingElement;
  }

  #keepView(place) {
    const save = () => {
      const scroller = this.#scroller();
      this.session.store({ [VIEW_KEY]: { id: this.#saved.id, tab: this.#tab, rows: this.#rows, style: this.#style, marketKey: this.#marketKey, top: scroller ? scroller.scrollTop : 0 } });
    };
    this.window.addEventListener?.("pagehide", save);
    this.document.addEventListener?.("click", (event) => {
      const link = event.target.closest?.("a[href]");
      if (link && !link.getAttribute("href").startsWith("#")) save();
    });
    if (place && Number.isFinite(place.top) && place.top > 0) {
      const go = () => { const scroller = this.#scroller(); if (scroller) scroller.scrollTop = place.top; };
      this.window.requestAnimationFrame ? this.window.requestAnimationFrame(() => this.window.requestAnimationFrame(go)) : go();
    }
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

  static LEVELS = [["lower", "Lower"], ["middle", "Middle"], ["upper", "Upper"]];

  static showLevel(run, tier) {
    return RunHistory.shown(run, tier);
  }

  /** One slim row of price levels at the top. All are shown at first; select a level to hide or show it. At least one stays shown. */
  #renderFilter(history) {
    const box = this.byId("levelFilter");
    const have = ResultsPage.LEVELS.filter(([tier]) => this.#saved.levels?.[tier]);
    this.#applyTiers();
    if (!box) return;
    box.hidden = have.length < 2;
    if (have.length < 2) return;
    const draw = () => {
      const shown = this.#views.map((v) => v.tier);
      box.innerHTML = '<span class="group-label" id="levelFilterLabel">Price levels</span>'
        + '<div class="level-chips" role="group" aria-labelledby="levelFilterLabel">'
        + have.map(([tier, name]) => `<button type="button" class="level-chip" data-tier="${tier}" aria-pressed="${shown.includes(tier)}">${name}</button>`).join("")
        + '</div><span class="hint">Select a level to hide or show it.</span>';
    };
    draw();
    box.addEventListener("click", (event) => {
      const button = event.target.closest?.("[data-tier]");
      if (!button) return;
      const shown = this.#views.map((v) => v.tier);
      const tier = button.dataset.tier;
      const next = shown.includes(tier) ? shown.filter((t) => t !== tier) : [...shown, tier];
      if (!next.length) { this.byId("actionStatus").textContent = "At least one price level stays shown."; return; }
      history?.setTiers(this.#saved.id, next);
      this.#saved = { ...this.#saved, tiers: RunHistory.TIERS.filter((t) => next.includes(t)) };
      this.#applyTiers();
      draw();
      box.querySelector(`[data-tier="${tier}"]`)?.focus?.();
      this.#renderSummary();
      this.byId("actionStatus").textContent = `Showing the ${ResultViews.listWords(this.#views.map((v) => v.name.toLowerCase()))} price level${this.#views.length > 1 ? "s" : ""}.`;
    });
  }

  #applyTiers() {
    this.#views = RunHistory.views(this.#saved);
    this.#run = this.#views[0]?.run || this.#saved;
  }

  get #many() {
    return this.#views.length > 1;
  }

  #renderSummary() {
    const result = this.#run;
    const many = this.#many;
    const views = this.#views;
    this.byId("runBadge").textContent = `Run ${result.number}`;
    this.byId("scenarioContext").textContent = ResultViews.context(result, this.#saved.levels ? views.map((v) => v.tier) : []);
    this.byId("headline").textContent = many ? ResultViews.levelsHeadline(views) : result.summary;
    // In plain words: the server's explanation of each level shown (runs saved before this feature have none).
    const part = (s) => `<section class="plain-part"><h3>${Html.escape(s.title)}</h3><p>${Html.escape(s.text)}</p></section>`;
    const stories = views.map((v) => ({ v, story: Array.isArray(v.run.plain_story) ? v.run.plain_story : [] }));
    const any = stories.some((x) => x.story.length);
    const plain = this.byId("plainWords");
    const storyHtml = many
      ? stories.filter((x) => x.story.length).map((x) => `<details class="plain-level" open><summary>${Html.escape(x.v.name)} price level</summary>${x.story.map(part).join("")}</details>`).join("")
      : (stories[0]?.story || []).map(part).join("");
    if (plain) {
      this.#hasStory = any;
      this.byId("plainStory").innerHTML = storyHtml;
      this.#showView(this.#view);
    }
    const easy = this.byId("easyBody");
    if (easy) {
      easy.innerHTML = !any ? `<p>${Html.escape(many ? ResultViews.levelsHeadline(views) : result.summary || "")}</p>`
        : many ? stories.filter((x) => x.story.length).map((x) => `<h3 class="easy-level">${Html.escape(x.v.name)} price level</h3>${x.story.map(part).join("")}`).join("") : storyHtml;
    }
    const banner = this.byId("resultsEstimates");
    if (banner) {
      this.#estimatesRuns = views.map((v) => v.run);
      banner.innerHTML = ResultsPage.estimatesBanner(this.#estimatesRuns, this.#estimatesOpen());
      banner.classList.toggle("minimized", !this.#estimatesOpen());
      if (!banner.dataset.wired) {
        banner.dataset.wired = "1";
        banner.addEventListener("click", (event) => {
          if (!event.target.closest?.("[data-estimates-toggle]")) return;
          const open = !this.#estimatesOpen();
          try { globalThis.sessionStorage?.setItem(ResultsPage.ESTIMATES_KEY, open ? "open" : "min"); } catch { /* storage unavailable */ }
          banner.innerHTML = ResultsPage.estimatesBanner(this.#estimatesRuns, open);
          banner.classList.toggle("minimized", !open);
          banner.querySelector("[data-estimates-toggle]")?.focus?.();
        });
      }
    }
    this.byId("metrics").innerHTML = many ? ResultViews.levelMetrics(views) : ResultViews.metrics(result);
    this.byId("metrics").classList.toggle("metrics-many", many);
    this.byId("notices").innerHTML = many ? ResultViews.levelNotices(views, false) : ResultViews.notices(result, false);
    const picture = this.byId("picture");
    if (picture) picture.innerHTML = many ? ResultViews.levelPicture(views) : ResultViews.picture(result);
    this.byId("explanation").textContent = ResultViews.EXPLANATION;
    this.#renderTab();
  }

  #chartWidth() {
    return (this.byId("chart").clientWidth || 720) - 18;
  }

  /** The first month is the opening month (the purchase, or the cash invested); the first mortgage payment and rent are the month after. */
  static monthLabel(month, months) {
    const name = Format.monthName(month);
    return month === months[0] ? `${name} (opening month)` : month === months[1] ? `${name} (first payment)` : name;
  }

  /** The price levels one chart shows: its own choice, kept per chart tab. With several levels, a chart starts on the middle level alone. */
  static chartTiers(available, chosen) {
    const have = available.map((v) => v.tier);
    const kept = (chosen || []).filter((t) => have.includes(t));
    if (kept.length) return kept;
    return have.length > 1 ? [have.includes("middle") ? "middle" : have[0]] : have;
  }

  /** Compact Lower, Middle and Upper chips on the chart itself. They change only this chart, never the summary or the other charts. */
  #renderChartLevels(all, chosen) {
    const box = this.byId("chartLevels");
    if (!box) return;
    box.hidden = all.length < 2;
    if (all.length < 2) { box.innerHTML = ""; return; }
    box.innerHTML = '<span class="group-label" id="chartLevelsLabel">Lines</span><div class="level-chips compact" role="group" aria-labelledby="chartLevelsLabel">'
      + all.map((v) => `<button type="button" class="level-chip" data-chart-tier="${v.tier}" aria-pressed="${chosen.includes(v.tier)}">${Html.escape(v.name)}</button>`).join("") + "</div>";
  }

  #renderTab() {
    // Each chart has its own price levels: swap them in while this chart and its table are drawn, then put the page's levels back.
    const pageViews = this.#views;
    const all = this.#saved?.levels ? RunHistory.views({ ...this.#saved, tiers: null }) : pageViews;
    const chosen = ResultsPage.chartTiers(all, this.#chartTiers[this.#tab]);
    this.#chartTiers[this.#tab] = chosen;
    this.#views = all.length > 1 ? all.filter((v) => chosen.includes(v.tier)) : pageViews;
    try {
      this.#renderChartLevels(all, chosen);
      this.#drawTab();
    } finally {
      this.#views = pageViews;
    }
  }

  #drawTab() {
    const result = this.#views[0]?.run || this.#run;
    const spec = TABS[this.#tab];
    for (const key of Object.keys(TABS)) {
      this.byId(`tab-${key}`).setAttribute("aria-selected", String(key === this.#tab));
      this.byId(`tab-${key}`).tabIndex = key === this.#tab ? 0 : -1;
    }
    this.byId("panel").setAttribute("aria-labelledby", `tab-${this.#tab}`);
    this.byId("panelTitle").textContent = spec.title;
    this.byId("panelNote").textContent = this.#many && this.#tab !== "market"
      ? `${spec.note.split(". The shaded")[0].replace(/\.$/, "")}. Each price level has its own lines: deeper colors are lower-priced homes and lighter colors higher-priced homes. Lines that are the same at every level are drawn once.`
      : spec.note;
    const pieOk = this.#tab !== "market" && !this.#many;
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
    const pickRows = (rows) => (this.#rows === "year" ? rows.filter((m) => yearlyMonths.has(m.month)) : rows);
    const shownRows = pickRows(monthly);
    for (const v of this.#views) v.monthly = ResultsPage.withTotals(v.run.monthly || []);
    this.#pickRows = pickRows;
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


  /** The notice above the Results summary: always says the figures are estimates under the chosen assumptions, and names estimated history and forecasts when the run used them. */
  static estimatesBanner(runs, open = true) {
    const most = (kind) => Math.max(0, ...runs.map((r) => Number((r?.coverage_counts || {})[kind]) || 0));
    const months = (n) => `${n} month${n === 1 ? "" : "s"}`;
    const est = most("Estimated"), fc = most("Forecast");
    const used = [];
    if (est) used.push(`<strong>${months(est)} of estimated data</strong>, filled in where published figures were missing`);
    if (fc) used.push(`<strong>${months(fc)} of forecasts</strong>, which are projections from past data, not guarantees`);
    const extra = used.length
      ? ` This run includes ${used.join(", and ")}. Those months are labeled in the graphs and tables, and the further a month is from the market data, the less reliable it is. <a href="learn.html#labels">What do the labels mean?</a>`
      : " This run uses published data only.";
    // The one notice at the top of Results: the site-wide educational notice and the estimates notice, combined.
    // It can be minimized to its heading line, never dismissed; the three-dot button opens the details again.
    const toggle = open
      ? '<button type="button" class="estimates-toggle" data-estimates-toggle aria-expanded="true" aria-controls="estimatesDetails" aria-label="Minimize this notice" title="Minimize">–</button>'
      : '<button type="button" class="estimates-toggle" data-estimates-toggle aria-expanded="false" aria-controls="estimatesDetails" aria-label="Show the full notice" title="Show the details">⋯</button>';
    return `<div class="estimates-head"><p><strong>Educational estimates, not financial advice.</strong></p>${toggle}</div>`
      + `<p id="estimatesDetails"${open ? "" : " hidden"}>These results show what the numbers come to under the dates and assumptions you selected. Future months are estimates based on past data, not guarantees.${extra}</p>`;
  }

  static ESTIMATES_KEY = "mm-results-notice";

  #estimatesOpen() {
    try { return globalThis.sessionStorage?.getItem(ResultsPage.ESTIMATES_KEY) !== "min"; } catch { return true; }
  }

  #renderPath(spec, monthly, months, shownRows) {
    const many = this.#many;
    const series = many ? ResultsPage.levelSeries(this.#views, spec.series, (v, key) => v.monthly.map((m) => m[key]))
      : spec.series.map(([name, key, color]) => ({ name, color, values: monthly.map((m) => m[key]) }));
    const kinds = monthly.map((m, i) => (many ? this.#views.map((v) => ResultsPage.kindOf(v.monthly[i] || m)).find((k) => k !== "Historical") || "Historical" : ResultsPage.kindOf(m)));
    if (this.#style === "pie") {
      this.byId("chart").innerHTML = this.#pie(monthly);
      // The pie totals every month, so say how many of them rest on estimated or forecast data.
      const est = monthly.filter((m) => ResultsPage.kindOf(m) === "Estimated").length;
      const fc = monthly.filter((m) => ResultsPage.kindOf(m) === "Forecast").length;
      const parts = [est && `${est} month${est === 1 ? "" : "s"} with estimated data`, fc && `${fc} forecast month${fc === 1 ? "" : "s"}`].filter(Boolean);
      this.byId("legend").innerHTML = parts.length ? `<p class="note">Includes ${parts.join(" and ")} out of ${monthly.length}. Switch to Line or Bars to see which.</p>` : "";
    } else {
      const gap = spec.lead && !many ? { a: 0, b: 1, describe: spec.lead, lowerLeads: Boolean(spec.lowerLeads) } : null;
      this.byId("chart").innerHTML = LineChart.render({ months, series, kinds, format: Format.compactMoney, title: spec.title, width: this.#chartWidth(), style: this.#style, gap });
      let legend = LineChart.legend(series, { forecast: kinds.includes("Forecast"), estimated: kinds.includes("Estimated"), style: this.#style });
      // The final gap in words, under every chart style, so it never sits on top of the lines or labels.
      const end = months.length - 1;
      const [k0, k1] = spec.series.map(([, key]) => key);
      const leads = spec.lead ? this.#views.map((v) => {
        const row = (many ? v.monthly : monthly)[end] || {};
        return Number.isFinite(row[k0]) && Number.isFinite(row[k1]) ? `${many ? `${v.name}: ` : ""}${spec.lead(row[k0] - row[k1])}` : "";
      }).filter(Boolean) : [];
      if (leads.length) legend = `<p class="lead-line"><strong>${Html.escape(Format.monthName(months[end]))}:</strong> ${Html.escape(leads.join("; "))}</p>` + legend;
      this.byId("legend").innerHTML = legend;
    }
    const budgetMode = Boolean(this.#run?.monthly_picture?.budget);
    const head = [{ title: "Month" }, ...(many ? [{ title: "Price level" }] : []), ...spec.columns.map(([title]) => ({ title, num: true })), { title: "Type" }];
    const line = (m, v) => [Html.escape(ResultsPage.monthLabel(m.month, months)), ...(v ? [Html.escape(v.name)] : []), ...spec.columns.map(([, get]) => Html.escape(get({ ...m, budget_mode: budgetMode }))), Html.kind(ResultsPage.kindOf(m))];
    const body = many
      ? this.#pickRows(monthly).flatMap((m) => this.#views.map((v) => line(v.monthly.find((x) => x.month === m.month) || m, v)))
      : shownRows.map((m) => line(m, null));
    const [cols, cells] = ResultsPage.withoutBlankColumns(head, body);
    this.byId("table").innerHTML = Html.table(spec.title, cols, cells, { raw: true });
    return (i) => {
      const lead = !many && spec.lead && Number.isFinite(series[0].values[i]) && Number.isFinite(series[1].values[i]) ? `. ${spec.lead(series[0].values[i] - series[1].values[i])}` : "";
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
    const many = this.#many;
    const values = monthly.map((m) => ResultsPage.marketValue(m, key));
    const kinds = monthly.map((m) => ResultsPage.marketKind(m, key));
    const levelLines = many ? ResultsPage.levelSeries(this.#views, [[name, key, BLUE]], (v, k) => v.monthly.map((m) => ResultsPage.marketValue(m, k))) : null;
    const split = Boolean(levelLines && levelLines.length > 1);
    const ranges = split ? new Map() : new Map((result.forecast_ranges || []).filter((x) => x.series === key).map((x) => [x.month, x]));
    const format = key === "stock" ? (v) => Format.percent(v) : key === "cpi" ? (v) => (Number.isFinite(v) ? v.toFixed(1) : "—") : (v) => Format.money(v);
    const axis = key === "home" || key === "rent" ? Format.compactMoney : format;
    const lines = split ? levelLines : [{ name, values, color: BLUE }];
    this.byId("chart").innerHTML = LineChart.render({
      months, series: lines, kinds, format: axis, title: `${name} by month`, width: this.#chartWidth(), style: this.#style,
      range: { low: months.map((m) => ranges.get(m)?.low), high: months.map((m) => ranges.get(m)?.high) }
    });
    this.byId("legend").innerHTML = LineChart.legend(lines.map((l) => ({ name: l.name, color: l.color })), { forecast: kinds.includes("Forecast"), estimated: kinds.includes("Estimated"), style: this.#style })
      + (split ? '<p class="note">Forecast ranges show when one price level is selected.</p>' : "");
    const marketColumns = [{ title: "Month" }, { title: name, num: true }, { title: "Type" }, { title: "Forecast low", num: true }, { title: "Forecast high", num: true }, { title: "Where it comes from" }];
    const marketRow = (m, v) => {
        const range = ranges.get(m.month);
        const value = ResultsPage.marketValue(m, key);
        const info = m.market_provenance?.[key] || {};
        const kind = ResultsPage.marketKind(m, key);
        return [Html.escape(Format.monthName(m.month)), ...(v ? [Html.escape(v.name)] : []), Number.isFinite(value) ? Html.escape(format(value)) : "—", Html.kind(kind),
          range ? Html.escape(format(range.low)) : "—", range ? Html.escape(format(range.high)) : "—",
          Html.escape(info.method || (kind === "Forecast" ? info.method_name || "Forecast" : kind === "Estimated" ? "Estimated" : "Real downloaded value"))];
      };
    const marketRows = split
      ? this.#pickRows(monthly).flatMap((m) => this.#views.map((v) => marketRow(v.monthly.find((x) => x.month === m.month) || m, v)))
      : shownRows.map((m) => marketRow(m, null));
    const columnsShown = split ? [marketColumns[0], { title: "Price level" }, ...marketColumns.slice(1)] : marketColumns;
    const [mCols, mCells] = ResultsPage.withoutBlankColumns(columnsShown, marketRows);
    this.byId("table").innerHTML = Html.table(`${name} by month`, mCols, mCells, { raw: true });
    return (i) => {
      if (split) return `${Format.monthName(months[i])}: ${lines.map((l) => `${l.name} ${Number.isFinite(l.values[i]) ? format(l.values[i]) : "not available"}`).join(", ")} (${kinds[i]}).`;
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
    const url = URL.createObjectURL(new Blob([ResultsPage.exportCsv(result, this.#views)], { type: "text/csv" }));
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
    this.byId("rows-year").addEventListener("click", () => this.#showView("graphs"));
    this.byId("rows-month").addEventListener("click", () => this.#showView("monthly"));
    this.byId("marketSeries").addEventListener("change", () => { this.#marketKey = this.byId("marketSeries").value; this.#renderTab(); });
    for (const name of STYLES) this.byId(`style-${name}`)?.addEventListener("click", () => { this.#style = name; this.#renderTab(); });
    this.byId("chartLevels")?.addEventListener("click", (event) => {
      const button = event.target.closest?.("[data-chart-tier]");
      if (!button) return;
      const now = this.#chartTiers[this.#tab] || [];
      const tier = button.dataset.chartTier;
      const next = now.includes(tier) ? now.filter((t) => t !== tier) : [...now, tier];
      if (!next.length) { this.byId("actionStatus").textContent = "At least one line stays on the graph."; return; }
      this.#chartTiers[this.#tab] = RunHistory.TIERS.filter((t) => next.includes(t));
      this.#renderTab();
      this.byId("chartLevels").querySelector(`[data-chart-tier="${tier}"]`)?.focus?.();
    });
    this.document.addEventListener?.("viewchange", () => { if (this.#run) this.#renderTab(); });
    // Charts draw with the theme's colors, so redraw them when Day, Night or Eye comfort is chosen.
    this.document.addEventListener?.("themechange", () => { if (this.#run) this.#renderTab(); });
    this.byId("exportYearly").addEventListener("click", () => this.#exportYearly());
    const dialog = this.byId("easyDialog");
    this.byId("easyReport")?.addEventListener("click", () => { if (dialog) Dialog.open(dialog); });
    this.byId("easyClose")?.addEventListener("click", () => { if (dialog) Dialog.close(dialog); this.byId("easyReport")?.focus?.(); });
    for (const key of ["plain", "graphs", "monthly"]) this.byId(`view-${key}`)?.addEventListener("click", () => this.#openView(key));
    for (const [id, target, why] of [["jumpSaved", "savedRuns", "Saved runs appear here after your first run."]]) {
      this.byId(id)?.addEventListener("click", (event) => {
        const box = this.byId(target);
        if (box && (box.hidden || box.closest?.("[hidden]"))) { event.preventDefault(); this.byId("actionStatus").textContent = why; }
      });
    }
  }
}

ResultsPage.boot();
