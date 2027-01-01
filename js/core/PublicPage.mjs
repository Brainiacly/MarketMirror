import { SiteShell } from "../components/SiteShell.mjs";
import { HttpApi } from "./HttpApi.mjs";
import { Config } from "./Config.mjs";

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
    PublicPage.connectionBanner(document, window);
    PublicPage.maintenanceBanner(document, PublicPage.cachedMaintenance(globalThis.localStorage), globalThis.localStorage);
    PublicPage.adminCorner(document, window, globalThis.localStorage);
    PublicPage.keepPageInPlace(document, window);
    page.showResultsLink();
    page.loadView();
    page.start();
    return page;
  }

  /* When the server cannot be reached, one banner at the very top says so, stays in view while scrolling, and offers Try again. */
  static connectionBanner(doc, win) {
    const show = (offline) => {
      let box = doc.getElementById("connectionBanner");
      if (!box) {
        box = doc.createElement("div");
        box.id = "connectionBanner";
        box.className = "banner warn connection-banner";
        box.setAttribute("role", "alert");
        const main = doc.getElementById("main");
        if (!main) return null;
        // First in the page's content column, so it lines up with the cards and sits below the educational notice.
        const column = main.querySelector?.(".content") || main;
        column.insertBefore(box, column.firstChild);
      }
      const status = /status\.html$/.test(win?.location?.pathname || "") ? "" : '<a href="status.html">Check status</a>';
      const [title, detail] = offline
        ? ["You're offline", "Check your internet connection, then press Try again. Anything you typed stays in this browser tab."]
        : ["Market Mirror is temporarily unavailable", "It is usually back within a few minutes. Anything you typed stays in this browser tab, so you won't have to start over."];
      box.innerHTML = `<div class="banner-text"><p class="banner-title">${title}</p><p>${detail}</p></div>`
        + `<div class="banner-actions"><button type="button" class="btn btn-primary" data-retry>Try again</button>${offline ? "" : status}</div>`;
      box.querySelector("[data-retry]").addEventListener("click", () => win.location.reload());
      box.hidden = false;
      return box;
    };
    doc.addEventListener?.("mm-connection", (event) => show(Boolean(event.detail?.offline)));
    doc.addEventListener?.("mm-connection-ok", () => { const box = doc.getElementById("connectionBanner"); if (box) box.remove(); });
    win?.addEventListener?.("online", () => { const box = doc.getElementById("connectionBanner"); if (box) win.location.reload(); });
    return show;
  }

  /* On wide screens only the middle of the page scrolls. A jump to a section scrolls that middle part alone, so the header and footer never slide out of place. */
  static keepPageInPlace(doc, win) {
    const frame = doc.getElementById("main");
    if (!frame || !win?.matchMedia) return false;
    const wide = () => !win.matchMedia("(max-width: 640px)").matches;
    const settle = () => { if (wide()) { const el = doc.scrollingElement || doc.documentElement; if (el && el.scrollTop) el.scrollTop = 0; if (doc.body && doc.body.scrollTop) doc.body.scrollTop = 0; } };
    const jump = (id, smooth) => {
      const target = id && doc.getElementById(id);
      if (!target || !frame.contains(target) || !wide()) return false;
      const top = target.getBoundingClientRect().top - frame.getBoundingClientRect().top + frame.scrollTop - 12;
      frame.scrollTo({ top: Math.max(0, top), behavior: smooth ? "smooth" : "auto" });
      if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
      target.focus?.({ preventScroll: true });
      settle();
      return true;
    };
    doc.addEventListener("click", (event) => {
      const link = event.target.closest?.('a[href^="#"]');
      if (!link || link.hasAttribute("data-about") || event.defaultPrevented) return;
      const id = decodeURIComponent(link.getAttribute("href").slice(1));
      if (id && jump(id, true)) { event.preventDefault(); win.history?.replaceState?.(null, "", `#${id}`); }
    });
    win.addEventListener("scroll", settle, { passive: true });
    win.addEventListener("resize", settle);
    win.addEventListener("load", () => { settle(); const id = decodeURIComponent((win.location.hash || "").slice(1)); if (id) jump(id, false); });
    return true;
  }

  static ADMIN_KEY = "mm-admin-signed-in";

  /* Signed in as an administrator: the footer shows "Admin site" and "Sign out" in place of "Admin sign in". The admin's Main site link adds ?admin=1;
     signing out adds ?admin=0. The public site cannot read the admin sign-in itself, so this only changes the links shown; Admin still checks the sign-in. */
  static ADMIN_IDLE_MS = 2 * 60 * 60 * 1000;   // an Admin sign-in ends after 2 idle hours, so the links stop showing then too

  static adminCorner(doc, win, store, now = Date.now()) {
    let on = false;
    try {
      const url = new URL(win.location.href);
      const flag = url.searchParams.get("admin");
      if (flag === "1") store?.setItem(PublicPage.ADMIN_KEY, String(now));
      if (flag === "0") store?.removeItem(PublicPage.ADMIN_KEY);
      if (flag !== null) {
        url.searchParams.delete("admin");
        win.history?.replaceState?.(null, "", url.pathname + url.search + url.hash);
      }
      const since = Number(store?.getItem(PublicPage.ADMIN_KEY));
      on = Number.isFinite(since) && since > 0 && now - since < PublicPage.ADMIN_IDLE_MS;
      if (!on) store?.removeItem(PublicPage.ADMIN_KEY);
    } catch { on = false; }
    doc.getElementById("adminCorner")?.remove();
    const signIn = [...(doc.querySelectorAll?.('.footer-links a[href="admin.html"]') || [])];
    for (const link of signIn) link.hidden = on;
    if (!on) return null;
    const links = signIn[0]?.parentElement || doc.querySelector(".footer-links");
    if (!links) return null;
    const corner = doc.createElement("span");
    corner.id = "adminCorner";
    corner.className = "admin-corner";
    corner.innerHTML = `<a class="admin-link" href="admin.html" data-keep-theme>Admin site</a>`
      + `<a class="admin-link admin-signout" href="admin.html?p=${encodeURIComponent("/admin/signout")}" data-keep-theme>Sign out</a>`;
    links.insertBefore(corner, signIn[0] || null);
    return corner;
  }

  static MAINTENANCE_KEY = "mm-maintenance";
  static DISMISSED_KEY = "mm-maintenance-dismissed";

  /** One notice's identity: a changed time or message counts as a new notice, so it shows again after an older one was dismissed. */
  static noticeKey(n) {
    return [n.id, n.starts_at, n.ends_at, n.message].join("|");
  }

  /** The last notices the server sent, so a page shows them at once instead of flashing them in after loading. Ended notices are dropped. */
  static cachedMaintenance(store, now = Date.now()) {
    try {
      const saved = JSON.parse(store?.getItem(PublicPage.MAINTENANCE_KEY) || "[]");
      return Array.isArray(saved) ? saved.filter((n) => !n.ends_at || Date.parse(n.ends_at) > now) : [];
    } catch {
      return [];
    }
  }

  /* Scheduled maintenance: at the top of every public page, kept across refreshes and pages until the visitor dismisses that notice.
     fresh=true means the list came from the server and replaces the remembered one; only then can an empty list remove the banner. */
  static maintenanceBanner(doc, notices, store, fresh = false) {
    const main = doc.getElementById?.("main");
    if (!main) return null;
    let dismissed = [];
    try { dismissed = JSON.parse(store?.getItem(PublicPage.DISMISSED_KEY) || "[]"); } catch { dismissed = []; }
    if (fresh) {
      try {
        store?.setItem(PublicPage.MAINTENANCE_KEY, JSON.stringify(notices));
        const live = new Set(notices.map(PublicPage.noticeKey));
        store?.setItem(PublicPage.DISMISSED_KEY, JSON.stringify(dismissed.filter((k) => live.has(k))));
      } catch { /* storage unavailable */ }
    }
    const shown = notices.filter((n) => !dismissed.includes(PublicPage.noticeKey(n)));
    let box = doc.getElementById("maintenanceBanner");
    if (!shown.length) {
      if (box && (fresh || !notices.length)) box.remove();
      return null;
    }
    if (!box) {
      box = doc.createElement("div");
      box.id = "maintenanceBanner";
      box.className = "banner warn maintenance-banner";
      box.setAttribute("role", "status");
      main.insertBefore(box, main.firstChild);
    }
    const time = (value) => { try { return new Date(value).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }); } catch { return value; } };
    const esc = (text) => String(text ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
    box.innerHTML = shown.map((n) => `<div class="maintenance-item" data-key="${esc(PublicPage.noticeKey(n))}"><p><strong>${n.active ? "Maintenance in progress" : "Scheduled maintenance"}:</strong> `
      + `${esc(time(n.starts_at))} to ${esc(time(n.ends_at))}. ${esc(n.message)}</p>`
      + '<button type="button" class="banner-close" aria-label="Dismiss this maintenance notice" title="Dismiss">×</button></div>').join("");
    for (const button of box.querySelectorAll(".banner-close")) {
      button.addEventListener("click", () => {
        const key = button.closest(".maintenance-item").dataset.key;
        try { store?.setItem(PublicPage.DISMISSED_KEY, JSON.stringify([...new Set([...dismissed, key])])); } catch { /* storage unavailable */ }
        dismissed.push(key);
        button.closest(".maintenance-item").remove();
        if (!box.querySelector(".maintenance-item")) box.remove();
      });
    }
    return box;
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
    PublicPage.week1Words(doc, week1);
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
  /** Week 1 proposal: the wording shown in the report's prototype screens (data-week1-html), and back again for the other views. */
  static week1Words(doc, on) {
    for (const el of doc.querySelectorAll?.("[data-week1-html]") || []) {
      if (on && el.dataset.modernHtml === undefined) { el.dataset.modernHtml = el.innerHTML; el.innerHTML = el.dataset.week1Html; }
      else if (!on && el.dataset.modernHtml !== undefined) { el.innerHTML = el.dataset.modernHtml; delete el.dataset.modernHtml; }
    }
    for (const link of doc.querySelectorAll?.('.footer-links a[href$="/admin/login"]') || []) {
      link.dataset.modernHtml ??= link.innerHTML;
      link.innerHTML = on ? "Admin sign in" : link.dataset.modernHtml;
    }
    return true;
  }

  static #week1Links(doc, on) {
    const nav = doc.getElementById("siteNav");
    nav?.querySelector("[data-week1]")?.remove();
    if (!on || !nav || nav.querySelector('a[href="problem.html"]')) return;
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
    let saved = null;
    try { saved = await this.#api.request("/api/public/view"); } catch { /* the site still works with its built-in look */ }
    if (saved) {
      const { maintenance, items, chart_colors: colors } = saved;
      PublicPage.applyChartColors(this.#document, colors);
      if (Array.isArray(maintenance) && !preview) PublicPage.maintenanceBanner(this.#document, maintenance, globalThis.localStorage, true);
      PublicPage.applyItems(this.#document, items, (path) => Config.apiUrl(path));
      PublicPage.applyLogo(this.#document, items, (path) => Config.apiUrl(path));
    }
    if (preview) {
      // The preview shows the unsaved look and page-link choice on top of everything already saved (pictures, logo, colors and the sidebar's links).
      const layout = preview.layout ? { ...(saved?.layout || {}), ...preview.layout } : saved?.layout || null;
      if (layout?.beta && !(layout.sidebar || []).length) Object.assign(layout, PublicPage.DEFAULT_LAYOUT);
      this.#startPreview({ ...preview, layout });
      this.showResultsLink();
      return;
    }
    if (saved) {
      PublicPage.applyView(this.#document, saved.view);
      PublicPage.applyLayout(this.#document, saved.layout, saved.view);
    } else {
      try { if (globalThis.localStorage?.getItem("mm-view") === "classic") PublicPage.applyView(this.#document, "classic"); } catch { /* ignore */ }
      try { PublicPage.applyLayout(this.#document, JSON.parse(globalThis.localStorage?.getItem("mm-layout") || "null"), "modern"); } catch { /* ignore */ }
    }
    // The layout moves the header items around, so put Admin site and Sign out back in the top-right corner, beside the theme button.
    PublicPage.adminCorner(this.#document, this.#window, globalThis.localStorage);
    this.showResultsLink();
  }

  /** Settings > Pictures and charts: a custom logo replaces the built-in one beside the site name on every page. The built-in logo stays when none is chosen. */
  static applyLogo(doc, items, url = (path) => path) {
    const image = items?.logo?.find?.((entry) => entry.item === "image")?.image;
    if (!image || !/^\/api\/public\/view\?image=\d+$/.test(image)) return false;
    for (const img of doc.querySelectorAll?.(".brand img") || []) {
      img.src = url(image); img.classList.add("custom-logo"); img.removeAttribute("width");
    }
    return true;
  }

  /** Settings > Pictures and charts: the two path colors an administrator chose, used in day mode only (night and eye comfort keep their own).
   *  Only the two known chart variables and plain #rrggbb colors are accepted. */
  static applyChartColors(doc, colors) {
    const root = doc?.documentElement;
    if (!root || !colors || typeof colors !== "object") return 0;
    let style = doc.getElementById?.("mm-chart-colors");
    const rules = Object.entries(colors).filter(([k, v]) => (k === "--chart-buy" || k === "--chart-rent") && /^#[0-9a-fA-F]{6}$/.test(String(v)));
    if (!rules.length) return 0;
    if (!style) { style = doc.createElement("style"); style.id = "mm-chart-colors"; doc.head?.appendChild(style); }
    style.textContent = `:root:not([data-theme="dark"]):not([data-theme="comfort"]) { ${rules.map(([k, v]) => `${k}: ${v};`).join(" ")} }`;
    return rules.length;
  }

  /** Settings > Site layout: hide optional parts, put them in the chosen order, and use a custom picture where one is chosen. Each part carries
   *  data-item="name" inside an element with data-items="page"; required parts are never hidden here. The original picture stays when none is chosen. */
  static applyItems(doc, items, url = (path) => path) {
    const box = doc.querySelector?.("[data-items]");
    const list = box && items && Array.isArray(items[box.dataset.items]) ? items[box.dataset.items] : null;
    if (!list) return false;
    const parts = new Map([...box.querySelectorAll("[data-item]")].map((el) => [el.dataset.item, el]));
    for (const entry of list) {
      const el = parts.get(entry.item);
      if (!el) continue;
      if (!el.hasAttribute("data-required")) el.toggleAttribute("data-item-hidden", !entry.shown);
      if (entry.image && /^\/api\/public\/view\?image=\d+$/.test(entry.image)) {
        const img = el.matches?.("img") ? el : el.querySelector?.("img");
        if (img) {
          // A chosen picture brings its own alt text, and its slot shows once the file loads (slots with no built-in picture start hidden).
          if (typeof entry.alt === "string" && entry.alt) img.alt = entry.alt;
          const figure = img.closest?.(".page-picture");
          if (figure) img.addEventListener?.("load", () => { figure.hidden = false; }, { once: true });
          img.src = url(entry.image);
        }
      }
    }
    // Parts that share a parent are put in the saved order, starting where the first of them stood.
    const groups = new Map();
    for (const entry of list) {
      const el = parts.get(entry.item);
      if (!el?.parentElement) continue;
      if (!groups.has(el.parentElement)) groups.set(el.parentElement, []);
      groups.get(el.parentElement).push(el);
    }
    for (const [parent, els] of groups) {
      if (els.length < 2) continue;
      const first = [...parent.children].find((child) => els.includes(child));
      const marker = doc.createElement("span");
      parent.insertBefore(marker, first);
      for (const el of els) parent.insertBefore(el, marker);
      marker.remove();
    }
    return true;
  }

  /** The sidebar layout's starting lists, used by the admin preview when no sidebar has been saved yet (matches site_layout.DEFAULT). */
  static DEFAULT_LAYOUT = Object.freeze({ header: ["brand", "title", "theme"], sidebar: ["home", "compare", "results", "runs", "divider", "help", "status", "divider", "problem"] });

  static LINKS = Object.freeze({
    home: ["index.html", "Home"], compare: ["compare.html", "Compare"], results: ["results.html", "Results"], runs: ["runs.html", "Side by side"],
    help: ["learn.html", "Help"], status: ["status.html", "Status"], problem: ["problem.html", "Report a problem"]
  });

  static FONTS = Object.freeze({
    site: "var(--font)", system: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', serif: 'Georgia, "Times New Roman", serif',
    rounded: 'ui-rounded, "SF Pro Rounded", Nunito, "Segoe UI", sans-serif', mono: 'ui-monospace, "Cascadia Mono", Consolas, monospace'
  });

  /* Sidebar view (Settings > Public site): the header holds only what the administrator placed in it, the other links go in a left sidebar, with dividers and fonts as set. */
  static applyLayout(doc, layout, view, persist = true) {
    const root = doc.documentElement;
    const on = Boolean(layout?.beta) && view !== "classic" && view !== "week1";
    if (persist) try { globalThis.localStorage?.setItem("mm-layout", on ? JSON.stringify(layout) : ""); } catch { /* storage unavailable */ }
    const top = doc.querySelector(".header-top"), bar = doc.querySelector(".header-bar");
    const brand = doc.querySelector(".site-header .brand, #siteSidebar .brand"), title = doc.querySelector(".page-title"), theme = doc.querySelector("[data-theme-toggle]");
    const vision = doc.querySelector("[data-vision-toggle]");
    doc.getElementById("betaBar")?.remove();
    doc.getElementById("siteSidebar")?.remove();
    if (!top || !bar) return;
    if (!on) {
      for (const node of [brand, title, theme, vision]) if (node) bar.appendChild(node);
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
      if (id === "theme") {
        // The color-blind charts switch always travels with the day and night switch, wherever the administrator places it.
        if (!vision) return theme;
        const both = doc.createDocumentFragment();
        for (const node of [theme, vision]) if (node) both.appendChild(node);
        return both.childNodes.length ? both : null;
      }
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
