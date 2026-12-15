import { PublicPage } from "../core/PublicPage.mjs";
import { Html } from "../core/Html.mjs";
import { TermLibrary } from "../data/TermLibrary.mjs";
import { HelpQuestions } from "../data/HelpQuestions.mjs";

export class LearnPage extends PublicPage {
  #library = TermLibrary.standard();
  #questions = HelpQuestions.standard();

  start() {
    const query = this.byId("learnSearch");
    const by = this.byId("learnOrganize");
    const update = () => this.render(query.value.trim(), by.value);
    query.addEventListener("input", update);
    by.addEventListener("change", update);
    this.byId("learnForm").addEventListener("submit", (event) => event.preventDefault());
    update();
    this.#openTerm(this.window.location.hash);
    this.window.addEventListener("hashchange", () => {
      query.value = "";
      update();
      this.#openTerm(this.window.location.hash);
    });
  }

  render(query = "", by = "topic") {
    const found = this.#library.search(query);
    const questions = this.#questions.search(query);
    const groups = this.#library.organize(found, by);
    const total = this.#library.all.length + this.#questions.all.length;
    const shown = found.length + questions.length;
    this.byId("learnCount").textContent = query
      ? `${shown} of ${total} topics and questions match “${query}”.`
      : `${this.#library.all.length} topics and ${this.#questions.all.length} common questions.`;
    this.byId("learnList").innerHTML = shown
      ? groups.map((group) => this.#groupHtml(group)).join("") + this.#questionsHtml(questions, Boolean(query))
      : '<p class="message warn">Nothing matches. Try a shorter word, such as “loan” or “rent”, or <a href="problem.html">report a problem</a>.</p>';
    return shown;
  }

  #questionsHtml(questions, searching) {
    const items = questions.map((item) => `<details class="term question" id="${Html.escape(item.id)}"><summary><span class="q-mark" aria-hidden="true">?</span><span class="q-text">${Html.escape(item.question)}</span></summary>`
      + `<div class="term-body"><p>${Html.escape(item.answer)}</p></div></details>`).join("");
    const more = searching ? "" : '<div class="term still-help"><p><strong>Still need help?</strong> Tell us what happened and an administrator will review it.</p><a class="btn btn-secondary" href="problem.html">Report a problem</a></div>';
    if (!items && !more) return "";
    return `<section class="topic-group questions" id="questions" aria-label="Common questions"><h2>Common questions</h2>${items}${more}</section>`;
  }

  #groupHtml(group) {
    const terms = group.terms.map((term) => `<details class="term" id="${Html.escape(term.id)}"><summary>${Html.escape(term.title)}</summary><div class="term-body"><p>${Html.escape(term.text)}</p>`
      + `<p class="meta">${Html.escape(this.#library.topicName(term.topic))} · ${Html.escape(this.#library.stageName(term.stage))}</p></div></details>`).join("");
    return `<section class="topic-group" aria-label="${Html.escape(group.name)}"><h2>${Html.escape(group.name)}</h2>${terms}</section>`;
  }

  #openTerm(hash) {
    const target = hash ? this.byId(decodeURIComponent(hash.slice(1))) : null;
    if (!target) return false;
    if (target.tagName === "DETAILS") target.open = true;
    target.scrollIntoView?.({ block: "start" });
    return true;
  }
}

LearnPage.boot();
