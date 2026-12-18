import { SiteShell } from "../components/SiteShell.mjs";
import { HttpApi } from "./HttpApi.mjs";

export class PublicPage {
  #document;
  #window;
  #api;
  #shell;

  constructor(document, window, api = new HttpApi()) {
    this.#document = document;
    this.#window = window;
    this.#api = api;
    this.#shell = new SiteShell(document, window);
  }

  static boot() {
    if (typeof document === "undefined") return null;
    const page = new this(document, window);
    page.shell.start();
    page.showResultsLink();
    page.start();
    return page;
  }

  get document() {
    return this.#document;
  }

  get window() {
    return this.#window;
  }

  get api() {
    return this.#api;
  }

  get shell() {
    return this.#shell;
  }

  get session() {
    return this.#shell.session;
  }

  get isPrototype() {
    return this.#api.isPrototype;
  }

  byId(id) {
    return this.#document.getElementById(id);
  }

  go(href) {
    this.#window.location.assign(href);
  }

  say(id, text, kind = "") {
    const out = this.byId(id);
    out.textContent = text;
    out.className = kind ? `status ${kind}` : "status";
  }

  showPrototypeNote(text) {
    const note = this.byId("prototypeNote");
    if (!note || !this.isPrototype) return;
    note.textContent = text;
    note.hidden = false;
  }

  start() {}

  // The Results link in the header appears once this browser tab has at least one result.
  showResultsLink() {
    const runs = this.session?.load?.().runs || [];
    for (const link of this.document.querySelectorAll?.("[data-needs-results]") || []) link.hidden = runs.length === 0;
  }
}
