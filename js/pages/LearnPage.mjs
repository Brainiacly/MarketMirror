import { PublicPage } from "../core/PublicPage.mjs";
import { Html } from "../core/Html.mjs";
import { TermLibrary } from "../data/TermLibrary.mjs";

export class LearnPage extends PublicPage {
  #library = TermLibrary.standard();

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
    const groups = this.#library.organize(found, by);
    const total = this.#library.all.length;
    this.byId("learnCount").textContent = query ? `${found.length} of ${total} topics match “${query}”.` : `${total} topics.`;
    this.byId("learnList").innerHTML = groups.length
      ? groups.map((group) => this.#groupHtml(group)).join("")
      : '<p class="message warn">No topics match. Try a shorter word, such as “loan” or “rent”.</p>';
    return found.length;
  }

  #groupHtml(group) {
    const terms = group.terms.map((term) => `<details class="term" id="${Html.escape(term.id)}"><summary>${Html.escape(term.title)}</summary><div class="term-body"><p>${Html.escape(term.text)}</p>`
      + `<p class="meta">${Html.escape(this.#library.topicName(term.topic))} · ${Html.escape(this.#library.stageName(term.stage))}</p></div></details>`).join("");
    return `<section class="topic-group" aria-label="${Html.escape(group.name)}"><h2>${Html.escape(group.name)}</h2>${terms}</section>`;
  }

  #openTerm(hash) {
    const target = hash ? this.byId(decodeURIComponent(hash.slice(1))) : null;
    if (!target || target.tagName !== "DETAILS") return false;
    target.open = true;
    target.scrollIntoView?.({ block: "start" });
    return true;
  }
}

LearnPage.boot();
