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
  assert.match(b.inserted[0].innerHTML, /api\/basic\/compare/);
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
  for (const name of readdirSync(root).filter((f) => f.endsWith(".html") && f !== "assumptions.html")) {
    const html = readFileSync(new URL(name, root), "utf8");
    const page = name === "index.html" ? "home" : name.replace(".html", "");
    assert.ok(html.indexOf("js/core/fallback.js") < html.indexOf('type="module"'), name);
    assert.ok(html.includes(`<noscript>`) && html.includes(`reason=noscript&amp;page=${page}"`), name);
  }
});

test("a failed request says whether the device is offline or the server is down", async () => {
  const { connectionMessage } = await import("../js/core/HttpApi.mjs");
  assert.match(connectionMessage({ onLine: false }), /device seems to be offline/);
  assert.match(connectionMessage({ onLine: true }), /server could not be reached.*basic version/);
  assert.match(connectionMessage(undefined), /server could not be reached/);
});
