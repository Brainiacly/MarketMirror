// /tests/fallback.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";

const SOURCE = readFileSync(new URL("../js/core/fallback.js", import.meta.url), "utf8");

function browser(path = "/MarketMirror/compare.html") {
  const listeners = {}, images = [], timers = [], inserted = [];
  const main = { firstChild: null, insertBefore: (node) => inserted.push(node) };
  const attrs = {};
  const document = {
    documentElement: { getAttribute: (k) => attrs[k] ?? null, setAttribute: (k, v) => { attrs[k] = v; } },
    getElementById: (id) => (id === "main" ? main : inserted.find((n) => n.id === id) || null),
    createElement: () => ({ setAttribute() {}, id: "", className: "", innerHTML: "" }),
    body: main,
  };
  const window = {
    document, location: { pathname: path },
    addEventListener: (name, fn) => { listeners[name] = fn; },
    setTimeout: (fn, ms) => timers.push([fn, ms]),
    Image: function Image() { images.push(this); },
  };
  vm.runInNewContext(SOURCE, { window, globalThis: window, encodeURIComponent });
  return { window, listeners, images, timers, inserted, attrs };
}

test("a script that fails to load shows the basic version and records it once", () => {
  const b = browser();
  b.listeners.error({ target: { tagName: "SCRIPT" } });
  b.listeners.error({ target: { tagName: "SCRIPT" } });
  assert.equal(b.images.length, 1);
  assert.equal(b.images[0].src, "https://142.44.240.172/api/basic/seen?reason=load-failed&page=compare");
  assert.equal(b.inserted.length, 1);
  assert.match(b.inserted[0].innerHTML, /href="basic\.html"/);
  assert.doesNotMatch(b.inserted[0].innerHTML, /142\.44/);
});

test("a missing picture or a server that is down is not mistaken for a broken page", () => {
  const b = browser();
  b.listeners.error({ target: { tagName: "IMG" } });
  b.listeners.error({ target: { tagName: "LINK" } });
  b.listeners.unhandledrejection({ reason: { connection: true, message: "down" } });
  assert.equal(b.images.length, 0);
  assert.equal(b.inserted.length, 0);
  b.listeners.unhandledrejection({ reason: new Error("bug") });
  assert.equal(b.inserted.length, 1);
});

test("a script error or a page that never finishes starting falls back too", () => {
  const b = browser("/index.html");
  b.listeners.unhandledrejection();
  assert.match(b.images[0].src, /reason=script-error&page=home/);
  const c = browser("/status.html");
  c.listeners.load();
  assert.equal(c.timers[0][1], 6000);
  c.attrs["data-mm-ready"] = "yes";
  c.timers[0][0]();
  assert.equal(c.images.length, 0);
  const d = browser("/");
  d.listeners.load();
  d.timers[0][0]();
  assert.match(d.images[0].src, /reason=load-failed&page=home/);
  const e = browser();
  e.listeners.error({ target: null });
  assert.match(e.images[0].src, /reason=script-error/);
  assert.equal(e.window.MarketMirrorFallback.page, "compare");
});

test("every public page loads the fallback and has a no-scripts notice that records its page", () => {
  const root = new URL("../", import.meta.url);
  for (const name of readdirSync(root).filter((f) => f.endsWith(".html") && !["assumptions.html", "basic.html", "admin.html"].includes(f))) {
    const html = readFileSync(new URL(name, root), "utf8");
    const page = name === "index.html" ? "home" : name.replace(".html", "");
    assert.ok(html.indexOf("js/core/fallback.js") < html.indexOf('type="module"'), name);
    assert.ok(html.includes(`<noscript>`) && html.includes(`reason=noscript&amp;page=${page}"`), name);
  }
});

test("the basic page lives on GitHub Pages, needs no scripts, and every fallback link points to it", () => {
  const root = new URL("../", import.meta.url);
  const basic = readFileSync(new URL("basic.html", root), "utf8");
  assert.doesNotMatch(basic, /type="module"|fallback\.js/);
  assert.match(basic, /<form class="basic-form" method="post" action="https:\/\/142\.44\.240\.172\/api\/basic\/compare">/);
  for (const t of [10, 15, 20, 25, 30]) assert.match(basic, new RegExp(`<option value="${t}"`));
  for (const t of [5, 35, 40, 45, 50]) assert.doesNotMatch(basic, new RegExp(`<option value="${t}"`));
  for (const name of readdirSync(root).filter((f) => f.endsWith(".html"))) {
    const html = readFileSync(new URL(name, root), "utf8");
    assert.doesNotMatch(html, /href="https:\/\/142\.44\.240\.172\/api\/basic/, name);
  }
});

test("a failed request says whether the device is offline or the server is down", async () => {
  const { connectionMessage } = await import("../js/core/HttpApi.mjs");
  assert.match(connectionMessage({ onLine: false }), /device seems to be offline/);
  assert.match(connectionMessage({ onLine: true }), /temporarily unavailable/);
  assert.doesNotMatch(connectionMessage({ onLine: true }), /142\.44|basic/);
  assert.match(connectionMessage(undefined), /temporarily unavailable/);
});

test("one failed request is not an outage: the health check decides, and any answer clears the banner", async () => {
  const { HttpApi } = await import("../js/core/HttpApi.mjs");
  const events = [];
  const saved = globalThis.document;
  globalThis.document = { dispatchEvent: (e) => events.push(e.type) };
  try {
    const ok = { ok: true, json: async () => ({ fine: true }) };
    const busyThenHealthy = new HttpApi(async (url) => { if (url.endsWith("/api/compare")) throw new TypeError("Failed to fetch"); return ok; });
    await assert.rejects(busyThenHealthy.request("/api/compare", {}), (error) => error.connection === false && /did not finish/.test(error.message));
    assert.deepEqual(events, ["mm-connection-ok"]);
    events.length = 0;
    const down = new HttpApi(async () => { throw new TypeError("Failed to fetch"); });
    await assert.rejects(down.request("/api/data"), (error) => error.connection === true && /temporarily unavailable/.test(error.message));
    assert.deepEqual(events, ["mm-connection"]);
    events.length = 0;
    const back = new HttpApi(async () => ok);
    assert.deepEqual(await back.request("/api/data"), { fine: true });
    assert.deepEqual(events, ["mm-connection-ok"]);
  } finally {
    globalThis.document = saved;
  }
});
