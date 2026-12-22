import { PublicPage } from "../core/PublicPage.mjs";
import { Html } from "../core/Html.mjs";
import { RunHistory } from "../core/RunHistory.mjs";
import { PrototypeApi } from "../core/PrototypeApi.mjs";
import { ResultViews } from "../components/ResultViews.mjs";

export class SideBySidePage extends PublicPage {
  #runs = [];

  static examples(runs) {
    const examples = [
      { ...PrototypeApi.emptyResult(PrototypeApi.defaultBody()), id: "example-1", number: 1, example: true },
      { ...PrototypeApi.emptyResult(PrototypeApi.defaultBody({ loan: "fha", term: 15 })), id: "example-2", number: 2, example: true }
    ];
    return [...runs, ...examples.slice(runs.length)].slice(0, Math.max(2, runs.length));
  }

  static label(run) {
    return `${RunHistory.label(run)}${run.example ? " (example)" : ""}`;
  }

  start() {
    const saved = new RunHistory(this.session).runs.map((run) => RunHistory.shown(run));
    this.#runs = this.isPrototype ? SideBySidePage.examples(saved) : saved;
    if (!this.#runs.length) {
      this.byId("noRuns").hidden = false;
      return;
    }
    if (saved.length < 2) {
      this.showPrototypeNote("Example runs fill in until this session has two runs. Values are calculated starting in Week 2.");
    } else {
      this.showPrototypeNote("These are your runs from this session. Values are calculated starting in Week 2.");
    }
    this.byId("sideBySide").hidden = false;
    this.byId("runCount").textContent = saved.length ? RunHistory.count(saved.length) : "Examples";
    const options = this.#runs.map((run) => `<option value="${Html.escape(run.id)}">${Html.escape(SideBySidePage.label(run))}</option>`).join("");
    this.byId("firstRun").innerHTML = options;
    this.byId("secondRun").innerHTML = options;
    const params = new URLSearchParams(this.window?.location?.search || "");
    this.byId("firstRun").value = this.#find(params.get("a"))?.id ?? this.#runs.at(-2)?.id ?? this.#runs[0].id;
    this.byId("secondRun").value = this.#find(params.get("b"))?.id ?? this.#runs.at(-1).id;
    for (const id of ["firstRun", "secondRun"]) this.byId(id).addEventListener("change", () => this.#render());
    this.#render();
  }

  #find(id) {
    return this.#runs.find((run) => run.id === id);
  }

  #render() {
    const first = this.#find(this.byId("firstRun").value);
    const second = this.#find(this.byId("secondRun").value);
    this.byId("runsNote").textContent = this.#runs.length < 2
      ? "This session has one run. Edit the assumptions on Results and run the comparison again to add a second."
      : first.id === second.id ? "Both columns show the same run. Choose a different run in one of the lists." : "";
    this.byId("runsTable").innerHTML = ResultViews.sideBySide(first, second, [`Run ${first.number}`, `Run ${second.number}`]);
  }
}

SideBySidePage.boot();
