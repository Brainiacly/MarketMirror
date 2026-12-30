import { PublicPage } from "../core/PublicPage.mjs";
import { Format } from "../core/Format.mjs";
import { Html } from "../core/Html.mjs";
import { Overview } from "../components/Overview.mjs";
import { ModelCard } from "../components/ModelCard.mjs";

// Status: lights for each part of the system, charts that say what they show, data freshness and model accuracy.
const NAMES = Object.freeze({ home: "Home values (middle price level)", home_lower: "Home values (lower)", home_upper: "Home values (upper)", rent: "Rent", stock: "Stock market returns" });
const CHARTS = Object.freeze([
  { id: "chartHome", key: "home", kind: "money" },
  { id: "chartRent", key: "rent", kind: "money" },
  { id: "chartRate", key: "rate30", kind: "rate" },
  { id: "chartStock", key: "stock", kind: "return" }
]);

export class StatusPage extends PublicPage {
  // green ok, amber warn, red bad
  static freshness(behind) {
    if (behind === null || behind === undefined) return { state: "bad", text: "Nothing downloaded for this source" };
    if (behind <= 3) return { state: "ok", text: behind <= 1 ? "Current" : `${behind} months behind` };
    if (behind <= 6) return { state: "warn", text: `${behind} months behind` };
    return { state: "bad", text: `${behind} months behind` };
  }

  /* Months behind for each source, worked out here when the server did not send it (older servers), from the latest month or, failing that, the last month of the matching chart. */
  static withBehind(sources, charts = [], now = new Date()) {
    const since = (month) => {
      const [y, m] = String(month || "").split("-").map(Number);
      return y && m ? (now.getUTCFullYear() - y) * 12 + now.getUTCMonth() + 1 - m : null;
    };
    return sources.map((s) => {
      if (Number.isFinite(s.behind)) return s;
      const history = charts.find((c) => c.key === s.key)?.history || [];
      const latest = s.latest || history.at(-1)?.[0] || null;
      return { ...s, latest, behind: since(latest) };
    });
  }

  static duration(seconds) {
    if (!Number.isFinite(seconds)) return "";
    const d = Math.floor(seconds / 86400), h = Math.floor((seconds % 86400) / 3600), m = Math.floor((seconds % 3600) / 60);
    return d ? `${d} day${d === 1 ? "" : "s"} ${h} h` : h ? `${h} h ${m} min` : `${m} min`;
  }

  static value(kind, v) {
    if (!Number.isFinite(v)) return "—";
    if (kind === "money") return Format.money(v);
    if (kind === "rate") return `${v.toFixed(2)}%`;
    return `${(v * 100).toFixed(2)}%`;
  }

  // One sentence that says what the chart shows, so it is not just a picture.
  static takeaway(kind, chart) {
    const h = chart.history, f = chart.forecast;
    if (!h.length) return "No data has been published for this series yet.";
    const last = h.at(-1), name = Format.monthName(last[0]);
    if (kind === "return") {
      const year = h.slice(-12).reduce((p, [, r]) => p * (1 + r), 1) - 1;
      const avg = h.reduce((s, [, r]) => s + r, 0) / h.length;
      return `Over the 12 months to ${name} the market returned ${(year * 100).toFixed(1)}%. The average month in this window was ${(avg * 100).toFixed(2)}%; single months swing widely.`;
    }
    if (kind === "rate") {
      const before = h.at(-13)?.[1];
      const change = Number.isFinite(before) ? last[1] - before : null;
      return `The 30-year rate was ${last[1].toFixed(2)}% in ${name}${change === null ? "" : `, ${change >= 0 ? "up" : "down"} ${Math.abs(change).toFixed(2)} points from a year earlier`}. A new comparison uses the rate for its starting month.`;
    }
    const before = h.at(-13)?.[1];
    const yoy = Number.isFinite(before) && before > 0 ? last[1] / before - 1 : null;
    let text = `${StatusPage.value(kind, last[1])} in ${name}${yoy === null ? "" : `, ${yoy >= 0 ? "up" : "down"} ${Math.abs(yoy * 100).toFixed(1)}% from a year earlier`}.`;
    if (f.length >= 12) {
      const end = f.at(-1), years = f.length / 12;
      const rate = Math.pow(end[1] / last[1], 1 / years) - 1;
      text += ` The ${chart.method === "lstm" ? "LSTM" : "baseline"} forecast expects about ${(rate * 100).toFixed(1)}% a year over the next ${Math.round(years)} years`
        + (Number.isFinite(end[2]) && Number.isFinite(end[3]) ? `, likely between ${StatusPage.value(kind, end[2])} and ${StatusPage.value(kind, end[3])} by ${Format.monthName(end[0])}.` : ".");
    } else {
      text += " No approved forecast for this series yet.";
    }
    return text;
  }

  /* Each chart reads without pointing at it: a title, dates along the bottom, numbered values and units along the side, and a key below. */
  static UNITS = Object.freeze({ money: "US dollars", rate: "Percent a year", return: "Percent per month" });
  static GEOMETRY = Object.freeze({ width: 560, height: 230, left: 64, right: 12, top: 22, bottom: 30 });

  static points(chart) {
    return [...(chart.history || []).map(([m, v, e]) => ({ m, v, e: e === "estimated" })), ...(chart.forecast || []).map(([m, v, lo, hi, b, t]) => ({ m, v, lo, hi, b, t: Boolean(t), f: true }))];
  }

  /** About four round values spanning lo to hi, for the side scale. */
  static ticks(lo, hi, count = 4) {
    const span = hi - lo || Math.abs(hi) || 1;
    const raw = span / count, power = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((m) => m >= raw) || 10 * power;
    const out = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(Number(v.toPrecision(12)));
    return out;
  }

  /** A side-scale label with just enough decimals that neighbouring ticks never read the same (step is the gap between ticks). */
  static axisValue(kind, v, step = 0) {
    const places = (unit) => (step && step < unit ? Math.min(2, Math.ceil(-Math.log10(step / unit) - 1e-9)) : 0);
    if (kind === "money") {
      if (Math.abs(v) >= 1e6) return `$${(v / 1e6).toFixed(places(1e6))}M`;
      if (Math.abs(v) >= 1e3) return `$${(v / 1e3).toFixed(places(1e3))}K`;
      return `$${Math.round(v)}`;
    }
    if (kind === "rate") return `${v.toFixed(Math.max(1, places(1)))}%`;
    return `${(v * 100).toFixed(Math.max(1, places(0.01)))}%`;
  }

  /** January of every year, or of every second or fifth year, so no more than six dates sit along the bottom. */
  static yearTicks(points) {
    const jans = points.map((p, i) => ({ i, y: Number(String(p.m).slice(0, 4)), jan: String(p.m).endsWith("-01") })).filter((p) => p.jan);
    if (!jans.length) return [];
    const every = [1, 2, 5, 10, 20].find((k) => Math.ceil(jans.length / k) <= 6) || 25;
    return jans.filter((p) => p.y % every === 0 || every === 1);
  }

  static svg(kind, chart) {
    const points = StatusPage.points(chart);
    if (!points.length) return '<p class="note">The server answered, but it has no published values for this series.</p>';
    const { width, height, left, right, top, bottom } = StatusPage.GEOMETRY;
    const all = points.flatMap((p) => [p.v, p.lo, p.hi]).filter(Number.isFinite);
    let lo = Math.min(...all), hi = Math.max(...all);
    if (kind === "return") { lo = Math.min(lo, -0.01); hi = Math.max(hi, 0.01); }
    const ticks = StatusPage.ticks(lo, hi);
    lo = Math.min(lo, ticks[0]); hi = Math.max(hi, ticks.at(-1));
    const W = width - left - right, H = height - top - bottom;
    const X = (i) => left + (i / Math.max(1, points.length - 1)) * W;
    const Y = (v) => top + H - ((v - lo) / (hi - lo || 1)) * H;
    const path = (rows, key) => rows.map((p, i) => `${i ? "L" : "M"}${X(p.i).toFixed(1)},${Y(p[key]).toFixed(1)}`).join("");
    const indexed = points.map((p, i) => ({ ...p, i }));
    const past = indexed.filter((p) => !p.f), future = indexed.filter((p) => p.f);
    const band = future.filter((p) => Number.isFinite(p.lo) && Number.isFinite(p.hi));
    const area = band.length ? `M${band.map((p) => `${X(p.i).toFixed(1)},${Y(p.hi).toFixed(1)}`).join("L")}L${band.slice().reverse().map((p) => `${X(p.i).toFixed(1)},${Y(p.lo).toFixed(1)}`).join("L")}Z` : "";
    const join = future.length ? [past.at(-1), ...future] : [];
    // Past the tested months the forecast is a predictive estimate: the standard baseline is drawn beside it, from where testing ends.
    const estimate = future.filter((p) => !p.t && Number.isFinite(p.b));
    const baseline = estimate.length ? `<path d="${path(estimate, "b")}" class="line baseline"/>` : "";
    const tested = future.filter((p) => p.t);
    const edge = estimate.length && future.length ? `<line x1="${X(estimate[0].i).toFixed(1)}" x2="${X(estimate[0].i).toFixed(1)}" y1="${top}" y2="${top + H}" class="tested-edge"/><text x="${(X(estimate[0].i) + 4).toFixed(1)}" y="${top + 22}" class="tag">${tested.length ? "estimate →" : "untested estimate →"}</text>` : "";
    const barW = Math.max(1, W / points.length - 1);
    const bars = kind === "return" ? past.map((p) => `<rect x="${(X(p.i) - barW / 2).toFixed(1)}" y="${Math.min(Y(p.v), Y(0)).toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.abs(Y(p.v) - Y(0)).toFixed(1)}" class="${p.v >= 0 ? "up" : "down"}"/>`).join("") : "";
    const grid = ticks.map((v) => `<line x1="${left}" x2="${left + W}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" class="grid"/><text x="${left - 6}" y="${(Y(v) + 4).toFixed(1)}" class="tick y">${Html.escape(StatusPage.axisValue(kind, v, ticks[1] - ticks[0]))}</text>`).join("");
    const years = StatusPage.yearTicks(points).map((t) => `<line x1="${X(t.i).toFixed(1)}" x2="${X(t.i).toFixed(1)}" y1="${top + H}" y2="${top + H + 4}" class="axis"/><text x="${X(t.i).toFixed(1)}" y="${height - 10}" class="tick x">${t.y}</text>`).join("");
    const zero = kind === "return" ? `<line x1="${left}" x2="${left + W}" y1="${Y(0)}" y2="${Y(0)}" class="zero"/>` : "";
    const today = future.length ? `<line x1="${X(past.at(-1).i)}" x2="${X(past.at(-1).i)}" y1="${top}" y2="${top + H}" class="today"/><text x="${X(past.at(-1).i) + 4}" y="${top + 10}" class="tag">forecast →</text>` : "";
    const est = past.filter((p) => p.e);
    const shade = est.length ? (() => {
      const a = X(est[0].i), b = X(est.at(-1).i + 1 < points.length ? est.at(-1).i + 1 : est.at(-1).i);
      return `<rect x="${a.toFixed(1)}" y="${top}" width="${Math.max(2, b - a).toFixed(1)}" height="${H}" class="estimated-range"/><text x="${(a + 4).toFixed(1)}" y="${top + 10}" class="tag">estimated</text>`;
    })() : "";
    return `<svg viewBox="0 0 ${width} ${height}" width="100%" preserveAspectRatio="xMidYMid meet" data-count="${points.length}" tabindex="0" focusable="true">`
      + `<text x="${left}" y="12" class="unit">${Html.escape(StatusPage.UNITS[kind] || "")}</text>`
      + grid + `<line x1="${left}" x2="${left}" y1="${top}" y2="${top + H}" class="axis"/><line x1="${left}" x2="${left + W}" y1="${top + H}" y2="${top + H}" class="axis"/>`
      + `<defs><linearGradient id="g-${chart.key}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".28"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>`
      + zero + bars + shade + (area ? `<path d="${area}" class="band"/>` : "")
      + (kind === "return" ? "" : `<path d="${path(past, "v")}L${X(past.at(-1).i)},${top + H}L${X(0)},${top + H}Z" fill="url(#g-${chart.key})"/><path d="${path(past, "v")}" class="line"/>`)
      + (join.length ? `<path d="${path(join, "v")}" class="line forecast"/>` : "") + baseline + edge + today + years
      + `<line class="cursor" x1="0" x2="0" y1="${top}" y2="${top + H}" hidden/><circle class="dot" r="4" cx="0" cy="0" hidden/></svg>`;
  }

  /** The key under each chart: only the marks that chart uses. */
  static legend(kind, chart) {
    const points = StatusPage.points(chart);
    const items = [];
    if (kind === "return") items.push(["up", "Month with a gain"], ["down", "Month with a loss"]);
    else items.push(["line", "Published data"]);
    if (points.some((p) => p.e)) items.push(["estimated", "Estimated months (filled in, not published)"]);
    if (points.some((p) => p.f && p.t)) items.push(["forecast", "Forecast, tested on months the model never saw"]);
    if (points.some((p) => p.f && !p.t)) items.push(["forecast", "Forecast past the tested months: a predictive estimate"]);
    if (points.some((p) => p.f && !p.t && Number.isFinite(p.b))) items.push(["baseline", "Standard baseline, for comparison"]);
    if (points.some((p) => p.f && Number.isFinite(p.lo))) items.push(["band", "Likely forecast range"]);
    return items.length ? `<ul class="chart-key" aria-label="Chart key">${items.map(([k, t]) => `<li><span class="key-mark ${k}" aria-hidden="true"></span><span class="key-text">${Html.escape(t)}</span></li>`).join("")}</ul>` : "";
  }

  /** The same values as a table: the end of each year (the year's total for stock returns), forecasts with their likely range. */
  static table(kind, chart, name) {
    const points = StatusPage.points(chart);
    if (!points.length) return "";
    const years = new Map();
    for (const p of points) {
      const y = String(p.m).slice(0, 4);
      const row = years.get(y) || { y, months: [], f: false, e: false };
      row.months.push(p); row.f = row.f || p.f; row.e = row.e || p.e;
      years.set(y, row);
    }
    const rows = [...years.values()].map((r) => {
      const last = r.months.at(-1);
      const value = kind === "return" ? StatusPage.value("return", r.months.reduce((acc, p) => acc * (1 + p.v), 1) - 1) : StatusPage.value(kind, last.v);
      const type = r.f ? (r.months.every((p) => p.f) ? "Forecast" : "Published and forecast") : r.e ? "Includes estimated months" : "Published";
      const range = last.f && Number.isFinite(last.lo) ? `${StatusPage.value(kind, last.lo)} to ${StatusPage.value(kind, last.hi)}` : "—";
      return `<tr><th scope="row">${Html.escape(r.y)}</th><td>${Html.escape(Format.monthName(last.m))}</td><td class="num">${Html.escape(value)}</td><td>${Html.escape(type)}</td><td class="num">${Html.escape(range)}</td></tr>`;
    }).join("");
    const what = kind === "return" ? "Total return for the year" : "Value at the last month shown";
    return `<details class="chart-values"><summary>Values by year</summary><div class="table-wrap" tabindex="0" role="region" aria-label="${Html.escape(name)} values by year">`
      + `<table><caption>${Html.escape(name)}: ${what}</caption><thead><tr><th scope="col">Year</th><th scope="col">Month</th><th scope="col" class="num">Value</th><th scope="col">Type</th><th scope="col" class="num">Likely range</th></tr></thead><tbody>${rows}</tbody></table></div></details>`;
  }

  #light(key, state, detail) {
    const item = this.document.querySelector(`[data-light="${key}"]`);
    if (!item) return;
    item.dataset.state = state;
    item.querySelector(".light-detail").textContent = detail;
  }

  /* Read a month by pointing, tapping, or with the keyboard: focus the chart, then the left and right arrow keys, Home and End. */
  #bindChart(element, kind, chart) {
    const svg = element.querySelector("svg"); if (!svg) return;
    const points = StatusPage.points(chart);
    const { width, left, right } = StatusPage.GEOMETRY;
    const W = width - left - right;
    const readout = this.byId(`${element.id}Readout`), cursor = svg.querySelector(".cursor");
    let at = points.length - 1;
    const show = (i) => {
      at = Math.max(0, Math.min(points.length - 1, i));
      const p = points[at];
      const x = left + (at / Math.max(1, points.length - 1)) * W;
      cursor.setAttribute("x1", x); cursor.setAttribute("x2", x); cursor.removeAttribute("hidden");
      readout.textContent = `${Format.monthName(p.m)}: ${StatusPage.value(kind, p.v)} ${p.f ? `(forecast${Number.isFinite(p.lo) ? `, likely ${StatusPage.value(kind, p.lo)} to ${StatusPage.value(kind, p.hi)}` : ""})` : p.e ? "(estimated: filled in, not published)" : "(published data)"}`;
    };
    const fromPointer = (clientX) => {
      const box = svg.getBoundingClientRect();
      const scale = box.width / width;
      show(Math.round((((clientX - box.left) / scale) - left) / W * (points.length - 1)));
    };
    svg.setAttribute("aria-label", `${element.getAttribute("aria-label") || "Chart"}. Use the left and right arrow keys to read each month, Home and End for the first and last.`);
    svg.addEventListener("pointermove", (e) => fromPointer(e.clientX));
    svg.addEventListener("pointerdown", (e) => fromPointer(e.clientX));
    svg.addEventListener("focus", () => show(at));
    svg.addEventListener("keydown", (e) => {
      const step = e.shiftKey ? 12 : 1;
      const next = { ArrowLeft: at - step, ArrowRight: at + step, Home: 0, End: points.length - 1 }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      show(next);
    });
  }


  #freshness(sources) {
    return sources.map((s) => {
      const f = StatusPage.freshness(s.behind);
      return `<div class="fresh" data-state="${f.state}"><span class="lamp" aria-hidden="true"></span><div><strong>${Html.escape(s.name)}</strong>`
        + `<span>${s.latest ? `Latest ${Html.escape(Format.monthName(s.latest))} · ${Html.escape(f.text)}` : "Not downloaded yet"}</span>`
        + `<span class="muted">${Html.escape(s.provider)}${s.months ? ` · ${s.months.toLocaleString()} months${s.estimated ? `, ${s.estimated.toLocaleString()} estimated` : ""}` : ""}</span>`
        + `<span class="muted">${s.downloaded ? `Downloaded ${Html.escape(StatusPage.downloadDate(s.downloaded))}` : "No download recorded"}</span></div></div>`;
    }).join("");
  }

  /** When a source was last downloaded, as a date a visitor reads at a glance. */
  static downloadDate(value) {
    const when = new Date(String(value).replace(" ", "T") + (/[zZ]|[+-]\d\d:?\d\d$/.test(String(value)) ? "" : "Z"));
    return Number.isNaN(when.getTime()) ? String(value).slice(0, 10) : when.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
  }

  /** The limit text under each accuracy meter: the effective limit the test used, and the Table 10 base limit it can never be looser than. */
  static limitText(a, unit) {
    const effective = `${a.limit}${unit}`;
    const base = Number.isFinite(a.base_limit) ? `${a.base_limit}${unit}` : null;
    const ahead = a.months_ahead ? ` at ${a.months_ahead} months` : "";
    return `Effective limit ${effective}${ahead}` + (base ? ` · standard limit ${base}` : "");
  }

  #accuracy(model) {
    if (!model) return '<p>No forecasting model is approved yet, so comparisons past the data use the simple baseline: the last value carried forward, or the long-run average for stock returns.</p>';
    return model.accuracy.filter((a) => NAMES[a.series]).map((a) => {
      const unit = a.series === "stock" ? " pts" : "%";
      const ok = Number.isFinite(a.error) && Number.isFinite(a.limit) && a.error <= a.limit * 1.1;
      const used = a.method === "lstm" ? "LSTM qualified" : a.method === "statistical" ? "Baseline used" : "Not forecast";
      const width = Number.isFinite(a.error) && Number.isFinite(a.limit) ? Math.min(100, (a.error / (a.limit * 1.5)) * 100) : 0;
      const mark = Number.isFinite(a.limit) ? (1 / 1.5) * 100 : 0;
      return `<div class="meter-row" data-state="${a.method === "none" ? "bad" : ok ? "ok" : "warn"}"><div class="meter-label"><strong>${Html.escape(NAMES[a.series])}</strong><span>${used}</span></div>`
        + `<div class="meter-track" role="img" aria-label="${Html.escape(NAMES[a.series])}: average miss ${Number.isFinite(a.error) ? a.error.toFixed(2) + unit : "not measured"}, allowed ${a.limit}${unit}">`
        + `<span class="meter-fill" style="width:${width.toFixed(1)}%"></span><span class="meter-limit" style="left:${mark.toFixed(1)}%"></span></div>`
        + `<span class="meter-value">${Number.isFinite(a.error) ? `${a.error.toFixed(2)}${unit}` : "—"} <small>${Html.escape(StatusPage.limitText(a, unit))}</small></span></div>`;
    }).join("");
  }

  // A server that has not been updated yet has no /api/public/status: read the older health and overview endpoints instead, so the lights still show the truth, and say that the charts need the server update.
  async #fallback(error) {
    const status = this.byId("pageStatus");
    try {
      await this.api.request("/api/health");  // answers only after a database query succeeds
      const overview = await this.api.request("/api/public/overview");
      const sources = (overview.sources || []).map((s) => {
        const [y, m] = String(s.latest || "").split("-").map(Number);
        const now = new Date();
        return { ...s, behind: y ? (now.getUTCFullYear() - y) * 12 + now.getUTCMonth() + 1 - m : null };
      });
      return { checked_at: new Date().toISOString(), server: { online: true, version: null }, database: { online: true, latency_ms: null },
               updated: overview.updated, maintenance: overview.maintenance, model: overview.model, sources,
               // The overview also carries the chart data, so the charts still draw if only the overview gets through.
               charts: overview.charts || [], older: !Array.isArray(overview.charts) };
    } catch {
      this.#light("server", "bad", "Not reachable");
      for (const key of ["database", "data", "model"]) this.#light(key, "unknown", "Unknown while the server is unreachable");
      status.textContent = `The Market Mirror server could not be reached. ${error.message}`;
      status.className = "bad";
      return null;
    }
  }

  async start() {
    const status = this.byId("pageStatus");
    this.#light("site", "ok", "This page loaded");
    let data;
    try {
      data = await this.api.request("/api/public/status");
    } catch (error) {
      data = await this.#fallback(error);
      if (!data) return;
    }
    data.sources = StatusPage.withBehind(data.sources || [], data.charts || []);
    this.#light("server", "ok", `Running${data.server.uptime_seconds ? ` for ${StatusPage.duration(data.server.uptime_seconds)}` : ""}`);
    this.#light("database", data.database.online ? "ok" : "bad", data.database.online ? `Online${Number.isFinite(data.database.latency_ms) ? ` · answered in ${data.database.latency_ms} ms` : " · answered a data check"}` : "Offline");
    if (!data.database.online) { status.textContent = "The server is running, but the database is offline. Comparisons are unavailable."; status.className = "bad"; return; }
    const key = (data.sources || []).filter((s) => ["home", "rent", "stock", "rate30"].includes(s.key));
    const worst = key.reduce((w, s) => (s.behind === null ? Infinity : Math.max(w, s.behind)), 0);
    const fresh = StatusPage.freshness(worst === Infinity ? null : worst);
    this.#light("data", fresh.state, fresh.state === "ok" ? `Current · published ${data.updated ? Format.displayDates(data.updated.slice(0, 10)) : ""}` : `Oldest source ${fresh.text.toLowerCase()}`);
    this.#light("model", data.model ? "ok" : "warn", data.model ? `Approved ${Format.displayDates(String(data.model.trained_at || "").slice(0, 10))}` : "None approved yet");
    const states = [...this.document.querySelectorAll("[data-light]")].map((l) => l.dataset.state);
    status.textContent = states.every((s) => s === "ok") ? "Everything is running normally." : states.includes("bad") ? "Part of Market Mirror needs attention; see the red light." : "Market Mirror is running. An amber light shows something to keep an eye on.";
    status.className = states.includes("bad") ? "bad" : states.every((s) => s === "ok") ? "ok" : "warn";
    this.byId("boardMeta").textContent = `Checked ${new Date(data.checked_at).toLocaleString()}${data.server.version ? ` · server version ${data.server.version}` : ""}`;
    this.byId("maintenance").innerHTML = Overview.maintenanceList(data.maintenance);
    this.byId("updated").textContent = data.updated ? `Data last published ${Format.displayDates(data.updated.slice(0, 10))}. Green: within 3 months; amber: 4 to 6 months; red: older or missing.` : "Data has not been published yet.";
    this.byId("freshness").innerHTML = this.#freshness(data.sources || []);
    this.byId("modelNote").textContent = data.model ? "The average forecast miss on months the model never saw, against the allowed error (dark mark). Shorter bars are better." : "";
    this.byId("accuracy").innerHTML = this.#accuracy(data.model);
    const made = this.byId("modelMade");
    if (made) made.innerHTML = data.model?.details ? ModelCard.render(data.model) : data.model ? "<p>The model details could not be loaded from the server right now.</p>" : ModelCard.render(null);
    for (const c of CHARTS) {
      const chart = (data.charts || []).find((x) => x.key === c.key) || { key: c.key, history: [], forecast: [] };
      const element = this.byId(c.id);
      element.dataset.kind = c.kind;
      // Say why a chart is missing: unreachable is not the same as having no data.
      const name = element.getAttribute("aria-label") || c.key;
      element.innerHTML = data.older ? "" : StatusPage.svg(c.kind, chart) + StatusPage.legend(c.kind, chart) + StatusPage.table(c.kind, chart, name);
      this.byId(`${c.id}Takeaway`).textContent = data.older
        ? "This chart could not be shown: the server's chart data did not reach this page (the request was blocked or failed). The data itself is current; see How current the data is below."
        : StatusPage.takeaway(c.kind, chart);
      this.#bindChart(element, c.kind, chart);
      // Say plainly when part of the line is filled in rather than published.
      const filled = (chart.history || []).filter((h) => h[2] === "estimated");
      const take = this.byId(`${c.id}Takeaway`);
      if (take && filled.length) take.textContent += ` Shaded: ${Format.monthName(filled[0][0])} to ${Format.monthName(filled.at(-1)[0])} are estimated (${filled.length} months), filled in where the source has no published value.`;
    }
  }
}

StatusPage.boot();
