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

  static svg(kind, chart, width = 520, height = 200) {
    const h = chart.history, f = chart.forecast;
    if (!h.length) return '<p class="note">The server answered, but it has no published values for this series.</p>';
    const points = [...h.map(([m, v, e]) => ({ m, v, e: e === "estimated" })), ...f.map(([m, v, lo, hi]) => ({ m, v, lo, hi, f: true }))];
    const all = points.flatMap((p) => [p.v, p.lo, p.hi]).filter(Number.isFinite);
    let lo = Math.min(...all), hi = Math.max(...all);
    if (kind === "return") { lo = Math.min(lo, -0.01); hi = Math.max(hi, 0.01); }
    const pad = { l: 8, r: 8, t: 10, b: 22 }, W = width - pad.l - pad.r, H = height - pad.t - pad.b;
    const X = (i) => pad.l + (i / Math.max(1, points.length - 1)) * W;
    const Y = (v) => pad.t + H - ((v - lo) / (hi - lo || 1)) * H;
    const path = (rows, key) => rows.map((p, i) => `${i ? "L" : "M"}${X(p.i).toFixed(1)},${Y(p[key]).toFixed(1)}`).join("");
    const indexed = points.map((p, i) => ({ ...p, i }));
    const past = indexed.filter((p) => !p.f), future = indexed.filter((p) => p.f);
    const band = future.filter((p) => Number.isFinite(p.lo) && Number.isFinite(p.hi));
    const area = band.length ? `M${band.map((p) => `${X(p.i).toFixed(1)},${Y(p.hi).toFixed(1)}`).join("L")}L${band.slice().reverse().map((p) => `${X(p.i).toFixed(1)},${Y(p.lo).toFixed(1)}`).join("L")}Z` : "";
    const join = future.length ? [past.at(-1), ...future] : [];
    const bars = kind === "return" ? past.map((p) => `<rect x="${(X(p.i) - W / points.length / 2).toFixed(1)}" y="${Math.min(Y(p.v), Y(0)).toFixed(1)}" width="${Math.max(1, W / points.length - 1).toFixed(1)}" height="${Math.abs(Y(p.v) - Y(0)).toFixed(1)}" class="${p.v >= 0 ? "up" : "down"}"/>`).join("") : "";
    const zero = kind === "return" ? `<line x1="${pad.l}" x2="${pad.l + W}" y1="${Y(0)}" y2="${Y(0)}" class="zero"/>` : "";
    const today = future.length ? `<line x1="${X(past.at(-1).i)}" x2="${X(past.at(-1).i)}" y1="${pad.t}" y2="${pad.t + H}" class="today"/><text x="${X(past.at(-1).i) + 4}" y="${pad.t + 10}" class="tag">forecast →</text>` : "";
    return `<svg viewBox="0 0 ${width} ${height}" width="100%" height="${height}" preserveAspectRatio="none" data-count="${points.length}">`
      + `<defs><linearGradient id="g-${chart.key}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".28"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>`
      + zero + bars + (area ? `<path d="${area}" class="band"/>` : "")
      + (kind === "return" ? "" : `<path d="${path(past, "v")}L${X(past.at(-1).i)},${pad.t + H}L${X(0)},${pad.t + H}Z" fill="url(#g-${chart.key})"/><path d="${path(past, "v")}" class="line"/>`)
      + (join.length ? `<path d="${path(join, "v")}" class="line forecast"/>` : "") + today
      + (() => {
        // Shade the stretch of estimated months and label it, the same way as the results charts.
        const est = past.filter((p) => p.e);
        if (!est.length) return "";
        const a = X(est[0].i), b = X(est.at(-1).i + 1 < points.length ? est.at(-1).i + 1 : est.at(-1).i);
        return `<rect x="${a.toFixed(1)}" y="${pad.t}" width="${Math.max(2, b - a).toFixed(1)}" height="${H}" class="estimated-range"/><text x="${(a + 4).toFixed(1)}" y="${pad.t + 10}" class="tag">estimated</text>`;
      })()
      + `<text x="${pad.l}" y="${height - 6}" class="tag">${Html.escape(Format.monthName(points[0].m))}</text>`
      + `<text x="${pad.l + W}" y="${height - 6}" class="tag end">${Html.escape(Format.monthName(points.at(-1).m))}</text>`
      + `<line class="cursor" x1="0" x2="0" y1="${pad.t}" y2="${pad.t + H}" hidden/></svg>`;
  }

  #light(key, state, detail) {
    const item = this.document.querySelector(`[data-light="${key}"]`);
    if (!item) return;
    item.dataset.state = state;
    item.querySelector(".light-detail").textContent = detail;
  }

  #bindChart(element, kind, chart) {
    const svg = element.querySelector("svg"); if (!svg) return;
    const points = [...chart.history.map(([m, v, e]) => ({ m, v, e: e === "estimated" })), ...chart.forecast.map(([m, v, lo, hi]) => ({ m, v, lo, hi, f: true }))];
    const readout = this.byId(`${element.id}Readout`), cursor = svg.querySelector(".cursor");
    const show = (clientX) => {
      const box = svg.getBoundingClientRect();
      const i = Math.max(0, Math.min(points.length - 1, Math.round(((clientX - box.left) / box.width) * (points.length - 1))));
      const p = points[i];
      const x = 8 + (i / Math.max(1, points.length - 1)) * (520 - 16);
      cursor.setAttribute("x1", x); cursor.setAttribute("x2", x); cursor.removeAttribute("hidden");
      readout.textContent = `${Format.monthName(p.m)}: ${StatusPage.value(kind, p.v)} ${p.f ? `(forecast${Number.isFinite(p.lo) ? `, likely ${StatusPage.value(kind, p.lo)} to ${StatusPage.value(kind, p.hi)}` : ""})` : p.e ? "(estimated: filled in, not published)" : "(published data)"}`;
    };
    svg.addEventListener("pointermove", (e) => show(e.clientX));
    svg.addEventListener("pointerdown", (e) => show(e.clientX));
    svg.addEventListener("pointerleave", () => cursor.setAttribute("hidden", ""));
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
    return `Effective limit ${effective}${ahead}` + (base ? ` · base limit ${base} (Table 10)` : "");
  }

  #accuracy(model) {
    if (!model) return '<p>No forecasting model is approved yet, so comparisons past the data continue the trend of recent years.</p>';
    return model.accuracy.filter((a) => NAMES[a.series]).map((a) => {
      const unit = a.series === "stock" ? " pts" : "%";
      const ok = Number.isFinite(a.error) && Number.isFinite(a.limit) && a.error <= a.limit * 1.1;
      const used = a.method === "lstm" ? "LSTM qualified" : a.method === "statistical" ? "Baseline used" : a.method === "blend" ? (a.label || "Blend of LSTM and baseline") : "Not forecast";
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
      element.innerHTML = data.older ? "" : StatusPage.svg(c.kind, chart);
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
