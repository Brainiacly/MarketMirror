// /js/components/views.mjs — result views shared by the Compare and Results pages, and the report preview.
// Each function returns escaped HTML, so the same summary reads the same everywhere (FR-RES-01..05).
import {esc, table, tag} from '../core/html.mjs';
import {money, monthName, percent} from '../core/format.mjs';

export const LOANS = {conventional: 'Conventional', fha: 'FHA', va: 'VA'};
export const SOURCES = {home: 'Zillow Home Value Index (middle price level)', home_lower: 'Zillow Home Value Index (lower price level)',
  home_upper: 'Zillow Home Value Index (upper price level)', rent: 'Zillow Observed Rent Index',
  rate30: 'Freddie Mac 30-year mortgage rate (FRED)', rate15: 'Freddie Mac 15-year mortgage rate (FRED)',
  cpi: 'Consumer Price Index, U.S. Bureau of Labor Statistics (FRED)', stock: 'Stock market total returns, Robert Shiller (Yale)',
  fhfa: 'FHFA House Price Index (earlier home values)'};

export function context(r) {
  const s = r.scenario;
  return `${s.city} · ${monthName(r.comparison_start)} to ${monthName(r.data_through)} · ${money(s.cash)} available cash · `
    + `${LOANS[s.loan] ?? s.loan} ${s.term}-year loan · ${s.price_tier || 'middle'} price level`;
}

const last = r => (r.monthly && r.monthly.length ? r.monthly : r.yearly).at(-1);

// Principal outcome first: plain-language headline, then the ending position of each path.
export function metrics(r) {
  const end = last(r);
  const equity = end.equity ?? (r.final.home - r.final.loan);
  const invested = end.buyer_investment ?? Math.max(0, r.final.buy - equity);
  return `<div class="metric buy"><span class="label">Buying: ending wealth</span><span class="value">${money(r.final.buy)}</span>`
    + `<span class="detail">Home equity after selling costs ${money(equity)} + investments ${money(invested)}</span></div>`
    + `<div class="metric rent"><span class="label">Renting and investing: ending wealth</span><span class="value">${money(r.final.rent)}</span>`
    + `<span class="detail">Investment portfolio</span></div>`
    + `<div class="metric"><span class="label">Difference</span><span class="value">${money(Math.abs(r.final.buy - r.final.rent))}</span>`
    + `<span class="detail">${r.final.buy === r.final.rent ? 'Both paths ended even' : (r.final.buy > r.final.rent ? 'Buying' : 'Renting and investing') + ' ended ahead'}</span></div>`;
}

// Notices that must be visible without expanding anything: low-cash warnings and the
// use of estimated or forecast information.
export function notices(r) {
  const counts = r.coverage_counts || {};
  const out = (r.warnings || []).map(w => `<div class="message warn" role="note">${esc(w)}</div>`);
  if (counts.Estimated || counts.Forecast) {
    const parts = [];
    if (counts.Estimated) parts.push(`${counts.Estimated} month${counts.Estimated === 1 ? '' : 's'} use estimated historical values`);
    if (counts.Forecast) parts.push(`${counts.Forecast} month${counts.Forecast === 1 ? '' : 's'} use forecasts`);
    out.push(`<div class="message warn" role="note">This comparison includes estimates or forecasts: ${esc(parts.join(' and '))}. They are labeled in the graphs and tables. <a href="learn.html#labels">What do the labels mean?</a></div>`);
  }
  return out.join('');
}

export const EXPLANATION = 'Both paths start with the same cash and spend the same amount each month. Whichever path costs less invests the difference. '
  + 'This is a hypothetical outcome under the assumptions shown, not a recommendation. Dollar amounts are nominal.';

export function sideBySide(a, b) {
  const row = (label, get) => [label, get(a), get(b)];
  return table('Two scenarios side by side', [{title: ''}, {title: 'Scenario 1 (pinned)'}, {title: 'Scenario 2'}], [
    row('Period', r => `${monthName(r.comparison_start)} to ${monthName(r.data_through)}`),
    row('Available cash', r => money(r.scenario.cash)),
    row('Loan', r => `${LOANS[r.scenario.loan] ?? r.scenario.loan} ${r.scenario.term}-year`),
    row('Home price level', r => r.scenario.price_tier || 'middle'),
    row('Monthly mortgage payment', r => money(r.mortgage_payment)),
    row('Buying: ending wealth', r => money(r.final.buy)),
    row('Renting and investing: ending wealth', r => money(r.final.rent)),
    row('Result', r => r.summary)]);
}

export function costFacts(r) {
  const facts = [['Monthly mortgage payment (principal and interest)', money(r.mortgage_payment)], ['Closing costs', money(r.closing_cost)],
    ['Down payment', money(r.down_payment)], ['Total mortgage interest', money(r.interest)],
    ['Home value at the end', money(r.final.home)], ['Mortgage still owed at the end', money(r.final.loan)]];
  if (r.upfront_fee) facts.splice(3, 0, ['Loan fee added to the loan', money(r.upfront_fee)]);
  return `<dl class="facts">${facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`;
}

export function sourceList(r) {
  const order = Object.keys(SOURCES);
  return '<ul class="plain">' + [...(r.sources || [])].sort((x, y) => order.indexOf(x.key) - order.indexOf(y.key))
    .map(s => `<li>${esc(SOURCES[s.key] ?? s.key)}, downloaded ${esc(monthName(String(s.retrieved_at).slice(0, 7)))}</li>`).join('') + '</ul>';
}

const ASSUMPTION_ROWS = [['Home price', 'home', money], ['Mortgage rate', 'rate', v => `${(v * (v < 1 ? 100 : 1)).toFixed(2)}%`],
  ['Monthly rent', 'rent', money], ['Closing costs', 'closing', v => percent(v)], ['Selling costs', 'selling', v => percent(v)],
  ['Property tax (yearly)', 'tax', v => percent(v)], ['Upkeep (yearly)', 'maintenance', v => percent(v)],
  ['Home insurance (yearly)', 'insurance', money], ['Renters insurance (yearly)', 'renter_insurance', money]];
const OVERRIDES = {home: 'price_override', rent: 'rent_override', rate: 'rate_override'};

export function assumptions(r) {
  const d = r.defaults || {}, s = r.scenario || {};
  return table('Assumptions used', [{title: 'Assumption'}, {title: 'Value', num: true}, {title: 'Type'}], ASSUMPTION_ROWS.map(([label, key, fmt]) => {
    const user = s[OVERRIDES[key] ?? key];
    const value = user ?? d[key];
    return [esc(label), esc(Number.isFinite(value) ? fmt(value) : '—'), tag(user != null ? 'User-entered' : 'System value')];
  }), {raw: true});
}

export function yearlyTable(r) {
  return table('Value of each path by year', [{title: 'Year'}, {title: 'Month ending'}, {title: 'Buying', num: true}, {title: 'Renting and investing', num: true}, {title: 'Ahead'}, {title: 'Figures'}],
    r.yearly.map(y => [esc(y.year), esc(monthName(y.month)), money(y.buy), money(y.rent), y.buy > y.rent ? 'Buying' : y.buy < y.rent ? 'Renting' : 'Even', tag(y.label)]), {raw: true});
}

// Report preview: the same sections as the PDF report (FR-RPT-01..04).
export function reportPreview(r) {
  return `<h3>Market Mirror comparison report</h3><p>${esc(context(r))}</p>`
    + `<p class="headline">${esc(r.summary)}</p><div class="metrics">${metrics(r)}</div>${notices(r)}`
    + `<h3>Inputs and assumptions</h3><div class="table-wrap">${assumptions(r)}</div>`
    + `<h3>Upfront costs and financing</h3>${costFacts(r)}`
    + `<h3>Value of each path by year</h3><div class="table-wrap">${yearlyTable(r)}</div>`
    + `<h3>Data sources</h3>${sourceList(r)}`
    + `<h3>How to read this report</h3><p>${esc(EXPLANATION)}</p><p class="note">${esc(r.notice)}</p>`
    + '<p class="note">Market Mirror is an educational simulator. It does not provide financial advice and cannot guarantee future results.</p>';
}
