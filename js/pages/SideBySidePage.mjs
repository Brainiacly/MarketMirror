import { PublicPage } from "../core/PublicPage.mjs";
import { RunHistory } from "../core/RunHistory.mjs";
import { PrototypeApi } from "../core/PrototypeApi.mjs";
import { ResultViews } from "../components/ResultViews.mjs";
import { LineChart } from "../components/LineChart.mjs";
import { Html } from "../core/Html.mjs";
import { Format } from "../core/Format.mjs";

/** The shared view row: one choice switches Run 1 and Run 2 together, so both are always seen the same way. */
const VIEWS = Object.freeze([
  { key: "plain", panel: "pairPlain", label: "In plain words" },
  { key: "graphs", panel: "pairGraphs", label: "Graphs and tables" },
  { key: "monthly", panel: "pairMonthly", label: "Monthly breakdown" },
  { key: "report", panel: "pairReport", label: "Report" }
]);

export class SideBySidePage extends PublicPage {
  static VIEWS = VIEWS;

  static examples(runs) {
    const examples = [
      { ...PrototypeApi.emptyResult(PrototypeApi.defaultBody()), id: "example-1", number: 1, example: true },
      { ...PrototypeApi.emptyResult(PrototypeApi.defaultBody({ loan: "fha", term: 15 })), id: "example-2", number: 2, example: true }
    ];
    return [...runs, ...examples.slice(runs.length)].slice(0, 2);
  }

  /** The two results to compare, oldest first: Run 1 on the left, Run 2 on the right. */
  static pair(runs) {
    return runs.slice(-RunHistory.MAX_RUNS);
  }

  /** The Run 1 vs. Run 2 boxes, with an explained empty slot when only one result is saved. */
  static versus(runs) {
    const [first, second] = runs;
    const left = first ? ResultViews.runBox(first, "Run 1") : ResultViews.emptyRunBox("Run 1");
    const right = second ? ResultViews.runBox(second, "Run 2") : ResultViews.emptyRunBox("Run 2");
    return `${left}<div class="run-vs" aria-hidden="true">vs.</div>${right}`;
  }

  /** In plain words for one run: the server's explanation, or the one-line result for runs saved before it existed. */
  static plain(run) {
    const story = Array.isArray(run.plain_story) ? run.plain_story : [];
    if (!story.length) {
      return `<p class="headline">${Html.escape(run.summary || "")}</p>`
        + '<p class="note">This result was saved before the plain-words explanation was added. Run the comparison again to see it.</p>';
    }
    return story.map((part) => `<section class="plain-part"><h4>${Html.escape(part.title)}</h4><p>${Html.escape(part.text)}</p></section>`).join("");
  }

  /** Graphs and tables for one run: the value of each path over time, then the same values by year. */
  static graphs(run, name) {
    const monthly = Array.isArray(run.monthly) ? run.monthly : [];
    const months = monthly.map((m) => m.month);
    const kinds = monthly.map((m) => m.month_data_type || "Historical");
    const series = [
      { name: "Buying", color: "var(--chart-buy)", values: monthly.map((m) => m.buy) },
      { name: "Renting", color: "var(--chart-rent)", values: monthly.map((m) => m.rent) }
    ];
    const chart = LineChart.render({ months, series, kinds, format: Format.compactMoney, title: `${name}: value of each path`, width: 460 });
    const legend = LineChart.legend(series, { forecast: kinds.includes("Forecast"), estimated: kinds.includes("Estimated") });
    const table = Array.isArray(run.yearly) && run.yearly.length
      ? `<div class="table-wrap" tabindex="0" role="region" aria-label="${Html.escape(name)}: value of each path by year">${ResultViews.yearlyTable(run)}</div>`
      : '<p class="note">The yearly table appears when the comparison is calculated.</p>';
    return `<h4>Value of each path</h4><div class="chart pair-chart" data-pair-chart>${chart}</div>${legend}`
      + '<p class="readout" data-pair-readout aria-live="polite"></p>'
      + `<h4>By year</h4>${table}`;
  }

  /** Monthly breakdown for one run: costs, amounts invested, and money put in versus growth. */
  static monthly(run, index) {
    return ResultViews.picture(run, `pairPicture${index + 1}`)
      || '<p class="note">The monthly breakdown appears when the comparison is calculated.</p>';
  }

  /** The report for one run, as it would print. The PDF itself is downloaded from Results. */
  static report(run) {
    return `<div class="report-preview">${ResultViews.reportPreview(run)}</div>`;
  }

  /** One view for both runs: Run 1 on the left, Run 2 on the right (or a note saying Run 2 is not saved yet). */
  static column(view, run, index) {
    const name = `Run ${index + 1}`;
    if (!run) {
      return `<div class="run-pair-col run-pair-empty" role="group" aria-label="${name}"><h3>${name}</h3><p>Not saved yet. Run another comparison to fill this side.</p></div>`;
    }
    const body = view === "plain" ? SideBySidePage.plain(run)
      : view === "graphs" ? SideBySidePage.graphs(run, name)
      : view === "monthly" ? SideBySidePage.monthly(run, index)
      : SideBySidePage.report(run);
    return `<div class="run-pair-col" role="group" aria-label="${name}"><h3>${name}</h3>${body}</div>`;
  }

  static pairView(view, runs) {
    return [0, 1].map((index) => SideBySidePage.column(view, runs[index], index)).join("");
  }

  /** Each chart gets its own readout: arrow keys or a tap name the month and both values. */
  #attachReadouts(panel, runs) {
    const charts = [...(panel.querySelectorAll?.("[data-pair-chart] svg") || [])];
    const readouts = [...(panel.querySelectorAll?.("[data-pair-readout]") || [])];
    charts.forEach((svg, i) => {
      const run = runs[i];
      const monthly = Array.isArray(run?.monthly) ? run.monthly : [];
      if (!monthly.length || !readouts[i]) return;
      LineChart.attachReadout(svg, readouts[i], monthly.length, (at) => {
        const row = monthly[at] || {};
        return `${Format.monthName(row.month)}: buying ${Format.money(row.buy)}, renting ${Format.money(row.rent)}`;
      });
    });
  }

  /** The view row: a click or the left and right arrow keys pick a view, and both runs switch together. */
  #bindViewRow(list) {
    const buttons = [...(list?.querySelectorAll?.("[role=tab]") || [])];
    const show = (button, focus = false) => {
      for (const item of buttons) {
        const on = item === button;
        item.setAttribute("aria-selected", String(on));
        item.tabIndex = on ? 0 : -1;
        const panel = this.byId(item.getAttribute("aria-controls"));
        if (panel) panel.hidden = !on;
      }
      if (focus) button.focus?.();
    };
    buttons.forEach((button, index) => {
      button.addEventListener("click", () => show(button));
      button.addEventListener("keydown", (event) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
        if (!step) return;
        event.preventDefault();
        show(buttons[(index + step + buttons.length) % buttons.length], true);
      });
    });
    if (buttons.length) show(buttons[0]);
  }

  start() {
    const saved = SideBySidePage.pair(new RunHistory(this.session).runs.map((run) => RunHistory.shown(run)));
    const runs = this.isPrototype ? SideBySidePage.examples(saved) : saved;
    if (!runs.length) {
      this.byId("noRuns").hidden = false;
      return;
    }
    if (this.isPrototype) {
      this.showPrototypeNote(saved.length < 2 ? "Example runs fill in until this session has two runs. Values are calculated starting in Week 2." : "These are your runs from this session. Values are calculated starting in Week 2.");
    }
    this.byId("sideBySide").hidden = false;
    this.byId("runCount").textContent = saved.length ? RunHistory.count(saved.length) : "Examples";
    this.byId("runVersus").innerHTML = SideBySidePage.versus(runs);
    const both = runs.length === 2;
    this.byId("runsNote").textContent = both ? "" : "Only one result is saved so far, so Run 2 is empty.";
    for (const view of VIEWS) {
      const panel = this.byId(view.panel);
      if (!panel) continue;
      panel.innerHTML = SideBySidePage.pairView(view.key, runs);
      if (view.key === "graphs") this.#attachReadouts(panel, runs);
    }
    this.#bindViewRow(this.byId("pairTabs"));
    this.byId("runsTable").innerHTML = both ? ResultViews.sideBySide(runs[0], runs[1], ["Run 1", "Run 2"]) : "";
    this.byId("runsTable").hidden = !both;
    this.document?.querySelector?.(".runs-detail-heading")?.toggleAttribute("hidden", !both);
  }
}

SideBySidePage.boot();
