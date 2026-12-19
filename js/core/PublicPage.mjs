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
    page.loadView();
    page.start();
    return page;
  }

  /** Classic view (set by an administrator): the public site as described in the report. The calculations are the same. */
  static applyView(doc, view) {
    const root = doc.documentElement, classic = view === "classic";
    try { globalThis.localStorage?.setItem("mm-view", classic ? "classic" : "modern"); } catch { /* storage unavailable */ }
    if (classic) { root.dataset.view = "classic"; root.dataset.theme = "light"; } else { delete root.dataset.view; }
    const nav = doc.getElementById("siteNav");
    const here = (doc.location?.pathname || "").split("/").pop() || "index.html";
    const names = { "index.html": "Home", "compare.html": "Compare", "results.html": "Results", "learn.html": "Help", "status.html": "Status" };
    nav?.querySelector("[data-classic-current]")?.remove();
    if (classic && nav && names[here] && !nav.querySelector(`a[href="${here}"]:not([hidden])`)) {
      const link = doc.createElement("a");
      link.href = here; link.textContent = names[here]; link.setAttribute("aria-current", "page"); link.dataset.classicCurrent = "";
      const order = ["index.html", "compare.html", "results.html", "learn.html", "status.html"];
      const after = [...nav.querySelectorAll("a")].find((a) => order.indexOf(a.getAttribute("href")) > order.indexOf(here));
      after ? after.before(link) : nav.appendChild(link);
    }
    for (const source of doc.querySelectorAll(".enhanced-source")) {
      source.tabIndex = classic ? 0 : -1;
      if (classic) source.removeAttribute("aria-hidden"); else source.setAttribute("aria-hidden", "true");
    }
    doc.dispatchEvent?.(new CustomEvent("viewchange", { detail: view }));
    const title = doc.querySelector(".page-title");
    if (title && here === "index.html") {
      title.dataset.modern ||= title.textContent;
      title.textContent = classic ? "Compare buying a home with renting and investing" : title.dataset.modern;
    }
  }

  async loadView() {
    try {
      const { view } = await this.#api.request("/api/public/view");
      PublicPage.applyView(this.#document, view);
    } catch {
      try { if (globalThis.localStorage?.getItem("mm-view") === "classic") PublicPage.applyView(this.#document, "classic"); } catch { /* ignore */ }
    }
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
