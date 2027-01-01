import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { AssumptionsPage } from "../js/pages/AssumptionsPage.mjs";

const PUBLIC = ["index", "compare", "results", "runs", "report", "survey", "learn", "status", "problem"];

function links(html, selector) {
  const block = html.match(selector)?.[1] ?? "";
  return [...block.matchAll(/<a [^>]*>([\s\S]*?)<\/a>/g)].map((m) => m[1].replace(/<[^>]+>/g, ""));
}

test("every public page has the site header, without a link to the page it is on (its name is the title in the middle)", () => {
  const own = { index: "Home", compare: "Compare", results: "Results", learn: "Help", status: "Status", runs: "Results", report: "Results", survey: "Results" };
  for (const name of PUBLIC) {
    const html = readFileSync(new URL(`../${name}.html`, import.meta.url), "utf8");
    const header = ["Home", "Compare", "Results", "Help", "Status", "Report a problem"].filter((label) => label !== (name === "problem" ? "Report a problem" : own[name]));
    assert.deepEqual(links(html, /<nav id="siteNav"[^>]*>([\s\S]*?)<\/nav>/), header, name);
    assert.deepEqual(links(html, /<nav class="footer-links"[^>]*>([\s\S]*?)<\/nav>/), ["About", "Credits and licenses", "Report a problem", "Admin sign in&nbsp;(opens a new tab)"], name);
    assert.match(html, name === "index" ? /<a href="#about" data-about>About<\/a>/ : /<a href="index\.html#about" data-about>About<\/a>/, name);
    if (name === "index") assert.match(html, /<section class="card about-section" id="about" data-item="about" tabindex="-1" aria-labelledby="aboutHeading">\s*<h2 id="aboutHeading">About Market Mirror<\/h2>/);
    if (!["results", "runs", "report", "survey"].includes(name)) assert.match(html, /<a href="results.html" data-needs-results hidden/, name);
  }
});

test("Admin sign in opens admin.html on this site, which shows the admin pages from the server", () => {
  for (const name of PUBLIC) {
    const html = readFileSync(new URL(`../${name}.html`, import.meta.url), "utf8");
    assert.match(html, /<a href="admin\.html" data-keep-theme target="_blank" rel="noopener" title="Opens in a new tab">Admin sign in<span class="phone-hide">&nbsp;\(opens a new tab\)<\/span><\/a>/, name);
    assert.doesNotMatch(html, /142\.44\.240\.172\/admin/, name);
  }
  assert.throws(() => readdirSync(new URL("../admin/", import.meta.url)), "no copies of the admin pages are published here");
  const shell = readFileSync(new URL("../admin.html", import.meta.url), "utf8");
  assert.match(shell, /<html lang="en" data-admin-shell>/);
  assert.match(shell, /<script type="module" src="js\/admin\/AdminShell\.mjs"><\/script>/);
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

test("Status has lights, charts that explain themselves and help for each", async () => {
  const html = readFileSync(new URL("../status.html", import.meta.url), "utf8");
  for (const key of ["site", "server", "database", "data", "model"]) assert.match(html, new RegExp(`data-light="${key}"`));
  for (const term of ["status-lights", "chart-history", "chart-rates", "chart-returns", "chart-freshness", "chart-accuracy"]) assert.match(html, new RegExp(`data-term="${term}"`));
  const { StatusPage } = await import("../js/pages/StatusPage.mjs");
  assert.deepEqual(StatusPage.freshness(2), { state: "ok", text: "2 months behind" });
  assert.equal(StatusPage.freshness(5).state, "warn");
  assert.equal(StatusPage.freshness(null).state, "bad");
  const chart = { key: "home", method: "lstm", history: Array.from({ length: 24 }, (_, i) => [`2025-${String((i % 12) + 1).padStart(2, "0")}`, 100000 * (1 + i / 100)]),
    forecast: Array.from({ length: 24 }, (_, i) => [`2027-${String((i % 12) + 1).padStart(2, "0")}`, 125000 + i * 500, 120000, 130000 + i * 600]) };
  assert.match(StatusPage.takeaway("money", chart), /from a year earlier\. The LSTM forecast expects about .*% a year over the next 2 years, likely between/);
  assert.match(StatusPage.svg("money", chart), /class="line forecast"/);
  assert.match(StatusPage.takeaway("return", { history: [["2025-01", .01], ["2025-02", -.02]], forecast: [] }), /returned/);
});

test("a shorter stay explains the adjusted period", () => {
  assert.match(AssumptionsPage.stayNote(0, 10), /Sell earlier/);
  assert.equal(AssumptionsPage.stayNote(4, 10), "The home is sold after 4 years, and the money is invested for the remaining 6 years of the 10-year period.");
});

test("maintenance notices are remembered until they end, and a changed notice counts as new", async () => {
  const { PublicPage } = await import("../js/core/PublicPage.mjs");
  const data = new Map();
  const store = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)) };
  const notice = { id: 4, starts_at: "2030-01-05T08:00Z", ends_at: "2030-01-05T10:00Z", message: "Server update", active: false };
  store.setItem(PublicPage.MAINTENANCE_KEY, JSON.stringify([notice, { ...notice, id: 3, ends_at: "2020-01-01T00:00Z" }]));
  const cached = PublicPage.cachedMaintenance(store, Date.parse("2029-12-31T00:00Z"));
  assert.equal(cached.length, 1);
  assert.notEqual(PublicPage.noticeKey(notice), PublicPage.noticeKey({ ...notice, message: "Server update, longer" }));
});

test("Status says when each source was downloaded and labels the effective and base limits", async () => {
  const { StatusPage } = await import("../js/pages/StatusPage.mjs");
  assert.match(StatusPage.downloadDate("2026-12-20 01:05:00"), /Dec 20, 2026|Dec 19, 2026/);
  assert.equal(StatusPage.limitText({ limit: 5, base_limit: 5, months_ahead: 12 }, "%"), "Effective limit 5% at 12 months · standard limit 5%");
  assert.equal(StatusPage.limitText({ limit: 4 }, " pts"), "Effective limit 4 pts");
});

test("signed in as admin, the footer swaps Admin sign in for Admin site and Sign out", async () => {
  const { PublicPage } = await import("../js/core/PublicPage.mjs");
  const data = new Map();
  const store = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k) };
  const made = [];
  const links = { insertBefore: (el) => made.push(el) };
  const signIn = { hidden: false, parentElement: links };
  const doc = { getElementById: () => null, querySelectorAll: () => [signIn], querySelector: () => links,
    createElement: () => ({ set innerHTML(v) { this.html = v; }, get innerHTML() { return this.html; } }) };
  const win = (href) => ({ location: { href }, history: { replaceState: () => {} } });
  assert.equal(PublicPage.adminCorner(doc, win("https://x.test/index.html"), store), null);
  assert.equal(signIn.hidden, false);
  const corner = PublicPage.adminCorner(doc, win("https://x.test/index.html?admin=1"), store);
  assert.equal(signIn.hidden, true, "Admin sign in is replaced while signed in");
  assert.equal(made.length, 1, "the links go in the footer");
  assert.match(corner.innerHTML, />Admin site</);
  assert.match(corner.innerHTML, /href="admin\.html"[^>]*>Admin site</);
  assert.match(corner.innerHTML, /href="admin\.html\?p=%2Fadmin%2Fsignout"[^>]*>Sign out</);
  assert.ok(PublicPage.adminCorner(doc, win("https://x.test/compare.html"), store));
  assert.equal(PublicPage.adminCorner(doc, win("https://x.test/index.html?admin=0"), store), null);
  assert.equal(signIn.hidden, false);
  // A sign-in left behind, or older than the 2-hour idle limit, no longer shows Sign out.
  data.set(PublicPage.ADMIN_KEY, "1");
  assert.equal(PublicPage.adminCorner(doc, win("https://x.test/index.html"), store), null, "an old flag from before is not trusted");
  PublicPage.adminCorner(doc, win("https://x.test/index.html?admin=1"), store, 1000);
  assert.ok(PublicPage.adminCorner(doc, win("https://x.test/compare.html"), store, 1000 + 60 * 60 * 1000));
  assert.equal(PublicPage.adminCorner(doc, win("https://x.test/compare.html"), store, 1000 + 2 * 60 * 60 * 1000), null);
  assert.equal(data.has(PublicPage.ADMIN_KEY), false, "the expired flag is removed");
});


test("Status charts read without hovering: units, numbered side scale, years along the bottom, a key, a values table and arrow keys", async () => {
  const { StatusPage } = await import("../js/pages/StatusPage.mjs");
  const months = Array.from({ length: 48 }, (_, i) => `${2020 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, "0")}`);
  const chart = { key: "home", history: months.map((m, i) => [m, 500000 + i * 3000, i < 3 ? "estimated" : null]), forecast: [["2024-01", 650000, 600000, 700000], ["2024-02", 655000, 601000, 709000]] };
  const svg = StatusPage.svg("money", chart);
  assert.match(svg, /class="unit">US dollars</);
  assert.match(svg, /class="tick y">\$\d+K</);
  assert.match(svg, /class="tick x">2020</);
  assert.match(svg, /tabindex="0"/);
  const key = StatusPage.legend("money", chart);
  for (const text of ["Published data", "Estimated months", "Forecast", "Likely forecast range"]) assert.ok(key.includes(text), text);
  const table = StatusPage.table("money", chart, "Home values");
  assert.match(table, /<summary>Values by year<\/summary>/);
  assert.match(table, /<th scope="row">2024<\/th>.*Forecast.*\$601,000 to \$709,000/s);
  assert.deepEqual(StatusPage.ticks(0, 100), [0, 25, 50, 75, 100]);
  const rent = StatusPage.ticks(2500, 4000);
  const labels = rent.map((v) => StatusPage.axisValue("money", v, rent[1] - rent[0]));
  assert.equal(new Set(labels).size, labels.length, labels.join(" "));
  const page = readFileSync(new URL("../status.html", import.meta.url), "utf8");
  assert.ok(!/class="spark"[^>]*role="img"/.test(page), "the charts are not hidden inside a picture role");
});

test("the four Status model cards share one size on wide screens and stack naturally on phones", () => {
  const css = readFileSync(new URL("../css/pages/status.css", import.meta.url), "utf8");
  assert.match(css, /\.model-grid \{[^}]*grid-auto-rows: 1fr/);
  assert.match(css, /\.model-grid \.board-panel \{[^}]*height: 100%/);
  assert.match(css, /@media \(max-width: 520px\) \{ \.model-grid \{[^}]*grid-auto-rows: auto/);
});

test("choosing Graphs or Monthly breakdown on Results brings the graph card into view", () => {
  const source = readFileSync(new URL("../js/pages/ResultsPage.mjs", import.meta.url), "utf8");
  assert.match(source, /#openView\(name\)[\s\S]*prefers-reduced-motion[\s\S]*scrollIntoView/);
  assert.match(source, /view-\$\{key\}`\)\?\.addEventListener\("click", \(\) => this\.#openView\(key\)\)/);
});

test("Site layout sections: hidden parts are marked, required parts stay, the saved order is used and a custom picture replaces the original", async () => {
  const { PublicPage } = await import("../js/core/PublicPage.mjs");
  class El {
    constructor(attrs = {}, tag = "div") { this.attrs = { ...attrs }; this.children = []; this.parentElement = null; this.tag = tag; this.src = attrs.src || ""; }
    get dataset() { return { item: this.attrs["data-item"], items: this.attrs["data-items"] }; }
    hasAttribute(n) { return n in this.attrs; }
    toggleAttribute(n, on) { if (on) this.attrs[n] = ""; else delete this.attrs[n]; }
    matches(sel) { return sel === "img" && this.tag === "img"; }
    append(...kids) { for (const k of kids) { k.parentElement = this; this.children.push(k); } return this; }
    insertBefore(node, ref) { if (node.parentElement) node.parentElement.children.splice(node.parentElement.children.indexOf(node), 1); node.parentElement = this; this.children.splice(this.children.indexOf(ref), 0, node); }
    remove() { this.parentElement.children.splice(this.parentElement.children.indexOf(this), 1); this.parentElement = null; }
    all() { return this.children.flatMap((c) => [c, ...c.all()]); }
    querySelectorAll(sel) { return this.all().filter((e) => sel === "[data-item]" ? "data-item" in e.attrs : false); }
    querySelector(sel) { return sel === "img" ? this.all().find((e) => e.tag === "img") : sel === "[data-items]" ? this.all().find((e) => "data-items" in e.attrs) : null; }
  }
  const root = new El();
  const box = new El({ "data-items": "results" });
  const plain = new El({ "data-item": "plain" }), graphs = new El({ "data-item": "graphs", "data-required": "" }), picture = new El({ "data-item": "picture" });
  const img = new El({ src: "assets/original.webp" }, "img");
  picture.append(img);
  box.append(plain, graphs, picture);
  root.append(box);
  const doc = { querySelector: (s) => root.querySelector(s), createElement: () => new El() };
  const items = { results: [{ item: "picture", shown: true, image: "/api/public/view?image=7" }, { item: "graphs", shown: false, image: null }, { item: "plain", shown: false, image: null }] };
  assert.equal(PublicPage.applyItems(doc, items, (p) => `https://api.example${p}`), true);
  assert.ok(plain.hasAttribute("data-item-hidden") && !graphs.hasAttribute("data-item-hidden"));
  assert.deepEqual(box.children.map((c) => c.attrs["data-item"]), ["picture", "graphs", "plain"]);
  assert.equal(img.src, "https://api.example/api/public/view?image=7");
  const keep = new El({ src: "assets/original.webp" }, "img");
  const other = new El({ "data-item": "image" }); other.append(keep);
  const home = new El({ "data-items": "home" }); home.append(other);
  const r2 = new El(); r2.append(home);
  PublicPage.applyItems({ querySelector: (s) => r2.querySelector(s), createElement: () => new El() }, { home: [{ item: "image", shown: true, image: "javascript:alert(1)" }] });
  assert.equal(keep.src, "assets/original.webp");
  assert.equal(PublicPage.applyItems(doc, null), false);
});

test("chart colors chosen in Admin apply in day mode only, and only to the two path colors", async () => {
  const { PublicPage } = await import("../js/core/PublicPage.mjs");
  const head = { children: [], appendChild(el) { this.children.push(el); } };
  const doc = { documentElement: {}, head, getElementById: (id) => head.children.find((c) => c.id === id) ?? null, createElement: () => ({ id: "", textContent: "" }) };
  assert.equal(PublicPage.applyChartColors(doc, { "--chart-buy": "#1144aa", "--chart-rent": "javascript:x", "--text": "#000000" }), 1);
  assert.match(head.children[0].textContent, /:root:not\(\[data-theme="dark"\]\):not\(\[data-theme="comfort"\]\) \{ --chart-buy: #1144aa; \}/);
  assert.equal(PublicPage.applyChartColors(doc, {}), 0);
});

test("a chosen picture brings its alt text and its slot shows once it loads", async () => {
  const { PublicPage } = await import("../js/core/PublicPage.mjs");
  let onload = null;
  const figure = { hidden: true };
  const img = { alt: "", src: "", matches: () => true, closest: () => figure, addEventListener: (_, f) => { onload = f; } };
  const part = { dataset: { item: "image" }, hasAttribute: () => false, toggleAttribute() {}, matches: () => false, querySelector: () => img, parentElement: null };
  const doc = { querySelector: () => ({ dataset: { items: "compare" }, querySelectorAll: () => [part] }) };
  PublicPage.applyItems(doc, { compare: [{ item: "image", shown: true, image: "/api/public/view?image=4", alt: "A house at sunset" }] });
  assert.equal(img.alt, "A house at sunset");
  assert.equal(img.src, "/api/public/view?image=4");
  onload();
  assert.equal(figure.hidden, false);
});

test("Compare has a picture slot that stays hidden until an administrator picks a picture", () => {
  const html = readFileSync(new URL("../compare.html", import.meta.url), "utf8");
  assert.match(html, /data-items="compare"/);
  assert.match(html, /<figure class="page-picture compare-picture" data-item="image" hidden><img src="data:," alt=""><\/figure>/);
});

test("Compare explains where the tested forecast ends and offers the tested period", async () => {
  const { AssumptionsPage } = await import("../js/pages/AssumptionsPage.mjs");
  const text = AssumptionsPage.forecastLimitMessage({ supported_through: "2036-09", beyond_supported_months: 168, supported_years: 10 });
  assert.match(text, /tested forecast ends in September 2036/);
  assert.match(text, /last 168 months of this comparison use the model's predictive estimate/);
  assert.match(text, /next to the standard baseline/);
  assert.match(text, /up to 10 years/);
  assert.match(AssumptionsPage.forecastLimitMessage({ supported_through: "2036-09", beyond_supported_months: 3, supported_years: 0 }), /Choose a later starting year/);
  const merged = AssumptionsPage.allLevels(["lower", "middle"], [{ beyond_supported_months: 5, supported_years: 9, scenario: {} }, { beyond_supported_months: 2, supported_years: 10, scenario: {} }]);
  assert.equal(merged.beyond_supported_months, 5);
  assert.equal(merged.supported_years, 9);
  const html = readFileSync(new URL("../compare.html", import.meta.url), "utf8");
  assert.match(html, /<dialog id="forecastLimit"[\s\S]*value="supported"[\s\S]*value="continue"/);
});

test("a logo chosen in Admin replaces the built-in one beside the site name, and only a picture address from the server is used", async () => {
  const { PublicPage } = await import("../js/core/PublicPage.mjs");
  const img = { src: "assets/logo.svg", classes: new Set(), attrs: { width: "54" }, classList: { add(c) { img.classes.add(c); } }, removeAttribute(n) { delete img.attrs[n]; } };
  const doc = { querySelectorAll: (s) => (s === ".brand img" ? [img] : []) };
  assert.equal(PublicPage.applyLogo(doc, { logo: [{ item: "image", image: "javascript:alert(1)" }] }), false);
  assert.equal(img.src, "assets/logo.svg");
  assert.equal(PublicPage.applyLogo(doc, { logo: [{ item: "image", image: null }] }), false);
  assert.equal(PublicPage.applyLogo(doc, { logo: [{ item: "image", image: "/api/public/view?image=3" }] }, (p) => `https://api.example${p}`), true);
  assert.equal(img.src, "https://api.example/api/public/view?image=3");
  assert.ok(img.classes.has("custom-logo") && !("width" in img.attrs));
  assert.deepEqual(PublicPage.DEFAULT_LAYOUT.header, ["brand", "title", "theme"]);
  assert.ok(PublicPage.DEFAULT_LAYOUT.sidebar.includes("compare"));
  const css = readFileSync(new URL("../css/layout/header.css", import.meta.url), "utf8");
  assert.match(css, /\.brand img\.custom-logo \{ width: auto; max-width: 180px; height: 35px; object-fit: contain; \}/);
});

test("the comparison page says where the years begin and why, and nothing is guessed before the data", async () => {
  const { AssumptionsPage } = await import("../js/pages/AssumptionsPage.mjs");
  const note = AssumptionsPage.rangeNote({ data_start: "1975-07", data_end: "2036-10", verified_start: "2015-01", verified_end: "2026-10" });
  assert.match(note, /Comparisons can run from July 1975 to October 2036/);
  assert.match(note, /no earlier month is guessed/);
  assert.match(note, /Rent before 2015 comes from government rent indexes and is labeled estimated/);
  assert.match(note, /up to 10 years\. Published data for every series runs from January 2015 to October 2026\./);
  assert.doesNotMatch(AssumptionsPage.rangeNote({ data_start: "1975-07", data_end: "2036-10" }), /Published data for every series/);
});

test("Status draws the standard baseline beside forecast months past the tested period, and the key says which months were tested", async () => {
  const { StatusPage } = await import("../js/pages/StatusPage.mjs");
  const chart = { key: "home", history: [["2026-08", 900000], ["2026-09", 905000], ["2026-10", 910000]],
    forecast: [["2026-11", 912000, 900000, 924000, 910000, true], ["2026-12", 914000, 898000, 930000, 910000, true], ["2027-01", 916000, 896000, 936000, 910000, false], ["2027-02", 918000, 894000, 942000, 910000, false]] };
  const svg = StatusPage.svg("money", chart);
  assert.match(svg, /class="line baseline"/);
  assert.match(svg, /class="tested-edge"/);
  assert.match(svg, /estimate →/);
  const key = StatusPage.legend("money", chart);
  assert.match(key, /Forecast, tested on months the model never saw/);
  assert.match(key, /a predictive estimate/);
  assert.match(key, /Standard baseline, for comparison/);
  const untested = StatusPage.svg("money", { ...chart, forecast: chart.forecast.map((p) => [...p.slice(0, 5), false]) });
  assert.match(untested, /untested estimate →/);
  const old = { key: "home", history: chart.history, forecast: chart.forecast.map((p) => p.slice(0, 4)) };
  assert.doesNotMatch(StatusPage.svg("money", old), /line baseline/, "older publications without a baseline draw no baseline line");
});

test("the public model card lists, for each forecast, the periods passed, how far ahead it was tested and how often the range held", async () => {
  const { ModelCard } = await import("../js/components/ModelCard.mjs");
  const html = ModelCard.checks([
    { name: "Home values (middle)", method: "lstm", periods_passed: 5, periods_tested: 5, tested_months: 24, range_inside: 0.875, range_checked: 168 },
    { name: "Rent", method: "statistical", periods_passed: 2, periods_tested: 2, tested_months: 0, range_inside: null },
    { name: "Stock returns", method: "none" }]);
  assert.match(html, /Home values \(middle\)<\/strong>: passed 5 of 5 other test periods; tested 24 months ahead; later months are a predictive estimate; 88% of 168 held-out months inside the likely range \(about 90% expected\)/);
  assert.match(html, /Rent<\/strong>: passed 2 of 2 other test periods; no horizon passed; every forecast month is a predictive estimate; range not checked/);
  assert.doesNotMatch(html, /Stock returns/);
  assert.equal(ModelCard.checks([{ method: "none" }]), "");
  assert.match(ModelCard.checks([{ name: "X", method: "lstm" }]), /other test periods not recorded/);
});

test("the footer is the same 46-pixel bar on every page, with the new-tab note for screen readers only", () => {
  const css = readFileSync(new URL("../css/layout/footer.css", import.meta.url), "utf8");
  assert.match(css, /\.site-footer \{ flex-wrap: nowrap; height: 46px;/);
  assert.match(css, /\.footer-links a \.phone-hide \{ position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect\(0 0 0 0\);/);
});
