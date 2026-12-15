import { PublicPage } from "../core/PublicPage.mjs";

export class SurveyPage extends PublicPage {
  start() {
    this.byId("survey").addEventListener("submit", (event) => this.#submit(event));
    this.byId("skipSurvey").addEventListener("click", () => this.#finish("skipped"));
  }

  #answer() {
    return this.byId("survey").querySelector("input[name=answer]:checked")?.value || "";
  }

  async #submit(event) {
    event.preventDefault();
    const answer = this.#answer();
    if (!answer) {
      this.say("surveyStatus", "Choose an answer, or select Skip.", "error");
      return;
    }
    this.byId("submitSurvey").disabled = true;
    try {
      await this.api.request("/api/feedback", { answer });
      this.#finish("submitted");
    } catch (error) {
      this.say("surveyStatus", error.message, "error");
      this.byId("submitSurvey").disabled = false;
    }
  }

  #finish(outcome) {
    this.session.store({ surveyDone: true });
    this.go(`results.html?survey=${outcome}`);
  }
}

SurveyPage.boot();
