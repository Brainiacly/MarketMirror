import { PublicPage } from "../core/PublicPage.mjs";
import { RunHistory } from "../core/RunHistory.mjs";
import { PrototypeApi } from "../core/PrototypeApi.mjs";
import { ResultViews } from "../components/ResultViews.mjs";

export class SideBySidePage extends PublicPage {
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
    this.byId("runsTable").innerHTML = both ? ResultViews.sideBySide(runs[0], runs[1], ["Run 1", "Run 2"]) : "";
    this.byId("runsTable").hidden = !both;
    this.document?.querySelector?.(".runs-detail-heading")?.toggleAttribute("hidden", !both);
  }
}

SideBySidePage.boot();
