import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { AssumptionsPage } from "../js/pages/AssumptionsPage.mjs";

const PUBLIC = ["index", "compare", "assumptions", "results", "runs", "report", "survey", "learn", "status", "problem"];

function links(html, selector) {
  const block = html.match(selector)?.[1] ?? "";
  return [...block.matchAll(/<a [^>]*>([^<]+)<\/a>/g)].map((m) => m[1]);
}

test("every public page has the site header, with Home on every page but Home", () => {
  for (const name of PUBLIC) {
    const html = readFileSync(new URL(`../${name}.html`, import.meta.url), "utf8");
    const header = name === "index" ? ["Help", "Status", "Report a problem"] : ["Home", "Help", "Status", "Report a problem"];
    assert.deepEqual(links(html, /<nav id="siteNav"[^>]*>([\s\S]*?)<\/nav>/), header, name);
    assert.deepEqual(links(html, /<nav class="footer-links"[^>]*>([\s\S]*?)<\/nav>/), ["About", "Admin sign in"], name);
    assert.match(html, /<a href="#about" data-about>About<\/a>/, name);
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

test("a shorter stay explains the adjusted period", () => {
  assert.match(AssumptionsPage.stayNote(0, 10), /Sell earlier/);
  assert.equal(AssumptionsPage.stayNote(4, 10), "The home is sold after 4 years, and the money is invested for the remaining 6 years of the 10-year period.");
});
