// /js/pages/results.mjs — Detailed results (UI design: Detailed Results, Data Classification,
// Scenario Retention, Report Preview and Generation, User Feedback).
import {request, download} from '../core/api.mjs';
import {load, store} from '../core/session.mjs';
import {esc, table, tag} from '../core/html.mjs';
import {money, compactMoney, monthName, percent} from '../core/format.mjs';
import {lineChart, legend, attachReadout} from '../components/chart.mjs';
import {initShell, open} from '../components/shell.mjs';
import {context, metrics, notices, EXPLANATION, sideBySide, reportPreview, SOURCES} from '../components/views.mjs';

const BLUE = '#175ca7', GREEN = '#137257', RED = '#a12424';
const SERIES_NAMES = {home: 'Home value', rent: 'Rent', stock: 'Stock market return', cpi: 'Consumer Price Index'};
const kindOf = row => row.month_data_type || 'Historical';

// Each tab: a graph of the main values, then a table with the same values (UI design: Detailed Results).
export const TABS = {
  overview: {
    title: 'Value of each path', note: 'Ending wealth of each path over the comparison period, and the difference between them.',
    series: [['Buying', 'buy', BLUE], ['Renting', 'rent', GREEN]],
    columns: [['Buying wealth', r => money(r.buy)], ['Renting wealth', r => money(r.rent)], ['Difference (buying − renting)', r => money(r.buy - r.rent)]]},
  housing: {
    title: 'Monthly housing costs', note: 'What each path spends on housing each month, and in total. The cheaper path invests the difference.',
    series: [['Owning', 'owner_cost', BLUE], ['Renting', 'rent_cost', GREEN]],
    columns: [['Owning cost', r => money(r.owner_cost)], ['Renting cost', r => money(r.rent_cost)],
      ['Owning total to date', r => money(r.owner_total)], ['Renting total to date', r => money(r.rent_total)],
      ['Invested that month', r => r.owner_cost > r.rent_cost ? `${money(r.owner_cost - r.rent_cost)} by renter` : r.rent_cost > r.owner_cost ? `${money(r.rent_cost - r.owner_cost)} by owner` : '—']]},
  investments: {
    title: 'Investment portfolios', note: 'Money each path invested, what it earned, and the value of each portfolio.',
    series: [["Buyer's investments", 'buyer_investment', BLUE], ["Renter's investments", 'rent', GREEN]],
    columns: [['Stock return', r => percent(r.stock_return)], ['Buyer added', r => money(r.owner_contribution)], ['Buyer growth', r => money(r.buyer_gain)],
      ['Buyer portfolio', r => money(r.buyer_investment)], ['Renter added', r => money(r.renter_contribution)], ['Renter growth', r => money(r.renter_gain)], ['Renter portfolio', r => money(r.rent)]]},
  equity: {
    title: 'Home value, loan and equity', note: 'The home value, what is still owed on the mortgage, and the equity between them.',
    series: [['Home value', 'home', BLUE], ['Loan owed', 'loan', RED], ['Equity', 'home_equity', GREEN]],
    columns: [['Home value', r => money(r.home)], ['Loan owed', r => money(r.loan)], ['Home equity', r => money(r.home_equity)], ['Equity after selling costs', r => money(r.equity)]]},
  market: {title: 'Market data used', note: 'The market values behind this comparison. Historical values are solid, forecasts are dashed with a shaded range, and estimated values are hollow diamonds.'},
};

// Running totals used by the Housing costs tab.
export function withTotals(rows) {
  let owner = 0, rent = 0;
  return rows.map(r => ({...r, owner_total: (owner += r.owner_cost || 0), rent_total: (rent += r.rent_cost || 0)}));
}

export function marketValue(row, key) { return row.market_provenance?.[key]?.value; }
export function marketKind(row, key) { return row.market_provenance?.[key]?.classification || kindOf(row); }

export function exportCSV(r) {
  const cols = [['Month', 'month'], ['Data type', 'month_data_type'], ['Buying wealth', 'buy'], ['Renting wealth', 'rent'], ['Home value', 'home'],
    ['Loan owed', 'loan'], ['Home equity', 'home_equity'], ["Buyer's investments", 'buyer_investment'], ['Owning cost', 'owner_cost'], ['Renting cost', 'rent_cost'], ['Stock return', 'stock_return']];
  const cell = v => { const t = typeof v === 'number' ? String(Math.round(v * 10000) / 10000) : String(v ?? ''); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  return [cols.map(c => c[0]).join(','), ...(r.monthly || []).map(row => cols.map(([, k]) => cell(row[k])).join(','))].join('\n');
}

export function initializeResults(env, api = request, fetchFile = download) {
  const {document: doc, window: win, Blob, URL} = env;
  const $ = id => doc.getElementById(id);
  let data = load(win);
  let view = 'current', tab = 'overview', rows = 'year', marketKey = 'home';
  if (!data.result) { $('noResults').hidden = false; return false; }

  $('previousResultsNotice').hidden = !data.resultStale;

  const scenarios = () => ({pinned: data.pinned, current: data.result, two: data.pinned && data.pinned.id !== data.result.id});
  const selected = () => view === 'pinned' ? data.pinned : data.result;

  function renderSummary() {
    const {pinned, two} = scenarios();
    $('scenarioSwitch').hidden = !pinned;
    $('show-2').disabled = $('show-both').disabled = !two;
    $('switchNote').textContent = two ? '' : 'Change your inputs on Compare and select Compare to create Scenario 2. Then you can compare the two.';
    $('show-1').setAttribute('aria-selected', String(view === 'pinned'));
    $('show-2').setAttribute('aria-selected', String(view === 'current'));
    $('show-both').setAttribute('aria-selected', String(view === 'both'));
    $('pinScenario').textContent = pinned ? (two ? 'Unpin scenario 1' : 'Unpin scenario') : 'Pin scenario';
    $('single').hidden = view === 'both';
    $('both').hidden = view !== 'both';
    $('details').hidden = view === 'both';
    if (view === 'both') {
      $('scenarioContext').textContent = 'Scenario 1 and Scenario 2 side by side.';
      $('both').innerHTML = sideBySide(data.pinned, data.result);
      $('pinnedBadge').hidden = true;
      return;
    }
    const r = selected();
    $('pinnedBadge').hidden = !(pinned && r.id === pinned.id);
    $('scenarioContext').textContent = context(r);
    $('headline').textContent = r.summary;
    $('metrics').innerHTML = metrics(r);
    $('notices').innerHTML = notices(r);
    $('explanation').textContent = EXPLANATION;
    renderTab();
  }

  const chartWidth = () => ($('chart').clientWidth || 720) - 18;

  function renderTab() {
    const r = selected(), spec = TABS[tab];
    for (const key of Object.keys(TABS)) {
      $('tab-' + key).setAttribute('aria-selected', String(key === tab));
      $('tab-' + key).tabIndex = key === tab ? 0 : -1;
    }
    $('panel').setAttribute('aria-labelledby', 'tab-' + tab);
    $('panelTitle').textContent = spec.title;
    $('panelNote').textContent = spec.note;
    $('marketPicker').hidden = tab !== 'market';
    const monthly = withTotals(r.monthly || []);
    const months = monthly.map(m => m.month);
    const yearlyMonths = new Set((r.yearly || []).map(y => y.month));
    const shownRows = rows === 'year' ? monthly.filter(m => yearlyMonths.has(m.month)) : monthly;
    $('rows-year').setAttribute('aria-pressed', String(rows === 'year'));
    $('rows-month').setAttribute('aria-pressed', String(rows === 'month'));
    $('tableTitle').textContent = `${spec.title}: ${rows === 'year' ? 'end of each year' : 'every month'}`;
    let svg, describe;
    if (tab === 'market') {
      const name = SERIES_NAMES[marketKey];
      const values = monthly.map(m => marketValue(m, marketKey));
      const kinds = monthly.map(m => marketKind(m, marketKey));
      const ranges = new Map((r.forecast_ranges || []).filter(x => x.series === marketKey).map(x => [x.month, x]));
      const fmt = marketKey === 'stock' ? v => percent(v) : marketKey === 'cpi' ? v => v.toFixed(1) : money;
      const axis = marketKey === 'home' || marketKey === 'rent' ? compactMoney : fmt;
      svg = lineChart({months, series: [{name, values, color: BLUE}], kinds, format: axis, title: `${name} by month`, width: chartWidth(),
        range: {low: months.map(m => ranges.get(m)?.low), high: months.map(m => ranges.get(m)?.high)}});
      $('legend').innerHTML = legend([{name, color: BLUE}], {forecast: kinds.includes('Forecast'), estimated: kinds.includes('Estimated')});
      describe = i => {
        const info = monthly[i].market_provenance?.[marketKey] || {};
        const how = kinds[i] === 'Estimated' ? ` Estimated by ${info.method || 'a documented method'}${info.source ? ` from ${SOURCES[info.source] ?? info.source}` : ''}.` : '';
        const range = ranges.get(months[i]);
        return `${monthName(months[i])}: ${name} ${Number.isFinite(values[i]) ? fmt(values[i]) : 'not available'} (${kinds[i]}).${range ? ` Range ${fmt(range.low)} to ${fmt(range.high)}.` : ''}${how}`;
      };
      $('table').innerHTML = table(`${name} by month`, [{title: 'Month'}, {title: name, num: true}, {title: 'Type'}, {title: 'Low', num: true}, {title: 'High', num: true}, {title: 'Method'}],
        shownRows.map(m => { const range = ranges.get(m.month); const v = marketValue(m, marketKey); const info = m.market_provenance?.[marketKey] || {};
          return [esc(monthName(m.month)), Number.isFinite(v) ? esc(fmt(v)) : '—', tag(marketKind(m, marketKey)), range ? esc(fmt(range.low)) : '—', range ? esc(fmt(range.high)) : '—', esc(info.method || (marketKind(m, marketKey) === 'Forecast' ? info.method_name || 'Forecast' : '—'))]; }), {raw: true});
    } else {
      const series = spec.series.map(([name, key, color]) => ({name, color, values: monthly.map(m => m[key])}));
      const kinds = monthly.map(kindOf);
      svg = lineChart({months, series, kinds, format: compactMoney, title: spec.title, width: chartWidth()});
      $('legend').innerHTML = legend(series, {forecast: kinds.includes('Forecast'), estimated: kinds.includes('Estimated')});
      describe = i => `${monthName(months[i])}: ` + series.map(s => `${s.name} ${money(s.values[i])}`).join(', ') + ` (${kinds[i]}).`;
      $('table').innerHTML = table(spec.title, [{title: 'Month'}, ...spec.columns.map(([title]) => ({title, num: true})), {title: 'Type'}],
        shownRows.map(m => [esc(monthName(m.month)), ...spec.columns.map(([, get]) => esc(get(m))), tag(kindOf(m))]), {raw: true});
    }
    $('chart').innerHTML = svg;
    $('readout').textContent = 'Select a point on the graph to see its month and values.';
    attachReadout($('chart').querySelector('svg'), $('readout'), months.length, describe);
  }

  // ---------- events ----------
  const tabs = Object.keys(TABS);
  for (const key of tabs) {
    $('tab-' + key).addEventListener('click', () => { tab = key; renderTab(); });
    $('tab-' + key).addEventListener('keydown', event => {
      const step = {ArrowRight: 1, ArrowLeft: -1}[event.key];
      if (!step) return;
      event.preventDefault();
      tab = tabs[(tabs.indexOf(key) + step + tabs.length) % tabs.length];
      renderTab();
      $('tab-' + tab).focus?.();
    });
  }
  $('rows-year').addEventListener('click', () => { rows = 'year'; renderTab(); });
  $('rows-month').addEventListener('click', () => { rows = 'month'; renderTab(); });
  $('marketSeries').addEventListener('change', () => { marketKey = $('marketSeries').value; renderTab(); });
  $('show-1').addEventListener('click', () => { view = 'pinned'; renderSummary(); });
  $('show-2').addEventListener('click', () => { view = 'current'; renderSummary(); });
  $('show-both').addEventListener('click', () => { view = 'both'; renderSummary(); });
  $('pinScenario').addEventListener('click', () => {
    if (data.pinned) { store(win, {pinned: undefined}); view = 'current'; $('actionStatus').textContent = 'Scenario unpinned. Your next calculation will replace it.'; }
    else { store(win, {pinned: data.result}); $('actionStatus').textContent = 'Scenario pinned. Change your inputs on Compare and select Compare to add Scenario 2.'; }
    data = load(win);
    renderSummary();
  });

  const save = (name, blob) => {
    const url = URL.createObjectURL(blob), a = doc.createElement('a');
    a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url);
  };
  const pdf = async () => {
    const r = view === 'both' ? data.result : selected();
    $('reportStatus').textContent = 'Preparing your report…';
    $('reportStatus').className = 'status busy';
    try {
      save('MarketMirror-report.pdf', await fetchFile('/api/report.pdf', r.scenario));
      $('reportStatus').textContent = 'Report downloaded.';
      $('reportStatus').className = 'status';
    } catch (err) { $('reportStatus').textContent = err.message; $('reportStatus').className = 'status'; }
  };
  $('downloadReport').addEventListener('click', pdf);
  $('previewDownload').addEventListener('click', pdf);
  $('previewReport').addEventListener('click', () => { $('previewBody').innerHTML = reportPreview(view === 'both' ? data.result : selected()); open($('previewDialog')); });
  $('exportData').addEventListener('click', () => {
    save('MarketMirror-monthly.csv', new Blob([exportCSV(view === 'both' ? data.result : selected())], {type: 'text/csv'}));
    $('reportStatus').textContent = 'Spreadsheet file downloaded.';
  });

  // Optional survey after the results have been viewed; Skip records nothing.
  $('survey').hidden = !!data.surveyDone;
  const finish = message => { store(win, {surveyDone: true}); $('survey').hidden = true; $('feedbackStatus').textContent = message; };
  $('skipSurvey').addEventListener('click', () => finish(''));
  $('feedback').addEventListener('submit', async event => {
    event.preventDefault();
    try { await api('/api/feedback', {answer: $('answer').value}); finish('Thank you. Your response was recorded.'); }
    catch (err) { $('feedbackStatus').textContent = err.message; }
  });

  $('report').hidden = false;
  renderSummary();
  return true;
}

if (typeof document !== 'undefined') { initShell(globalThis); initializeResults(globalThis); }
