// /js/components/overview.mjs — public data and model information (Status, Model & data).
import {esc, table} from '../core/html.mjs';
import {displayDates, monthName} from '../core/format.mjs';

const SERIES = {home: 'Home values (middle price level)', home_lower: 'Home values (lower price level)', home_upper: 'Home values (upper price level)', rent: 'Rent', stock: 'Stock market returns'};
const UNITS = {stock: 'percentage points'};

export function sourcesTable(sources) {
  return table('Market data sources', [{title: 'Data'}, {title: 'Provider'}, {title: 'Latest month'}, {title: 'Last download'}],
    sources.map(s => [s.name, s.provider, s.latest ? monthName(s.latest) : 'Not available', s.downloaded ? displayDates(s.downloaded.slice(0, 10)) : 'Not downloaded']));
}

export function modelSummary(model) {
  if (!model) return '<p>No forecasting model is approved yet. Comparisons that use only historical data are still available.</p>';
  const rows = model.accuracy.filter(a => SERIES[a.series]).map(a => [SERIES[a.series],
    a.method === 'lstm' ? 'LSTM model' : a.method === 'statistical' ? 'Baseline (last value carried forward)' : 'Not available',
    typeof a.error === 'number' ? `${a.error.toFixed(2)} ${UNITS[a.series] || '%'}` : '—',
    typeof a.limit === 'number' ? `${a.limit} ${UNITS[a.series] || '%'}` : '—']);
  return `<p>Approved version ${esc(model.id.slice(0, 8))}, trained ${esc(model.trained_at ? displayDates(String(model.trained_at).slice(0, 10)) : 'on a date not recorded')}.</p>`
    + `<div class="table-wrap" tabindex="0" role="region" aria-label="Forecast accuracy">${table('Forecast accuracy', [{title: 'Series'}, {title: 'Forecast method'}, {title: 'Measured error', num: true}, {title: 'Allowed error', num: true}], rows)}</div>`
    + '<p class="note">Home values and rent are measured 12 months ahead. Stock returns are measured one month ahead. Lower error is better.</p>';
}

export function maintenanceList(notices) {
  if (!notices?.length) return '<p>No maintenance is scheduled.</p>';
  return notices.map(n => `<p><strong>${n.active ? 'In progress' : 'Planned'}:</strong> ${esc(displayDates(n.starts_at))} to ${esc(displayDates(n.ends_at))} (UTC). ${esc(n.message)}</p>`).join('');
}
