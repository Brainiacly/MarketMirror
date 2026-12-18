// /js/pages/compare.mjs — Compare page (UI design: Comparison Form, Financial Assumptions, Input Validation,
// Executing a Comparison, Comparison Results, Scenario Retention).
import {initTabs} from '../components/tabs.mjs';
import {request} from '../core/api.mjs';
import {attachMoney, moneyNumber, formatMoney, refreshMoney} from '../core/money.mjs';
import {load, store, clear} from '../core/session.mjs';
import {esc} from '../core/html.mjs';
import {monthName, displayDates} from '../core/format.mjs';
import {confirmBox, initShell} from '../components/shell.mjs';
import {context, metrics, notices, EXPLANATION} from '../components/views.mjs';

const PERCENT = ['closing', 'selling', 'tax', 'maintenance'];
const MONEY = ['price_override', 'rent_override', 'insurance', 'renter_insurance'];
// Form field -> key in the filled-in (system) values from /api/defaults.
const FILLED = {price_override: 'home', rate_override: 'rate', rent_override: 'rent', closing: 'closing', selling: 'selling',
  tax: 'tax', maintenance: 'maintenance', insurance: 'insurance', renter_insurance: 'renter_insurance'};
const ASSUMPTIONS = Object.keys(FILLED);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const LOAN_NOTES = {
  conventional: 'Needs at least 3% down. Mortgage insurance is added with less than 20% down.',
  fha: 'Needs at least 3.5% down. Adds an upfront fee and yearly mortgage insurance.',
  va: 'For eligible service members and veterans. No down payment is required; a funding fee is added. Eligibility is not checked.'};
export const TERM_NOTES = {'30': 'Lower monthly payments; more interest over the life of the loan.', '15': 'Higher monthly payments; less interest over the life of the loan.'};
const DEFAULT_CASH = '80,000';
export function round(value, digits = 2) { return Math.round(value * 10 ** digits) / 10 ** digits; }
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const periodText = months => [Math.floor(months / 12) && plural(Math.floor(months / 12), 'year'), months % 12 && plural(months % 12, 'month')].filter(Boolean).join(' and ') || '0 months';

export async function initialize(env, api = request) {
  const {document: doc, window: win} = env;
  const $ = id => doc.getElementById(id);
  const form = $('scenario');
  const f = form.elements;
  let options = {};          // city -> tier -> term -> {YYYY-MM: most months supported}
  let filled = {};           // system values, for Reset field and the System value / Your value labels
  let busy = false;
  const say = (text, kind = '') => { $('status').textContent = text; $('status').className = 'status ' + kind; };

  for (const name of ['cash', ...MONEY]) attachMoney(f[name]);

  // ---------- supported dates (constraint-based: only supported combinations are offered) ----------
  const limits = () => options?.[f.city.value]?.[f.price_tier.value]?.[f.term.value] || {};
  // FR-IN-01: a starting year and an investment period in whole years. Each year starts at its earliest month with data.
  const firstMonth = year => Object.keys(limits()).sort().find(m => m.startsWith(`${year}-`));
  const startKey = () => firstMonth($('startYear').value) || '';
  const duration = () => Number($('periodYears').value) * 12;
  function fill(select, values, label, chosen) {
    select.innerHTML = values.map(v => `<option value="${esc(v)}">${esc(label(v))}</option>`).join('');
    if (values.map(String).includes(String(chosen))) select.value = String(chosen);
    else if (values.length) select.value = String(values[0]);
    select.disabled = values.length === 0;
  }
  function updateDates(preferStart, preferMonths, explain = true) {
    const all = limits();
    const years = [...new Set(Object.keys(all).sort().map(m => Number(m.slice(0, 4))))].filter(y => all[firstMonth(y)] >= 12);
    $('msg-period').textContent = '';
    if (!years.length) {
      for (const id of ['startYear', 'periodYears']) fill($(id), [], String);
      $('dateAvailability').textContent = 'No comparison years are available for these choices. Try another loan term or price level.';
      return refreshButtons();
    }
    const wantedYear = preferStart && years.includes(Number(preferStart.slice(0, 4))) ? Number(preferStart.slice(0, 4))
      : years.includes(Number($('startYear').value)) ? Number($('startYear').value) : (years.includes(2016) ? 2016 : years[0]);
    fill($('startYear'), years, String, wantedYear);
    const maxYears = Math.floor(all[startKey()] / 12);
    const asked = Math.round((preferMonths || duration() || 120) / 12);
    fill($('periodYears'), Array.from({length: maxYears}, (_, i) => i + 1), v => plural(v, 'year'), Math.min(maxYears, Math.max(1, asked)));
    // Explain when the earlier choice is no longer available (UI design: Comparison Form; FR-MISS-02).
    if (explain && asked > maxYears) $('msg-period').textContent = `Changed to ${plural(maxYears, 'year')}: a comparison starting in ${$('startYear').value} can run at most ${plural(maxYears, 'year')} with the available data.`;
    const stays = Number($('periodYears').value), stay = f.years_in_home.value;
    fill(f.years_in_home, ['', ...Array.from({length: Math.max(0, stays - 1)}, (_, i) => i + 1)], v => v === '' ? 'Whole period' : plural(v, 'year'), stay);
    f.years_in_home.disabled = false;
    $('dateAvailability').textContent = `Starting years ${years[0]} to ${years.at(-1)} have data. Starting in ${$('startYear').value}, the investment period can be up to ${plural(maxYears, 'year')}.`;
    refreshButtons();
  }

  // ---------- system values and user values ----------
  const shown = name => {
    const v = filled[FILLED[name]];
    return v === undefined ? '' : String(PERCENT.includes(name) ? round(v * 100, 4) : MONEY.includes(name) ? Math.round(v) : round(v, 2));
  };
  const numberOf = name => MONEY.includes(name) ? moneyNumber(f[name].value) : Number(f[name].value);
  function isUser(name) {
    const raw = f[name].value;
    if (raw === '' || filled[FILLED[name]] === undefined) return false;
    let value = numberOf(name);
    if (PERCENT.includes(name)) value = value / 100;
    // Values shown rounded (whole dollars, rates to 0.01) still count as system values.
    const tolerance = MONEY.includes(name) ? 0.5 : name === 'rate_override' ? 0.005 : 1e-7;
    return !(Math.abs(value - filled[FILLED[name]]) <= tolerance);
  }
  function markSources() {
    for (const name of ASSUMPTIONS) {
      const user = isUser(name);
      $('src-' + name).textContent = user ? 'Your value' : 'System value';
      $('src-' + name).className = 'source' + (user ? ' user' : '');
      doc.querySelector(`[data-reset="${name}"]`).disabled = !user;
    }
  }
  function showFilled(names = ASSUMPTIONS) {
    for (const name of names) {
      f[name].value = shown(name);
      refreshMoney(f[name]);
      validate(name);
    }
    markSources();
  }
  async function loadDefaults() {
    if (!Object.keys(limits()).length) return;
    try {
      const d = await api('/api/defaults', payload(true));
      const user = Object.fromEntries(ASSUMPTIONS.filter(isUser).map(n => [n, f[n].value]));
      filled = {home: d.home, rate: d.rate, rent: d.rent, closing: d.closing, selling: d.selling, tax: d.tax, maintenance: d.maintenance, insurance: d.insurance, renter_insurance: d.renter_insurance};
      showFilled(ASSUMPTIONS.filter(n => !(n in user)));
      $('filledNote').textContent = `System values are for ${monthName(startKey())}. Change any value you know; Reset field restores the system value.`;
    } catch (err) { say(err.message, 'error'); }
  }

  // ---------- validation near each field ----------
  function validate(name) {
    const field = f[name];
    if (!field || field.tagName === 'SELECT') return true;
    let message = '';
    const raw = field.value.trim();
    if (name === 'cash') {
      if (raw === '') message = 'Enter your total available cash.';
      else if (!Number.isFinite(moneyNumber(raw))) message = 'Enter a dollar amount, such as 80,000.';
    } else if (raw !== '') {
      const value = numberOf(name), min = Number(field.min || 0), max = Number(field.max || 100000000);
      if (!Number.isFinite(value)) message = 'Enter a number.';
      else if (value < min || value > max) message = `Enter a value from ${min} to ${max}.`;
    }
    const msg = $('msg-' + name);
    if (message) { msg.textContent = message; msg.className = 'field-msg error'; field.setAttribute('aria-invalid', 'true'); }
    else {
      field.removeAttribute('aria-invalid');
      if (msg.classList.contains('error')) { msg.textContent = name === 'cash' ? 'Include money for closing costs.' : ''; msg.className = 'field-msg'; }
    }
    return !message;
  }
  const allValid = () => ['cash', ...ASSUMPTIONS].map(validate).every(Boolean);

  function payload(defaultsOnly = false) {
    const body = {city: f.city.value, year: Number($('startYear').value), start_month: Number(startKey().slice(5)),
      duration_months: duration(), years: duration() / 12, cash: moneyNumber(f.cash.value),
      loan: f.loan.value, term: Number(f.term.value), price_tier: f.price_tier.value};
    if (defaultsOnly) return body;
    if (f.years_in_home.value) body.years_in_home = Number(f.years_in_home.value);
    // Only the values the user changed are sent, so the results label them User-entered.
    for (const name of ASSUMPTIONS) {
      if (!isUser(name)) continue;
      const value = numberOf(name);
      body[name] = PERCENT.includes(name) ? round(value / 100, 6) : value;
    }
    return body;
  }

  function refreshButtons() {
    const ready = Object.keys(limits()).length > 0 && !$('startYear').disabled;
    $('calculate').disabled = busy || !ready;
    $('calculate').title = ready ? '' : 'Choose a supported starting year first.';
  }
  function notes() {
    $('msg-loan').textContent = LOAN_NOTES[f.loan.value];
    $('msg-term').textContent = TERM_NOTES[f.term.value];
  }

  // ---------- results summary on this page ----------
  function save(extra = {}) {
    const inputs = Object.fromEntries([...f].filter(e => e.name).map(e => [e.name, e.value]));
    store(win, {inputs, start: startKey(), months: duration(), filled, ...extra});
  }
  function renderSummary() {
    const data = load(win), r = data.result;
    $('summary').hidden = !r;
    if (!r) return;
    $('summaryContext').textContent = context(r);
    $('headline').textContent = r.summary;
    $('metrics').innerHTML = metrics(r);
    $('notices').innerHTML = notices(r);
    $('explanation').textContent = EXPLANATION;
    const pinnedHere = data.pinned && data.pinned.id === r.id;
    $('pinnedBadge').hidden = !pinnedHere;
    const pin = $('pinScenario');
    if (data.pinned && !pinnedHere) { pin.textContent = 'Unpin scenario 1'; $('pinStatus').textContent = 'Scenario 1 is pinned. View detailed results to see both scenarios or compare them side by side.'; }
    else if (pinnedHere) { pin.textContent = 'Unpin scenario'; $('pinStatus').textContent = 'This scenario is pinned. Change your inputs and select Compare to create a second scenario.'; }
    else { pin.textContent = 'Pin scenario'; $('pinStatus').textContent = ''; }
  }
  function markStale() { if (load(win).result) $('stale').hidden = false; }

  // ---------- events ----------
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    if (!allValid()) {
      say('Some values need attention. Check the messages under the highlighted fields.', 'error');
      const bad = doc.querySelector?.('#scenario [aria-invalid=true]');
      const panel = bad?.closest?.('[role=tabpanel]');
      if (panel) { openAssumptions(true); showCategory(panel.id); }
      bad?.focus?.();
      return;
    }
    busy = true; refreshButtons();
    $('retry').hidden = true;
    $('calculate').textContent = 'Processing…';
    form.setAttribute('aria-busy', 'true');
    say('Processing your comparison. This usually takes a few seconds.', 'busy');
    try {
      const body = payload();
      const check = await api('/api/cash-check', body).catch(() => undefined);
      if (check?.blocked) {
        $('msg-cash').textContent = check.blocked; $('msg-cash').className = 'field-msg error'; f.cash.setAttribute('aria-invalid', 'true');
        say('This comparison cannot be calculated. Increase your available cash or choose a lower home price.', 'error');
        return;
      }
      if (check?.warning && !(await confirmBox(doc, {title: 'Low available cash', message: check.warning, action: 'Compare anyway'}))) {
        say('Not calculated. Change your inputs, or select Compare again.');
        return;
      }
      const result = await api('/api/compare', body);
      result.id = `${Date.now()}`;
      save({result});
      $('stale').hidden = true;
      renderSummary();
      say('Comparison complete. Your results are below.', 'success');
      for (const link of doc.querySelectorAll('[data-results-link]')) link.hidden = false;
      $('summary').focus?.();
      $('summary').scrollIntoView?.({behavior: 'smooth', block: 'start'});
    } catch (err) {
      say(`${err.message} Your inputs are still here.`, 'error');
      $('retry').hidden = false;
    } finally {
      busy = false;
      $('calculate').textContent = 'Compare';
      form.removeAttribute('aria-busy');
      refreshButtons();
    }
  });
  $('retry').addEventListener('click', () => form.requestSubmit ? form.requestSubmit() : form.dispatchEvent?.(new env.window.Event('submit')));
  for (const button of doc.querySelectorAll('[data-reset]')) {
    button.addEventListener('click', () => { const name = button.dataset.reset; showFilled([name]); save(); markStale(); say(`${$('f-' + name).labels?.[0]?.textContent ?? 'The field'} reset to its system value.`); });
  }
  $('resetAll').addEventListener('click', async () => {
    const changed = ASSUMPTIONS.filter(isUser).length + (f.cash.value !== DEFAULT_CASH ? 1 : 0);
    if (changed && !(await confirmBox(doc, {title: 'Reset all values?', message: `This restores the form to its starting state and removes ${plural(changed, 'value')} you entered. Your results and pinned scenario are kept.`, action: 'Reset all', danger: true}))) return;
    f.cash.value = DEFAULT_CASH; f.loan.value = 'conventional'; f.term.value = '30'; f.price_tier.value = 'middle'; f.years_in_home.value = '';
    refreshMoney(f.cash); validate('cash'); notes();
    updateDates('2016-01', 120, false);
    await loadDefaults();
    showFilled();
    save(); markStale();
    say('All values were reset.');
  });
  $('pinScenario').addEventListener('click', () => {
    const data = load(win);
    if (data.pinned) { store(win, {pinned: undefined}); renderSummary(); say('Scenario unpinned. The next calculation will replace it.'); return; }
    store(win, {pinned: data.result});
    renderSummary();
    say('Scenario pinned for this session.');
  });
  // ---------- assumptions: hidden until asked for, one category at a time ----------
  const showCategory = $('categoryTabs') ? initTabs(doc, $('categoryTabs')) : () => {};
  const openAssumptions = open => {
    $('assumptions').hidden = !open;
    $('assumptionsToggle').setAttribute('aria-expanded', String(open));
    $('assumptionsToggle').textContent = open ? 'Hide assumptions' : 'Assumptions';
    store(win, {assumptionsOpen: open});
  };
  $('assumptionsToggle').addEventListener('click', () => {
    const open = $('assumptions').hidden;
    openAssumptions(open);
    if (open) $('assumptions').scrollIntoView?.({behavior: 'smooth', block: 'start'});
  });
  $('dismissDisclaimer').addEventListener('click', () => { $('disclaimer').hidden = true; store(win, {disclaimerDismissed: true}); });
  for (const name of ['city', 'price_tier', 'term']) f[name].addEventListener('change', async () => { notes(); updateDates(startKey(), duration()); save(); markStale(); await loadDefaults(); save(); });
  f.loan.addEventListener('change', () => { notes(); save(); markStale(); });
  $('startYear').addEventListener('change', async () => { updateDates(startKey(), duration()); save(); markStale(); await loadDefaults(); save(); });
  $('periodYears').addEventListener('change', () => { updateDates(startKey(), duration()); save(); markStale(); });
  form.addEventListener('input', event => { const name = event.target?.name; if (name) validate(name); markSources(); save(); markStale(); });

  // ---------- start ----------
  const params = new URLSearchParams(env.location?.search || '');
  if (params.get('expired')) { clear(win); $('expiredNotice').hidden = false; }
  const saved = load(win);
  if (saved.disclaimerDismissed) $('disclaimer').hidden = true;
  if (saved.assumptionsOpen) openAssumptions(true);
  notes();
  try {
    const data = await api('/api/data');
    options = data.comparison_month_options || {};
    const upcoming = data.maintenance || [];
    $('maintenanceNotice').hidden = !upcoming.length;
    $('maintenanceNotice').innerHTML = upcoming.map(n => `<p><strong>${n.active ? 'Maintenance in progress' : 'Scheduled maintenance'}:</strong> ${esc(displayDates(n.starts_at))} to ${esc(displayDates(n.ends_at))} (UTC). ${esc(n.message)}</p>`).join('');
    for (const [name, value] of Object.entries(saved.inputs || {})) if (f[name] && name !== 'years_in_home') f[name].value = value;
    refreshMoney(f.cash); notes();
    updateDates(saved.start, saved.months, !!saved.months);
    if (saved.inputs?.years_in_home !== undefined) f.years_in_home.value = saved.inputs.years_in_home;
    if (saved.filled && Object.keys(saved.filled).length) { filled = saved.filled; markSources(); }
    else await loadDefaults();
    renderSummary();
    if (!Object.keys(limits()).length) say('Comparison data is not available yet. Please check back later.', 'error');
    else say(saved.result ? 'Your inputs and results from this session are shown.' : 'Ready. Enter your details and select Compare.');
  } catch (err) {
    say(err.message, 'error');
    $('dateAvailability').textContent = 'Dates could not be loaded. Refresh the page to try again.';
  }
}
export {formatMoney};

if (typeof document !== 'undefined') { initShell(globalThis); initialize(globalThis); }
