import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AdminShell } from "../js/admin/AdminShell.mjs";
import { Config } from "../js/core/Config.mjs";

const SERVER = "https://server.test";

function memory() {
  const data = new Map();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k) };
}

function fakeWin(search = "", hash = "") {
  const moves = [];
  const win = {
    location: { origin: "https://pages.test", pathname: "/MarketMirror/admin.html", search, hash, assign: (u) => moves.push(u), reload: () => moves.push("reload") },
    document: { baseURI: `${SERVER}/`, getElementById: () => null },
    moves,
  };
  return win;
}

function reply(headers = {}, body = "", status = 200) {
  return new Response(body, { status, headers });
}

test("admin.html loads the shell and the admin theme script from the configured server", () => {
  const html = readFileSync(new URL("../admin.html", import.meta.url), "utf8");
  assert.match(html, new RegExp(`<script src="${Config.API_ORIGIN.replace(/\./g, "\\.")}/static/theme\\.js\\?v=\\d+"></script>`));
  assert.match(html, /name="robots" content="noindex"/);
});

test("the admin screen comes from ?p=, and only /admin addresses are accepted", () => {
  assert.equal(new AdminShell(fakeWin(), memory(), SERVER, async () => reply()).page(), "/admin");
  assert.equal(new AdminShell(fakeWin("?p=%2Fadmin%2Fmodels%3Fjob%3D3"), memory(), SERVER, async () => reply()).page(), "/admin/models?job=3");
  assert.equal(new AdminShell(fakeWin("?p=https%3A%2F%2Fevil.test%2Fadmin"), memory(), SERVER, async () => reply()).page(), "/admin");
  assert.equal(new AdminShell(fakeWin("?p=%2Fadministrator"), memory(), SERVER, async () => reply()).page(), "/admin");
  const shell = new AdminShell(fakeWin("?p=%2Fadmin%2Ftrain%3Fjob%3D2", "#start"), memory(), SERVER, async () => reply());
  const here = shell.here();
  assert.deepEqual([here.pathname, here.search, here.hash, here.origin], ["/admin/train", "?job=2", "#start", SERVER]);
  here.reload();
  assert.deepEqual(shell.win.moves, ["reload"]);
  assert.equal(shell.shellUrl("/admin/models?a=1", "#x"), "https://pages.test/MarketMirror/admin.html?p=%2Fadmin%2Fmodels%3Fa%3D1#x");
  assert.ok(shell.isAdmin(new URL(`${SERVER}/admin`)));
  assert.ok(shell.isAdmin(new URL(`${SERVER}/admin/x`)));
  assert.ok(!shell.isAdmin(new URL(`${SERVER}/api/data`)));
  assert.ok(!shell.isAdmin(new URL("https://other.test/admin")));
});

test("the sign-in cookies are kept for this tab and removed when the server removes them", () => {
  const store = memory();
  const shell = new AdminShell(fakeWin(), store, SERVER, async () => reply());
  shell.keep(JSON.stringify(["mm_admin=abc; HttpOnly; Max-Age=7200; Path=/", "mm_admin_pending=p1; Path=/admin/login"]));
  assert.equal(shell.cookieHeader(), "mm_admin=abc; mm_admin_pending=p1");
  shell.keep(JSON.stringify(['mm_admin_pending=""; expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0; Path=/admin/login', "=bad", "noequals"]));
  assert.equal(shell.cookieHeader(), "mm_admin=abc");
  shell.keep("not json");
  shell.keep(null);
  shell.keep(JSON.stringify({}));
  assert.equal(shell.cookieHeader(), "mm_admin=abc");
  store.setItem(AdminShell.JAR, "{broken");
  assert.equal(shell.cookieHeader(), "");
  const failing = new AdminShell(fakeWin(), { getItem: () => null, setItem: () => { throw new Error("full"); }, removeItem() {} }, SERVER, async () => reply());
  failing.keep(JSON.stringify(["a=1"]));
});

test("requests carry the tab's sign-in and the current screen, never browser cookies", async () => {
  const store = memory();
  const seen = [];
  const shell = new AdminShell(fakeWin("?p=%2Fadmin%2Fmodels"), store, SERVER, async (url, init) => { seen.push([url, init]); return reply({ "X-MM-Set-Cookie": JSON.stringify(["mm_admin=new"]) }); });
  store.setItem(AdminShell.JAR, JSON.stringify({ mm_admin: "old" }));
  await shell.request(new URL(`${SERVER}/admin/jobs`), { headers: { Accept: "application/json" } });
  const [url, init] = seen[0];
  assert.equal(url, `${SERVER}/admin/jobs`);
  assert.equal(init.credentials, "omit");
  assert.equal(init.headers.get("X-MM-Shell"), "1");
  assert.equal(init.headers.get("X-MM-Page"), "/admin/models");
  assert.equal(init.headers.get("X-MM-Cookie"), "mm_admin=old");
  assert.equal(init.headers.get("Accept"), "application/json");
  assert.equal(shell.cookieHeader(), "mm_admin=new");
  store.removeItem(AdminShell.JAR);
  await shell.request(`${SERVER}/admin`);
  assert.equal(seen[1][1].headers.has("X-MM-Cookie"), false);
});

test("the admin scripts' own progress checks go through the tab's sign-in; public requests do not", async () => {
  const plain = [];
  const shell = new AdminShell(fakeWin(), memory(), SERVER, async (url, init) => { plain.push([typeof url === "string" ? url : url.url, init?.headers?.get?.("X-MM-Shell") ?? null]); return reply(); });
  shell.wrapFetch();
  await shell.win.fetch("/admin/jobs/1");
  await shell.win.fetch({ url: `${SERVER}/api/public/view` });
  await shell.win.fetch("http://[bad");
  assert.deepEqual(plain, [[`${SERVER}/admin/jobs/1`, "1"], [`${SERVER}/api/public/view`, null], ["http://[bad", null]]);
});

test("a server answer moves to the next screen, leaves for the public site, or shows the page that came back", async () => {
  const store = memory();
  const shell = new AdminShell(fakeWin("?p=%2Fadmin%2Fmodels"), store, SERVER, async () => reply());
  assert.equal(await shell.follow(reply({ "X-MM-Location": "/admin/models?saved=1#top" }), "/admin/models"), "moved");
  assert.equal(await shell.follow(reply({ "X-MM-Location": "https://pages.test/MarketMirror/?admin=0" }), "/admin/models"), "moved");
  assert.deepEqual(shell.win.moves, ["https://pages.test/MarketMirror/admin.html?p=%2Fadmin%2Fmodels%3Fsaved%3D1#top", "https://pages.test/MarketMirror/?admin=0"]);
  shell.win.moves.length = 0;
  assert.equal(await shell.follow(reply({ "Content-Type": "text/html" }, "<p>Not completed</p>", 403), "/admin/models"), "page");
  assert.deepEqual(shell.win.moves, ["reload"]);
  assert.equal(shell.takeSaved("/admin/other"), null, "a saved page is only for its own screen");
  await shell.follow(reply({ "Content-Type": "text/html" }, "<p>Logs</p>"), "/admin/logs");
  assert.equal(shell.win.moves[1], "https://pages.test/MarketMirror/admin.html?p=%2Fadmin%2Flogs");
  assert.equal(shell.takeSaved("/admin/logs"), "<p>Logs</p>");
  assert.equal(shell.takeSaved("/admin/logs"), null, "used once");
  store.setItem(AdminShell.HTML, "{broken");
  assert.equal(shell.takeSaved("/admin/logs"), null);
  const full = new AdminShell(fakeWin(), { getItem: () => null, setItem: () => { throw new Error("full"); }, removeItem() {} }, SERVER, async () => reply());
  assert.equal(await full.follow(reply({ "Content-Type": "text/html" }, "x"), "/admin"), "page");
});

test("downloads are saved under the server's file name", async () => {
  const made = [];
  const shell = new AdminShell(fakeWin(), memory(), SERVER, async () => reply());
  shell.doc.createElement = () => { const a = { click: () => made.push(["click", a.download, a.href]), remove: () => made.push(["remove"]) }; return a; };
  shell.doc.body = { append: () => made.push(["append"]) };
  const timers = [];
  shell.win.URL = { createObjectURL: () => "blob:1", revokeObjectURL: (u) => made.push(["revoke", u]) };
  shell.win.setTimeout = (fn) => timers.push(fn);
  assert.equal(await shell.follow(reply({ "Content-Type": "text/csv", "Content-Disposition": 'attachment; filename="models.csv"' }, "a,b"), "/admin"), "download");
  assert.equal(await shell.follow(reply({ "Content-Type": "application/zip" }, "z"), "/admin"), "download");
  timers.forEach((fn) => fn());
  assert.deepEqual(made.filter((m) => m[0] === "click").map((m) => m[1]), ["models.csv", "download"]);
  assert.ok(made.some((m) => m[0] === "revoke"));
});

test("links to admin screens stay on this page; other links are left alone", async () => {
  const opened = [];
  const shell = new AdminShell(fakeWin("?p=%2Fadmin%2Fmodels"), memory(), SERVER, async () => reply());
  shell.open = (url) => opened.push(url.href);
  const click = (href, extra = {}) => {
    const event = { button: 0, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, target: { closest: () => (href === null ? null : { getAttribute: () => href, hasAttribute: (n) => n === "download" && extra.download }) }, ...extra };
    shell.onClick(event);
    return event.defaultPrevented;
  };
  assert.equal(click("/admin/logs"), true);
  assert.equal(click("#jobs"), true);
  assert.equal(shell.win.location.hash, "#jobs", "a part of this screen: the address's #part changes and the page follows it");
  assert.equal(click("https://pages.test/MarketMirror/"), false);
  assert.equal(click("/admin/x", { ctrlKey: true }), false);
  assert.equal(click("/admin/x", { download: true }), false);
  assert.equal(click(null), false);
  assert.equal(click("http://[bad"), false);
  assert.equal(click("/admin/x", { defaultPrevented: true }), true);
  assert.deepEqual(opened, [`${SERVER}/admin/logs`]);
});

test("forms are sent to the server with the tab's sign-in", async () => {
  const sent = [];
  const shell = new AdminShell(fakeWin("?p=%2Fadmin%2Fsettings"), memory(), SERVER, async (url, init) => { sent.push([url, init]); return reply({ "X-MM-Location": "/admin/settings" }); });
  shell.win.FormData = class { constructor() { this.items = [["token", "t1"], ["name", "a b"]]; } append(k, v) { this.items.push([k, v]); } [Symbol.iterator]() { return this.items[Symbol.iterator](); } };
  const form = (attrs) => ({ getAttribute: (n) => attrs[n] ?? null });
  const submitter = { name: "action", value: "save", getAttribute: () => null };
  assert.equal(await shell.send(form({ action: "/admin/settings/save", method: "post" }), submitter), "moved");
  assert.equal(sent[0][1].method, "POST");
  assert.equal(sent[0][1].body.toString(), "token=t1&name=a+b&action=save");
  await shell.send(form({ action: "/admin/settings/images", method: "post", enctype: "multipart/form-data" }));
  assert.ok(sent[1][1].body instanceof shell.win.FormData);
  await shell.send(form({ action: "/admin/logs", method: "get" }), { getAttribute: (n) => (n === "formaction" ? "/admin/logs/find" : null) });
  assert.equal(sent[2][0], `${SERVER}/admin/logs/find?token=t1&name=a+b`);
  let prevented = false;
  shell.send = () => "sent";
  shell.onSubmit({ defaultPrevented: false, target: form({ action: "/admin/x" }), preventDefault: () => { prevented = true; } });
  assert.ok(prevented);
  prevented = false;
  shell.onSubmit({ defaultPrevented: false, target: form({ action: "https://pages.test/x" }), preventDefault: () => { prevented = true; } });
  shell.onSubmit({ defaultPrevented: true, target: form({ action: "/admin/x" }), preventDefault: () => { prevented = true; } });
  shell.onSubmit({ defaultPrevented: false, target: form({ action: "http://[bad" }), preventDefault: () => { prevented = true; } });
  assert.equal(prevented, false);
});

test("when the server cannot be reached, one message offers to try again", async () => {
  let tries = 0;
  const shell = new AdminShell(fakeWin(), memory(), SERVER, async () => { tries += 1; throw new Error("offline"); });
  shell.win.setTimeout = (fn) => fn();
  let shown = null;
  const box = { setAttribute() {}, set innerHTML(v) { this.html = v; }, querySelector: () => ({ addEventListener: (_, fn) => fn() }) };
  shell.doc.createElement = () => box;
  shell.doc.body = { prepend: (b) => { shown = b; } };
  assert.equal(await shell.open(new URL(`${SERVER}/admin`)), "failed");
  assert.equal(shown, box);
  assert.match(box.html, /could not be reached/);
  assert.equal(tries, 3, 'a page load is tried three times before the message shows');
  tries = 0;
  shell.doc.getElementById = () => box;
  shell.win.FormData = class { [Symbol.iterator]() { return [][Symbol.iterator](); } };
  assert.equal(await shell.send({ getAttribute: (n) => (n === "method" ? "post" : null) }), "failed");
  assert.ok(shell.win.moves.includes("reload"));
  assert.equal(tries, 1, 'a form is sent only once');
});

test("a page load that fails once while the server is busy still opens", async () => {
  let tries = 0;
  const shell = new AdminShell(fakeWin(), memory(), SERVER, async () => { tries += 1; if (tries === 1) throw new Error("busy"); return reply({ "Content-Type": "text/html" }, "<main>ok</main>"); });
  shell.win.setTimeout = (fn) => fn();
  assert.equal(await shell.open(new URL(`${SERVER}/admin/models`)), "page");
  assert.equal(tries, 2);
});

test("an admin screen waits for its styles, and a style sheet that fails is tried once more", async () => {
  const shell = new AdminShell(fakeWin(), memory(), SERVER, async () => reply());
  const added = [];
  shell.doc.createElement = () => ({ remove() { this.removed = true; } });
  shell.doc.head = { append: (link) => added.push(link) };
  const timers = [];
  shell.win.setTimeout = (fn) => { timers.push(fn); return timers.length; };
  shell.win.clearTimeout = () => {};
  const ok = shell.loadSheet("/static/css/admin.css?v=59");
  added[0].onload();
  assert.equal(await ok, true);
  assert.equal(added[0].href, `${SERVER}/static/css/admin.css?v=59`);
  const retried = shell.loadSheet("/static/css/admin.css?v=59");
  added[1].onerror();
  assert.ok(added[1].removed);
  assert.match(added[2].href, /admin\.css\?v=59&retry=\d+/);
  added[2].onload();
  added[2].onerror();
  assert.equal(await retried, true, "the second try loaded");
  const slow = shell.loadSheet("/static/x.css", 1);
  timers.at(-1)();
  assert.equal(await slow, false, "after the last try the page goes on without it");
});


test("the same screen with only a new #part is reloaded, and links to this page name an admin screen", () => {
  const shell = new AdminShell(fakeWin("?p=%2Fadmin%2Fmodels"), memory(), SERVER, async () => reply());
  shell.go("/admin/models", "#train-model");
  assert.deepEqual(shell.win.moves, ["reload"]);
  assert.equal(shell.win.location.hash, "#train-model");
  shell.go("/admin/data");
  assert.equal(shell.win.moves[1], "https://pages.test/MarketMirror/admin.html?p=%2Fadmin%2Fdata");
  assert.equal(shell.linkTarget("/admin/logs?x=1#y").href, `${SERVER}/admin/logs?x=1#y`);
  assert.equal(shell.linkTarget("https://pages.test/MarketMirror/admin.html?p=%2Fadmin%2Fdata#z").href, `${SERVER}/admin/data#z`);
  assert.equal(shell.linkTarget("https://pages.test/MarketMirror/admin.html").href, `${SERVER}/admin`);
  assert.equal(shell.linkTarget("https://pages.test/MarketMirror/admin.html?p=https%3A%2F%2Fevil.test"), null);
  assert.equal(shell.linkTarget("https://pages.test/MarketMirror/index.html"), null);
  assert.equal(shell.linkTarget("http://[bad"), null);
  const link = (href, download = false) => ({ href, getAttribute: () => href, hasAttribute: () => download, setAttribute(_, v) { this.href = v; } });
  const menu = link("/admin/data"); shell.rewrite(menu);
  assert.equal(menu.href, "https://pages.test/MarketMirror/admin.html?p=%2Fadmin%2Fdata", "a new tab or a copied link opens the admin on GitHub Pages");
  for (const keep of [link("#part"), link("https://pages.test/MarketMirror/"), link("/admin/files/x.zip", true)]) { const before = keep.href; shell.rewrite(keep); assert.equal(keep.href, before); }
  shell.rewrite(null);
  shell.rewrite({ getAttribute: () => null });
  const opened = [];
  shell.open = (u) => opened.push(u.href);
  const click = (href) => { const e = { button: 0, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, target: { closest: () => link(href) } }; shell.onClick(e); return e.defaultPrevented; };
  assert.equal(click("https://pages.test/MarketMirror/admin.html?p=%2Fadmin%2Flogs"), true);
  assert.equal(click("/admin/models"), true);
  assert.deepEqual(opened, [`${SERVER}/admin/logs`]);
  assert.equal(shell.win.moves.at(-1), "reload", "the same screen again reloads it");
});

test("a new admin tab borrows the sign-in from an admin tab already open", async () => {
  const channels = [];
  class Channel { constructor() { channels.push(this); } postMessage(m) { for (const c of channels) if (c !== this) c.onmessage?.({ data: m }); } }
  const openTab = new AdminShell(fakeWin(), memory(), SERVER, async () => reply());
  openTab.win.BroadcastChannel = Channel;
  openTab.store.setItem(AdminShell.JAR, JSON.stringify({ mm_admin: "tok" }));
  assert.equal(await openTab.borrowSignIn(0), false, "already signed in: asks nobody");
  const newTab = new AdminShell(fakeWin(), memory(), SERVER, async () => reply());
  newTab.win.BroadcastChannel = Channel;
  newTab.win.setTimeout = (fn) => fn();
  assert.equal(await newTab.borrowSignIn(0), true);
  assert.equal(newTab.cookieHeader(), "mm_admin=tok");
  channels[0].onmessage({ data: { jar: { mm_admin: "other" } } });
  assert.equal(openTab.cookieHeader(), "mm_admin=tok", "a tab that is signed in keeps its own sign-in");
  const alone = new AdminShell(fakeWin(), memory(), SERVER, async () => reply());
  alone.win.BroadcastChannel = class { postMessage() {} };
  alone.win.setTimeout = (fn) => fn();
  assert.equal(await alone.borrowSignIn(0), false, "no other admin tab: the sign-in page shows");
  alone.channel.onmessage({ data: "ask" });
  const full = new AdminShell(fakeWin(), { getItem: () => null, setItem: () => { throw new Error("full"); }, removeItem() {} }, SERVER, async () => reply());
  full.win.BroadcastChannel = class { postMessage() {} };
  full.win.setTimeout = (fn) => fn();
  await full.borrowSignIn(0);
  full.channel.onmessage({ data: { jar: { a: "1" } } });
  assert.equal(await new AdminShell(fakeWin(), memory(), SERVER, async () => reply()).borrowSignIn(0), false, "no channel support: nothing to borrow");
});
