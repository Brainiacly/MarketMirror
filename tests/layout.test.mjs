import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { AssumptionsPage } from "../js/pages/AssumptionsPage.mjs";

const PUBLIC = ["index", "compare", "results", "runs", "report", "survey", "learn", "status", "problem"];

function links(html, selector) {
  const block = html.match(selector)?.[1] ?? "";
  return [...block.matchAll(/<a [^>]*>([^<]+)<\/a>/g)].map((m) => m[1]);
}

test("every public page has the site header, with Home on every page but Home", () => {
  for (const name of PUBLIC) {
    const html = readFileSync(new URL(`../${name}.html`, import.meta.url), "utf8");
    const header = name === "index" ? ["Results", "Help", "Status", "Report a problem"] : ["Home", "Results", "Help", "Status", "Report a problem"];
    assert.deepEqual(links(html, /<nav id="siteNav"[^>]*>([\s\S]*?)<\/nav>/), header, name);
    assert.deepEqual(links(html, /<nav class="footer-links"[^>]*>([\s\S]*?)<\/nav>/), ["About", "Admin sign in"], name);
    assert.match(html, /<a href="#about" data-about>About<\/a>/, name);
    assert.match(html, /<a href="results.html" data-needs-results hidden/, name);
  }
});

test("Admin sign in opens the private server, and no administrator page is published here", () => {
  for (const name of PUBLIC) {
    const html = readFileSync(new URL(`../${name}.html`, import.meta.url), "utf8");
    assert.match(html, /<a href="https:\/\/142\.44\.240\.172\/admin\/login">Admin sign in<\/a>/, name);
  }
  assert.throws(() => readdirSync(new URL("../admin/", import.meta.url)));
});

test("the public pages use the live server, not the Week 1 prototype", () => {
  const source = readFileSync(new URL("../js/core/PublicPage.mjs", import.meta.url), "utf8");
  assert.match(source, /api = new HttpApi\(\)/);
});

test("comparison is one page: your details, collapsed assumptions, then Run comparison", () => {
  const html = readFileSync(new URL("../compare.html", import.meta.url), "utf8");
  const order = ["Your details", "Change assumptions (optional)", 'id="runComparison"'].map((text) => html.indexOf(text));
  assert.ok(order.every((at, i) => at > 0 && (i === 0 || at > order[i - 1])), String(order));
  assert.doesNotMatch(html, /<details[^>]*id="assumptionDetails"[^>]*\bopen\b/);
  assert.match(html, /id="inputError"/);
  const old = readFileSync(new URL("../assumptions.html", import.meta.url), "utf8");
  assert.match(old, /url=compare\.html#assumptionDetails/);
});

test("a shorter stay explains the adjusted period", () => {
  assert.match(AssumptionsPage.stayNote(0, 10), /Sell earlier/);
  assert.equal(AssumptionsPage.stayNote(4, 10), "The home is sold after 4 years, and the money is invested for the remaining 6 years of the 10-year period.");
});
