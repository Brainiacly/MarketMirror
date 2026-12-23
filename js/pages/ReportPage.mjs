import { PublicPage } from "../core/PublicPage.mjs";
import { RunHistory } from "../core/RunHistory.mjs";
import { PrototypeApi } from "../core/PrototypeApi.mjs";
import { ResultViews } from "../components/ResultViews.mjs";
import { Html } from "../core/Html.mjs";

export class ReportPage extends PublicPage {
  #run = null;
  #views = [];

  start() {
    const history = new RunHistory(this.session);
    const saved = history.current;
    this.#views = RunHistory.views(saved);
    this.#run = RunHistory.shown(saved) || (this.isPrototype ? PrototypeApi.preview() : null);
    if (!this.#run) {
      this.byId("noReport").hidden = false;
      return;
    }
    this.showPrototypeNote("The report shows the same values as Results, so it is empty until Week 2. Saving it as a PDF file arrives in Week 3.");
    this.byId("reportCard").hidden = false;
    // The preview follows the price levels shown on Results: one report section for each.
    this.byId("reportBody").innerHTML = this.#views.length > 1
      ? `<p class="note">Results shows ${Html.escape(ResultViews.listWords(this.#views.map((v) => v.name.toLowerCase())))} price levels, so this preview has a section for each. Each PDF covers one price level.</p>`
        + this.#views.map((v) => `<section class="report-level" aria-label="${Html.escape(v.name)} price level"><h2 class="report-level-title">${Html.escape(v.name)} price level</h2>${ResultViews.reportPreview(v.run)}</section>`).join("")
      : ResultViews.reportPreview(this.#run);
    const pick = this.byId("pdfLevel");
    if (pick && this.#views.length > 1) {
      pick.innerHTML = this.#views.map((v) => `<option value="${v.tier}">${Html.escape(v.name)}</option>`).join("");
      this.byId("pdfLevelBox").hidden = false;
      pick.addEventListener("change", () => { this.#run = RunHistory.shown(saved, pick.value); });
    }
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
      link.download = this.#run.levels ? `MarketMirror-report-${this.#run.level}.pdf` : "MarketMirror-report.pdf";
      link.click();
      URL.revokeObjectURL(url);
      this.say("reportStatus", "Report saved.");
    } catch (error) {
      this.say("reportStatus", error.message);
    }
  }
}

ReportPage.boot();
