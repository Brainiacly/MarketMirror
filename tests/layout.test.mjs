import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { AssumptionsPage } from "../js/pages/AssumptionsPage.mjs";

const PUBLIC = ["index", "compare", "assumptions", "results", "runs", "report", "survey", "learn", "status", "problem"];
const ADMIN_WINDOWS = ["Dashboard", "Data updates", "Held revisions", "Models", "Tests and logs", "Alerts", "Settings", "Accounts", "Backup and restore"];

function links(html, selector) {
  const block = html.match(selector)?.[1] ?? "";
  return [...block.matchAll(/<a [^>]*>([^<]+)<\/a>/g)].map((m) => m[1]);
}

test("every public page has the Figure 21 site header", () => {
  for (const name of PUBLIC) {
    const html = readFileSync(new URL(`../${name}.html`, import.meta.url), "utf8");
    assert.deepEqual(links(html, /<nav id="siteNav"[^>]*>([\s\S]*?)<\/nav>/), ["Help", "Status", "Report a problem"], name);
    assert.deepEqual(links(html, /<nav class="footer-links"[^>]*>([\s\S]*?)<\/nav>/), ["Admin sign in"], name);
  }
});

test("every signed-in admin page lists the Figure 22 windows", () => {
  const dir = new URL("../admin/", import.meta.url);
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".html"))) {
    const html = readFileSync(new URL(file, dir), "utf8");
    const nav = html.match(/<nav id="sidebarNav"[^>]*>([\s\S]*?)<\/nav>/);
    if (!nav) continue;
    assert.deepEqual([...nav[1].matchAll(/<span class="label">([^<]+)<\/span>/g)].map((m) => m[1]), ADMIN_WINDOWS, file);
  }
  const setup = readFileSync(new URL("setup.html", dir), "utf8");
  assert.match(setup, />Save new password and authenticator</);
});

test("a shorter stay explains the adjusted period", () => {
  assert.match(AssumptionsPage.stayNote(0, 10), /Sell earlier/);
  assert.equal(AssumptionsPage.stayNote(4, 10), "The home is sold after 4 years, and the money is invested for the remaining 6 years of the 10-year period.");
});
