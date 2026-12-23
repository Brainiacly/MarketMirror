import { PublicPage } from "../core/PublicPage.mjs";
import { RunHistory } from "../core/RunHistory.mjs";
import { PrototypeApi } from "../core/PrototypeApi.mjs";
import { ResultViews } from "../components/ResultViews.mjs";

export class ReportPage extends PublicPage {
  #run = null;

  start() {
    const history = new RunHistory(this.session);
    this.#run = RunHistory.shown(history.current) || (this.isPrototype ? PrototypeApi.preview() : null);
    if (!this.#run) {
      this.byId("noReport").hidden = false;
      return;
    }
    this.showPrototypeNote("The report shows the same values as Results, so it is empty until Week 2. Saving it as a PDF file arrives in Week 3.");
    this.byId("reportCard").hidden = false;
    this.byId("reportBody").innerHTML = ResultViews.reportPreview(this.#run);
    this.session.store({ reportViewed: true });
    for (const id of ["savePdfTop", "savePdf"]) this.byId(id)?.addEventListener("click", () => this.#savePdf());
    this.byId("doneReport").addEventListener("click", () => this.go(this.session.load().surveyDone ? "results.html" : "survey.html"));
  }

  async #savePdf() {
    this.say("reportStatus", "Preparing your report…", "busy");
    try {
      const blob = await this.api.download("/api/report.pdf", this.#run.scenario);
      const url = URL.createObjectURL(blob);
      const link = this.document.createElement("a");
      link.href = url;
      link.download = "MarketMirror-report.pdf";
      link.click();
      URL.revokeObjectURL(url);
      this.say("reportStatus", "Report saved.");
    } catch (error) {
      this.say("reportStatus", error.message);
    }
  }
}

ReportPage.boot();
