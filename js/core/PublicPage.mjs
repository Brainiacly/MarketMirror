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
    document.documentElement.setAttribute("data-mm-ready", "yes");
    const page = new this(document, window);
    page.shell.start();
    PublicPage.showPictures(document);
    PublicPage.estimatesNotice(document);
    page.showResultsLink();
    page.loadView();
    page.start();
    return page;
  }

  /* The estimates reminder shows on every comparison page until the visitor closes it for this browser session. */
  static estimatesNotice(doc, store = globalThis.sessionStorage) {
    const notice = doc.getElementById("estimatesNotice"), close = doc.getElementById("closeEstimates");
    if (!notice || !close) return;
    try { if (store?.getItem("mm-estimates-closed") === "1") { notice.hidden = true; return; } } catch { /* storage unavailable */ }
    close.hidden = false;
    close.addEventListener("click", () => {
      notice.hidden = true;
      try { store?.setItem("mm-estimates-closed", "1"); } catch { /* storage unavailable */ }
    });
  }

  /* Picture slots stay hidden until their image file loads, so a page never shows a broken image. */
  static showPictures(doc) {
    for (const img of doc.querySelectorAll(".page-picture img")) {
      const figure = img.closest(".page-picture");
      const show = () => { figure.hidden = !(img.naturalWidth > 0); };
      if (img.complete) show(); else { img.addEventListener("load", show, { once: true }); img.addEventListener("error", show, { once: true }); }
    }
  }

  /* Classic view (set by an administrator): the public site as described in the report. */
  static applyView(doc, view, persist = true) {
    const root = doc.documentElement, week1 = view === "week1", classic = view === "classic" || week1;
    if (persist) try { globalThis.localStorage?.setItem("mm-view", week1 ? "week1" : classic ? "classic" : "modern"); } catch { /* storage unavailable */ }
    if (classic) { root.dataset.view = "classic"; root.dataset.theme = "light"; } else { delete root.dataset.view; }
    if (week1) root.dataset.edition = "week1"; else delete root.dataset.edition;
    PublicPage.#week1Links(doc, week1);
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
    if (title && here === "compare.html") {
      title.dataset.modern ||= title.textContent;
      title.textContent = week1 ? "Comparison inputs" : title.dataset.modern;
    }
  }

  /** Week One header: Help, Status and Report a problem, as in the Week 1 prototype (CSS hides the other links). */
  static #week1Links(doc, on) {
    const nav = doc.getElementById("siteNav");
    nav?.querySelector("[data-week1]")?.remove();
    if (!on || !nav) return;
    const link = doc.createElement("a");
    link.href = "problem.html"; link.textContent = "Report a problem"; link.dataset.week1 = "";
    if ((doc.location?.pathname || "").endsWith("problem.html")) link.setAttribute("aria-current", "page");
    nav.appendChild(link);
  }

  /** The admin preview passes unsaved settings in the address: ?preview={"view":…,"layout":…}. */
  static previewSettings(win) {
    try {
      const raw = new URLSearchParams(win?.location?.search || "").get("preview");
      const value = raw ? JSON.parse(raw) : null;
      return value && typeof value === "object" ? value : null;
    } catch { return null; }
  }

  #startPreview(preview) {
    const doc = this.#document;
    PublicPage.applyView(doc, preview.view || "modern", false);
    PublicPage.applyLayout(doc, preview.layout || null, preview.view || "modern", false);
    if (!doc.getElementById("previewBadge")) {
      const badge = doc.createElement("div");
      badge.id = "previewBadge"; badge.className = "preview-badge"; badge.setAttribute("role", "note");
      badge.textContent = "Preview · not saved";
      doc.body.appendChild(badge);
    }
    // Tell the admin page that the preview loaded (it shows a fallback if this never arrives).
    try { this.#window.parent?.postMessage?.({ type: "mm-preview-ready" }, "*"); } catch { /* not framed */ }
    // Links inside the preview keep the preview settings, so other pages can be checked too.
    const params = new URLSearchParams(this.#window.location.search);
    doc.addEventListener("click", (event) => {
      const a = event.target.closest?.("a[href]");
      if (!a || a.dataset.keepTheme !== undefined) return;
      const url = new URL(a.getAttribute("href"), this.#window.location.href);
      if (url.origin !== this.#window.location.origin || !url.pathname.endsWith(".html")) return;
      url.searchParams.set("preview", params.get("preview"));
      if (params.get("theme")) url.searchParams.set("theme", params.get("theme"));
      a.href = url.toString();
    }, true);
  }

  async loadView() {
    const preview = PublicPage.previewSettings(this.#window);
    if (preview) { this.#startPreview(preview); this.showResultsLink(); return; }
    try {
      const { view, layout } = await this.#api.request("/api/public/view");
      PublicPage.applyView(this.#document, view);
      PublicPage.applyLayout(this.#document, layout, view);
    } catch {
      try { if (globalThis.localStorage?.getItem("mm-view") === "classic") PublicPage.applyView(this.#document, "classic"); } catch { /* ignore */ }
      try { PublicPage.applyLayout(this.#document, JSON.parse(globalThis.localStorage?.getItem("mm-layout") || "null"), "modern"); } catch { /* ignore */ }
    }
    this.showResultsLink();
  }

  static LINKS = Object.freeze({
    home: ["index.html", "Home"], compare: ["compare.html", "Compare"], results: ["results.html", "Results"], runs: ["runs.html", "Side by side"],
    help: ["learn.html", "Help"], status: ["status.html", "Status"], problem: ["problem.html", "Report a problem"]
  });

  static FONTS = Object.freeze({
    site: "var(--font)", system: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', serif: 'Georgia, "Times New Roman", serif',
    rounded: 'ui-rounded, "SF Pro Rounded", Nunito, "Segoe UI", sans-serif', mono: 'ui-monospace, "Cascadia Mono", Consolas, monospace'
  });

  /* Beta layout (Settings > Site layout): the header holds only what the administrator placed in it, the other links go in a left sidebar, with dividers and fonts as set. */
  static applyLayout(doc, layout, view, persist = true) {
    const root = doc.documentElement;
    const on = Boolean(layout?.beta) && view !== "classic" && view !== "week1";
    if (persist) try { globalThis.localStorage?.setItem("mm-layout", on ? JSON.stringify(layout) : ""); } catch { /* storage unavailable */ }
    const top = doc.querySelector(".header-top"), bar = doc.querySelector(".header-bar");
    const brand = doc.querySelector(".site-header .brand, #siteSidebar .brand"), title = doc.querySelector(".page-title"), theme = doc.querySelector("[data-theme-toggle]");
    doc.getElementById("betaBar")?.remove();
    doc.getElementById("siteSidebar")?.remove();
    if (!top || !bar) return;
    if (!on) {
      for (const node of [brand, title, theme]) if (node) bar.appendChild(node);
      bar.hidden = false;
      delete root.dataset.layout; delete root.dataset.sidebar; delete root.dataset.titleAlign;
      for (const g of ["title", "header", "sidebar"]) for (const p of ["font", "size", "weight"]) root.style.removeProperty(`--bt-${g}-${p}`);
      doc.dispatchEvent?.(new CustomEvent("layoutchange", { detail: "standard" }));
      return;
    }
    root.dataset.layout = "beta";
    root.dataset.titleAlign = layout.title_align === "left" ? "left" : "center";
    for (const [g, f] of Object.entries(layout.fonts || {})) {
      root.style.setProperty(`--bt-${g}-font`, PublicPage.FONTS[f.family] || PublicPage.FONTS.site);
      root.style.setProperty(`--bt-${g}-size`, `${Number(f.size) || 16}px`);
      root.style.setProperty(`--bt-${g}-weight`, String(Number(f.weight) || 600));
    }
    const here = (doc.location?.pathname || "").split("/").pop() || "index.html";
    const make = (id, place) => {
      if (id === "brand") return brand;
      if (id === "title") return title;
      if (id === "theme") return theme;
      if (id === "divider") { const d = doc.createElement(place === "header" ? "span" : "hr"); d.className = "beta-divider"; d.setAttribute("aria-hidden", "true"); return d; }
      if (id === "space") { const s = doc.createElement("span"); s.className = "beta-space"; s.setAttribute("aria-hidden", "true"); return s; }
      const [href, label] = PublicPage.LINKS[id] || [];
      if (!href) return null;
      const a = doc.createElement("a");
      a.href = href; a.textContent = label; a.className = "beta-link";
      if (href === here) a.setAttribute("aria-current", "page");
      if (id === "results") a.dataset.needsResults = "";
      return a;
    };
    const header = doc.createElement("div");
    header.id = "betaBar"; header.className = "beta-bar";
    for (const id of layout.header || []) { const n = make(id, "header"); if (n) header.appendChild(n); }
    top.prepend(header);
    bar.hidden = true;   // brand, title or switch left out of both lists stay here, unseen
    // Dividers only between items: none at the ends, never two in a row (for example after an item was taken out).
    const tidy = (ids) => ids.filter((id, i, list) => id !== "divider" || (i > 0 && i < list.length - 1 && list[i - 1] !== "divider"));
    const items = tidy(layout.sidebar || []).map((id) => make(id, "sidebar")).filter(Boolean);
    root.dataset.sidebar = items.length ? "on" : "none";
    if (items.length) {
      const aside = doc.createElement("aside");
      aside.id = "siteSidebar"; aside.className = "site-sidebar";
      const nav = doc.createElement("nav");
      nav.setAttribute("aria-label", "Site");
      for (const n of items) nav.appendChild(n);
      aside.appendChild(nav);
      doc.querySelector(".site-header")?.after(aside);
    }
    doc.dispatchEvent?.(new CustomEvent("layoutchange", { detail: "beta" }));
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
