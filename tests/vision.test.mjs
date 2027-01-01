// /tests/vision.test.mjs — the color-blind chart switch: every page has it, charts gain shapes and patterns, and the colors stay apart.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { LineChart } from "../js/components/LineChart.mjs";

const pages = readdirSync(new URL("..", import.meta.url)).filter((f) => f.endsWith(".html"));

test("every page with the day and night switch also has the color-blind switch beside it", () => {
  for (const page of pages) {
    const html = readFileSync(new URL(`../${page}`, import.meta.url), "utf8");
    if (!html.includes("data-theme-toggle")) continue;
    assert.ok(html.includes("data-vision-toggle"), page);
    assert.ok(html.indexOf("data-vision-toggle") > html.indexOf("data-theme-toggle"), `${page}: after the theme switch`);
    assert.match(html, /aria-pressed="false" aria-label="Turn on color-blind charts"/);
  }
});

test("the switch is remembered, pressed state is announced, and charts redraw", () => {
  const js = readFileSync(new URL("../js/core/theme.js", import.meta.url), "utf8");
  assert.match(js, /"mm-vision"/);
  assert.match(js, /aria-pressed/);
  assert.match(js, /root\.dataset\.vision = "safe"/);
  assert.match(js, /new CustomEvent\("themechange"/);
});

test("color-blind colors are set for day, night and eye comfort", () => {
  const css = readFileSync(new URL("../css/base/variables.css", import.meta.url), "utf8");
  for (const mode of [':root[data-vision="safe"] {', ':root[data-vision="safe"][data-theme="dark"] {', ':root[data-vision="safe"][data-theme="comfort"] {']) assert.ok(css.includes(mode), mode);
});

test("with the switch on, lines carry shape markers and bars and slices carry hatching", () => {
  const months = Array.from({ length: 24 }, (_, i) => `2020-${String((i % 12) + 1).padStart(2, "0")}`);
  const series = [{ name: "Buying", color: "#0072b2", values: months.map((_, i) => 100 + i) }, { name: "Renting", color: "#e69f00", values: months.map((_, i) => 90 + i * 2) }];
  globalThis.document = { documentElement: { dataset: {} } };
  const plain = LineChart.render({ months, series, title: "t" });
  assert.doesNotMatch(plain, /data-role="marker"/);
  globalThis.document.documentElement.dataset.vision = "safe";
  const safe = LineChart.render({ months, series, title: "t" });
  assert.match(safe, /<circle data-role="marker"/);
  assert.match(safe, /<rect data-role="marker"/, "the second line has squares, not circles");
  const bars = LineChart.render({ months, series, title: "t", style: "bars" });
  assert.match(bars, /fill="url\(#cvd-1\)"/);
  const pie = LineChart.pie({ title: "Costs", center: "Total", total: 3, slices: [{ name: "A", value: 1, color: "#000" }, { name: "B", value: 2, color: "#111" }] });
  assert.match(pie, /stroke="url\(#cvd-1\)"/);
  assert.match(pie, /class="swatch cvd-1"/);
  delete globalThis.document;
});
