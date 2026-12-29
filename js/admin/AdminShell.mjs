// /js/admin/AdminShell.mjs
// The administrator site on GitHub Pages (report section 3.3.4.1): admin.html shows each admin screen, fetched from the back-end server over HTTPS.
// The sign-in is kept for this browser tab only (sessionStorage) and goes to the server as a header, so closing the tab signs this tab out.
// Links, forms and downloads on the admin screens are handled here so the address bar always stays on GitHub Pages.
import { Config } from "../core/Config.mjs";

export class AdminShell {
  static JAR = "mm-admin-cookies";
  static HTML = "mm-admin-html";
  static HOME = "/admin";

  constructor(win, store, server = Config.API_ORIGIN, fetcher = win.fetch.bind(win)) {
    this.win = win;
    this.doc = win.document;
    this.store = store;
    this.server = server;
    this.fetcher = fetcher;
    this.loaded = new Set();
  }

  /** The admin screen this tab shows, from ?p= (only /admin addresses; anything else is the admin home). */
  page() {
    const asked = new URLSearchParams(this.win.location.search).get("p") || "";
    return /^\/admin(\/|$|\?)/.test(asked) ? asked : AdminShell.HOME;
  }

  /** The admin screen as the admin scripts read it (they would otherwise read the Pages address). */
  here() {
    const url = new URL(this.page(), this.server);
    const win = this.win;
    return { pathname: url.pathname, search: url.search, origin: this.server, get hash() { return win.location.hash; }, reload: () => win.location.reload() };
  }

  /** True for an admin address on the server. */
  isAdmin(url) {
    return url.origin === this.server && (url.pathname === "/admin" || url.pathname.startsWith("/admin/"));
  }

  /** The Pages address that shows an admin screen. */
  shellUrl(path, hash = "") {
    const loc = this.win.location;
    return `${loc.origin}${loc.pathname}?p=${encodeURIComponent(path)}${hash}`;
  }

  /** Opens an admin screen in this tab. The same screen with only a new #part is reloaded: the browser would only scroll, not load it again. */
  go(path, hash = "") {
    const target = this.shellUrl(path, hash);
    const loc = this.win.location;
    if (target.split("#")[0] === `${loc.origin}${loc.pathname}${loc.search}`) {
      loc.hash = hash;
      loc.reload();
    } else loc.assign(target);
  }

  /** The admin address a link means: its own, or the screen named by a link to this page (admin.html?p=...). */
  linkTarget(href) {
    const here = new URL(this.page(), this.server);
    let url;
    try { url = new URL(href, here); } catch { return null; }
    const loc = this.win.location;
    if (url.origin === loc.origin && url.pathname === loc.pathname) {
      const asked = url.searchParams.get("p") || AdminShell.HOME;
      if (!/^\/admin(\/|$|\?)/.test(asked)) return null;
      const inner = new URL(asked, this.server);
      inner.hash = url.hash;
      return inner;
    }
    return this.isAdmin(url) ? url : null;
  }

  /** Gives an admin link this page's address, so opening it in a new tab, middle-clicking or copying it works. Links to a part of this screen stay as they are. */
  rewrite(link) {
    const href = link?.getAttribute?.("href");
    if (!href || href.startsWith("#") || link.hasAttribute("download")) return;
    const url = this.linkTarget(href);
    if (url) link.setAttribute("href", this.shellUrl(url.pathname + url.search, url.hash));
  }

  jar() {
    try { return JSON.parse(this.store?.getItem(AdminShell.JAR) || "{}") || {}; } catch { return {}; }
  }

  cookieHeader() {
    return Object.entries(this.jar()).map(([k, v]) => `${k}=${v}`).join("; ");
  }

  /** Keeps the cookies the server sent back (X-MM-Set-Cookie, a JSON list of Set-Cookie lines); a removed cookie is dropped. */
  keep(lines) {
    let list;
    try { list = JSON.parse(lines || "[]"); } catch { return; }
    if (!Array.isArray(list) || !list.length) return;
    const jar = this.jar();
    for (const line of list) {
      const [pair, ...attrs] = String(line).split(";");
      const at = pair.indexOf("=");
      if (at < 1) continue;
      const name = pair.slice(0, at).trim(), value = pair.slice(at + 1).trim();
      const gone = value === "" || value === '""' || attrs.some((a) => /^\s*max-age\s*=\s*0\s*$/i.test(a));
      if (gone) delete jar[name]; else jar[name] = value;
    }
    try { this.store?.setItem(AdminShell.JAR, JSON.stringify(jar)); } catch { /* storage unavailable */ }
  }

  /** One request to the admin, with this tab's sign-in and the screen it came from. */
  async request(url, init = {}) {
    const headers = new Headers(init.headers || {});
    headers.set("X-MM-Shell", "1");
    headers.set("X-MM-Page", this.page());
    const cookies = this.cookieHeader();
    if (cookies) headers.set("X-MM-Cookie", cookies);
    const response = await this.fetcher(String(url), { ...init, headers, credentials: "omit", cache: "no-store", redirect: "manual" });
    this.keep(response.headers.get("X-MM-Set-Cookie"));
    return response;
  }

  /** Lets the admin scripts' own progress checks go through request(); other addresses are fetched as usual. */
  wrapFetch() {
    const plain = this.fetcher;
    this.win.fetch = (input, init) => {
      let url;
      try { url = new URL(typeof input === "string" ? input : input.url, this.doc.baseURI); } catch { return plain(input, init); }
      return this.isAdmin(url) ? this.request(url, init) : plain(input, init);
    };
  }

  /** Shows a server answer: moves on to the next screen, saves a download, or shows the page that came back. */
  async follow(response, path) {
    const moved = response.headers.get("X-MM-Location");
    if (moved) {
      const url = new URL(moved, this.server);
      if (this.isAdmin(url)) this.go(url.pathname + url.search, url.hash);
      else this.win.location.assign(url.href);
      return "moved";
    }
    const type = response.headers.get("Content-Type") || "";
    const disposition = response.headers.get("Content-Disposition") || "";
    if (/attachment/i.test(disposition) || !/text\/html/i.test(type)) {
      await this.download(response, disposition);
      return "download";
    }
    const html = await response.text();
    try { this.store?.setItem(AdminShell.HTML, JSON.stringify({ path, html })); } catch { /* storage unavailable: the screen is fetched again */ }
    if (path === this.page()) this.win.location.reload();
    else this.win.location.assign(this.shellUrl(path));
    return "page";
  }

  async download(response, disposition) {
    const named = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition);
    const name = named ? decodeURIComponent(named[1]) : "download";
    const blob = await response.blob();
    const link = this.doc.createElement("a");
    link.href = this.win.URL.createObjectURL(blob);
    link.download = name;
    this.doc.body.append(link);
    link.click();
    link.remove();
    this.win.setTimeout(() => this.win.URL.revokeObjectURL(link.href), 10000);
  }

  /** The saved answer for this screen (from a form just sent), used once. */
  takeSaved(path) {
    try {
      const saved = JSON.parse(this.store?.getItem(AdminShell.HTML) || "null");
      this.store?.removeItem(AdminShell.HTML);
      return saved && saved.path === path ? saved.html : null;
    } catch { return null; }
  }

  /** A page load (never a form send) tried again twice when the server is briefly busy, before the problem box shows. */
  async load(url, init) {
    for (let attempt = 0; ; attempt += 1) {
      try { return await this.request(url, init); } catch (error) {
        if (attempt >= 2) throw error;
        await new Promise((done) => this.win.setTimeout(done, 1500 * (attempt + 1)));
      }
    }
  }

  async open(url) {
    try {
      const response = await this.load(url);
      return await this.follow(response, url.pathname + url.search);
    } catch { this.problem(); return "failed"; }
  }

  async send(form, submitter) {
    const url = new URL(submitter?.getAttribute?.("formaction") || form.getAttribute("action") || this.page(), this.server);
    const method = (submitter?.getAttribute?.("formmethod") || form.getAttribute("method") || "get").toLowerCase();
    const data = new this.win.FormData(form);
    if (submitter?.name) data.append(submitter.name, submitter.value);
    if (method !== "post") {
      url.search = new URLSearchParams(data).toString();
      return this.open(url);
    }
    const multipart = (form.getAttribute("enctype") || "").toLowerCase() === "multipart/form-data";
    try {
      const response = await this.request(url, { method: "POST", body: multipart ? data : new URLSearchParams(data) });
      return await this.follow(response, this.page());
    } catch { this.problem(); return "failed"; }
  }

  onClick(event) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target?.closest?.("a[href]");
    if (!link || link.hasAttribute("download")) return;
    const here = new URL(this.page(), this.server);
    const url = this.linkTarget(link.getAttribute("href"));
    if (!url) return;
    event.preventDefault();
    const same = url.pathname === here.pathname && url.search === here.search;
    // A part of this screen: the page's own tabs and sections follow the address's #part.
    if (same && url.hash) { this.win.location.hash = url.hash; return; }
    if (same) { this.go(url.pathname + url.search); return; }
    this.open(url);
  }

  onSubmit(event) {
    if (event.defaultPrevented) return;
    const form = event.target;
    let url;
    try { url = new URL(form.getAttribute("action") || this.page(), this.server); } catch { return; }
    if (!this.isAdmin(url)) return;
    event.preventDefault();
    this.send(form, event.submitter);
  }

  problem() {
    let box = this.doc.getElementById("shellProblem");
    if (!box) {
      box = this.doc.createElement("div");
      box.id = "shellProblem";
      box.className = "shell-problem";
      box.setAttribute("role", "alert");
      box.innerHTML = '<p>The admin server could not be reached. Check your connection, then <button type="button" data-retry>try again</button>.</p>';
      box.querySelector("[data-retry]").addEventListener("click", () => this.win.location.reload());
      this.doc.body.prepend(box);
    }
    return box;
  }

  /** Adds a style sheet and waits until it and the files it imports have loaded; a failed one is tried once more, then the page goes on without it. */
  loadSheet(href, tries = 2, wait = 10000) {
    return new Promise((done) => {
      const link = this.doc.createElement("link");
      link.rel = "stylesheet";
      const url = new URL(href, this.server);
      if (tries < 2) url.searchParams.set("retry", String(Date.now()));
      link.href = url.href;
      let settled = false;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        this.win.clearTimeout(timer);
        if (ok || tries <= 1) { done(ok); return; }
        link.remove();
        this.loadSheet(href, tries - 1, wait).then(done);
      };
      const timer = this.win.setTimeout(() => finish(false), wait);
      link.onload = () => finish(true);
      link.onerror = () => finish(false);
      this.doc.head.append(link);
    });
  }

  /** Puts a fetched admin screen into this page and starts its scripts. */
  async show(html) {
    const parsed = new this.win.DOMParser().parseFromString(html, "text/html");
    this.doc.title = parsed.title || this.doc.title;
    for (const link of parsed.head.querySelectorAll('link[rel="icon"]')) this.doc.head.append(this.doc.importNode(link, true));
    // The screen is shown only once its styles have loaded, so it never appears unstyled first.
    await Promise.all([...parsed.head.querySelectorAll('link[rel="stylesheet"]')].map((link) => this.loadSheet(link.getAttribute("href"))));
    const scripts = [...parsed.querySelectorAll("script[src]")].map((s) => ({ src: new URL(s.getAttribute("src"), this.server).href, module: s.type === "module" }));
    for (const s of parsed.querySelectorAll("script[src]")) s.remove();
    this.doc.body.className = parsed.body.className;
    this.doc.body.innerHTML = parsed.body.innerHTML;
    for (const link of this.doc.querySelectorAll("a[href]")) this.rewrite(link);
    // theme.js is already loaded in admin.html's head; its "page ready" step labels the theme switch on the screen just added.
    this.doc.dispatchEvent(new this.win.Event("DOMContentLoaded"));
    for (const script of scripts) {
      const path = new URL(script.src).pathname;
      if (this.loaded.has(path) || this.doc.querySelector(`head script[src^="${this.server}${path}"]`)) continue;
      this.loaded.add(path);
      if (script.module) await import(script.src);
      else await new Promise((done) => { const el = this.doc.createElement("script"); el.src = script.src; el.onload = el.onerror = done; this.doc.head.append(el); });
    }
  }

  /** A new admin tab asks the admin tabs already open for their sign-in, so opening a screen in a new tab needs no second sign-in.
      Only this site's own tabs can answer (the channel is limited to this address); closing every admin tab still signs out. */
  async borrowSignIn(wait = 400) {
    const Channel = this.win.BroadcastChannel;
    if (!Channel) return false;
    const channel = new Channel("mm-admin-sign-in");
    channel.onmessage = (event) => {
      const jar = this.jar();
      if (event.data === "ask" && Object.keys(jar).length) channel.postMessage({ jar });
      else if (event.data?.jar && !Object.keys(this.jar()).length) {
        try { this.store?.setItem(AdminShell.JAR, JSON.stringify(event.data.jar)); } catch { /* storage unavailable */ }
      }
    };
    this.channel = channel;
    if (Object.keys(this.jar()).length) return false;
    channel.postMessage("ask");
    await new Promise((done) => this.win.setTimeout(done, wait));
    return Object.keys(this.jar()).length > 0;
  }

  /** Starts admin.html: shows the screen named in ?p=, or the sign-in page when this tab is not signed in. */
  async start() {
    const base = this.doc.createElement("base");
    base.href = `${this.server}/`;
    this.doc.head.prepend(base);
    this.win.mmAdminPage = this.here();
    this.wrapFetch();
    this.win.addEventListener("click", (e) => this.onClick(e));
    this.win.addEventListener("submit", (e) => this.onSubmit(e));
    // Links the admin scripts add later get this page's address just before they are used.
    for (const kind of ["pointerdown", "focusin", "contextmenu", "auxclick"]) this.win.addEventListener(kind, (e) => this.rewrite(e.target?.closest?.("a[href]")), true);
    await this.borrowSignIn();
    const path = this.page();
    let html = this.takeSaved(path);
    if (html === null) {
      try {
        const response = await this.load(new URL(path, this.server));
        if (response.headers.get("X-MM-Location")) return this.follow(response, path);
        html = await response.text();
      } catch { this.problem(); return "failed"; }
    }
    await this.show(html);
    return "shown";
  }
}

if (typeof window !== "undefined" && window.document?.documentElement?.dataset.adminShell !== undefined) {
  new AdminShell(window, window.sessionStorage).start();
}
