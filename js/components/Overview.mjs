import { Html } from "../core/Html.mjs";
import { Format } from "../core/Format.mjs";

const SERIES = Object.freeze({
  home: "Home values (middle price level)",
  home_lower: "Home values (lower price level)",
  home_upper: "Home values (upper price level)",
  rent: "Rent",
  stock: "Stock market returns"
});
const UNITS = Object.freeze({ stock: "percentage points" });

export class Overview {
  static sourcesTable(sources) {
    return Html.table("Market data sources", [{ title: "Data" }, { title: "Provider" }, { title: "Latest month" }, { title: "Last download" }],
      sources.map((s) => [s.name, s.provider, s.latest ? Format.monthName(s.latest) : "Not available", s.downloaded ? Format.displayDates(s.downloaded.slice(0, 10)) : "Not downloaded"]));
  }

  static modelSummary(model) {
    if (!model) return "<p>No forecasting model is approved yet. Comparisons that use only historical data are still available.</p>";
    const rows = model.accuracy.filter((a) => SERIES[a.series]).map((a) => [
      SERIES[a.series],
      a.method === "lstm" ? "LSTM qualified" : a.method === "statistical" ? "Baseline used (last value carried forward)" : a.method === "blend" ? (a.label || "Blend of LSTM and baseline") : "Not available",
      typeof a.error === "number" ? `${a.error.toFixed(2)} ${UNITS[a.series] || "%"}` : "—",
      typeof a.limit === "number" ? `${a.limit} ${UNITS[a.series] || "%"}` : "—"
    ]);
    return `<p>Approved version ${Html.escape(model.id.slice(0, 8))}, trained ${Html.escape(model.trained_at ? Format.displayDates(String(model.trained_at).slice(0, 10)) : "on a date not recorded")}.</p>`
      + `<div class="table-wrap" tabindex="0" role="region" aria-label="Forecast accuracy">${Html.table("Forecast accuracy", [{ title: "Series" }, { title: "Forecast method" }, { title: "Measured error", num: true }, { title: "Allowed error", num: true }], rows)}</div>`
      + '<p class="note">Home values and rent are measured 12 months ahead. Stock returns are measured one month ahead. Lower error is better.</p>';
  }

  static maintenanceList(notices) {
    if (!notices?.length) return "<p>No maintenance is scheduled.</p>";
    return notices.map((n) => `<p><strong>${n.active ? "In progress" : "Planned"}:</strong> ${Html.escape(Format.displayDates(n.starts_at))} to ${Html.escape(Format.displayDates(n.ends_at))} (UTC). ${Html.escape(n.message)}</p>`).join("");
  }
}
