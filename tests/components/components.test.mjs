// /tests/components/components.test.mjs — graphs, result views, public overview, tabs, dialogs and the admin link.
import test from '../select-test.mjs';
import assert from 'node:assert/strict';
import {lineChart, legend, attachReadout, scale, xAt, indexAt, makeBox, BOX} from '../../js/components/chart.mjs';
import {context, metrics, notices, sideBySide, costFacts, sourceList, assumptions, yearlyTable, reportPreview, EXPLANATION} from '../../js/components/views.mjs';
import {sourcesTable, modelSummary, maintenanceList} from '../../js/components/overview.mjs';
import {initTabs} from '../../js/components/tabs.mjs';
import {confirmBox, showTerm, open, close} from '../../js/components/shell.mjs';
import {adminURL} from '../../js/components/admin-link.mjs';
import {FakeElement, fakeDocument} from '../fake-dom.mjs';
import {result} from '../fixtures.mjs';

test('graphs mark historical, forecast and estimated values differently', () => {
  const months = ['2020-01', '2020-02', '2020-03', '2020-04', '2020-05'];
  const svg = lineChart({months, series: [{name: 'Buying', values: [1, 2, 3, 4, 5], color: '#00f'}, {name: 'Renting', values: [2, 2, 2, 2, 2], color: '#0a0'}],
    kinds: ['Historical', 'Estimated', 'Historical', 'Forecast', 'Forecast'], range: {low: [, , , 3, 4], high: [, , , 5, 6]}, format: v => `$${v}`, title: 'Value <test>', width: 360});
  assert.match(svg, /^<svg viewBox="0 0 360 260" data-width="360" role="img" tabindex="0" aria-label="Value &lt;test&gt;/);
  assert.equal((svg.match(/data-role="historical"/g) || []).length, 2);
  assert.equal((svg.match(/data-role="forecast"/g) || []).length, 2);
  assert.equal((svg.match(/data-role="estimated"/g) || []).length, 2);
  assert.equal((svg.match(/data-role="range"/g) || []).length, 1);
  assert.match(svg, />Buying<\/text>/);
  assert.match(svg, />Forecast<\/text>/);
  const plain = lineChart({months: ['2020-01'], series: [{name: 'A', values: [5], color: '#000'}], title: 't'});
  assert.doesNotMatch(plain, /forecast|range|estimated/);
  assert.doesNotMatch(lineChart({months, series: [{name: 'A', values: [1, 2, 3, 4, 5], color: '#000'}], kinds: ['Historical', 'Forecast'], range: {low: [], high: []}, title: 't'}), /data-role="range"/);
  assert.deepEqual(scale([5, 5]), {lo: 0, hi: 5.3});
  assert.ok(scale([-10, 10]).lo < -10);
  assert.deepEqual(scale([]), {lo: 0, hi: 1.06});
  assert.equal(makeBox(100).width, 340);
  assert.equal(makeBox(2000).width, 720);
  assert.equal(xAt(0, 1), BOX.left + (BOX.width - BOX.left - BOX.right) / 2);
  assert.equal(indexAt(BOX.width, 10), 9);
  assert.equal(indexAt(0, 10), 0);
  assert.match(legend([{name: 'A', color: '#000'}], {forecast: true, estimated: true}), /A<\/li>.*Forecast \(dashed, shaded range\).*Estimated value/);
  assert.doesNotMatch(legend([{name: 'A', color: '#000'}]), /Forecast/);
});

test('selecting a graph point reports that month', () => {
  const svg = new FakeElement('svg');
  const cursor = new FakeElement('cursor');
  svg.attributes['data-width'] = '720';
  svg.querySelector = () => cursor;
  svg.getBoundingClientRect = () => ({left: 0, width: 720});
  const readout = {textContent: ''};
  const show = attachReadout(svg, readout, 5, i => `month ${i}`);
  svg.fire('click', {clientX: BOX.left});
  assert.equal(readout.textContent, 'month 0');
  assert.equal(cursor.attributes.visibility, 'visible');
  svg.fire('keydown', {key: 'ArrowRight'});
  assert.equal(readout.textContent, 'month 1');
  svg.fire('keydown', {key: 'End'}); assert.equal(readout.textContent, 'month 4');
  svg.fire('keydown', {key: 'Home'}); assert.equal(readout.textContent, 'month 0');
  svg.fire('keydown', {key: 'PageUp'}); assert.equal(readout.textContent, 'month 4');
  svg.fire('keydown', {key: 'x'});
  svg.fire('pointermove', {clientX: 720});
  assert.equal(readout.textContent, 'month 4');
  show(-3); assert.equal(readout.textContent, 'month 0');
  assert.equal(attachReadout(null), undefined);
  const bare = new FakeElement('svg');
  bare.getBoundingClientRect = () => ({left: 0, width: 720});
  attachReadout(bare, readout, 2, i => `m${i}`)(1);
  assert.equal(readout.textContent, 'm1');
});

test('result views put the outcome first and keep every disclosure', () => {
  const r = result();
  assert.equal(context(r), 'San Diego, CA · January 2020 to January 2022 · $80,000 available cash · FHA 30-year loan · middle price level');
  assert.equal(context({...r, scenario: {...r.scenario, loan: 'other', price_tier: undefined}}).endsWith('other 30-year loan · middle price level'), true);
  assert.match(metrics(r), /Buying: ending wealth.*\$1,240.*Home equity after selling costs \$106,000 \+ investments \$120.*\$1,288.*Difference.*\$48.*Renting and investing ended ahead/s);
  assert.match(metrics({...r, final: {...r.final, buy: 9, rent: 9}, monthly: [], yearly: [{buy: 9, rent: 9}]}), /Both paths ended even/);
  assert.match(metrics({...r, final: {...r.final, buy: 10, rent: 9}}), /Buying ended ahead/);
  const n = notices(r);
  assert.match(n, /Your starting cash is low/);
  assert.match(n, /1 month use estimated historical values and 4 months use forecasts/);
  assert.equal(notices({warnings: [], coverage_counts: {Historical: 3}}), '');
  assert.match(notices({coverage_counts: {Estimated: 2}}), /2 months use estimated/);
  assert.match(notices({coverage_counts: {Forecast: 1}}), /1 month use forecasts/);
  assert.match(EXPLANATION, /not a recommendation/);
  assert.match(sideBySide(r, {...r, summary: 'B'}), /Scenario 1 \(pinned\).*Scenario 2.*FHA 30-year/s);
  assert.match(sideBySide({...r, scenario: {...r.scenario, loan: 'x', price_tier: ''}}, r), /x 30-year.*middle/s);
  assert.match(costFacts(r), /Loan fee added to the loan<\/dt><dd>\$1,000/);
  assert.doesNotMatch(costFacts({...r, upfront_fee: 0}), /Loan fee/);
  assert.match(sourceList(r), /Zillow Home Value Index.*Zillow Observed Rent Index/s);
  assert.match(sourceList({sources: [{key: 'other', retrieved_at: '2026-01-01'}]}), /other, downloaded January 2026/);
  assert.equal(sourceList({}), '<ul class="plain"></ul>');
  const a = assumptions(r);
  assert.match(a, /Property tax \(yearly\)<\/th><td class="num">1\.50%<\/td><td><span class="tag User-entered">/);
  assert.match(a, /Mortgage rate<\/th><td class="num">6\.50%/);
  assert.match(assumptions({defaults: {rate: .065}, scenario: {}}), /6\.50%.*—/s);
  assert.match(yearlyTable(r), /January 2021.*Renting.*Calculated/s);
  assert.match(yearlyTable({yearly: [{year: 1, month: '2020-01', buy: 2, rent: 1, label: 'x'}, {year: 2, month: '2020-02', buy: 1, rent: 1, label: 'x'}]}), /Buying.*Even/s);
  const preview = reportPreview(r);
  for (const part of ['Inputs and assumptions', 'Upfront costs and financing', 'Value of each path by year', 'Data sources', 'How to read this report', 'educational simulator']) assert.match(preview, new RegExp(part));
});

test('public overview lists sources, maintenance and model accuracy', () => {
  assert.match(sourcesTable([{name: 'Rent', provider: 'Zillow', latest: '2026-10', downloaded: '2026-12-01T00:00'}, {name: 'X', provider: 'Y'}]), /October 2026.*December 1, 2026.*Not available.*Not downloaded/s);
  assert.match(modelSummary(null), /No forecasting model is approved yet/);
  const m = modelSummary({id: 'abcdef123456', trained_at: '2026-12-02T00:00:00', accuracy: [
    {series: 'home', method: 'lstm', error: 3.21, limit: 5}, {series: 'stock', method: 'statistical', error: 2, limit: 4},
    {series: 'rent', method: 'none', error: null, limit: null}, {series: 'cpi', method: 'lstm', error: 1, limit: 1}]});
  assert.match(m, /Approved version abcdef12, trained December 2, 2026/);
  assert.match(m, /LSTM model.*3\.21 %.*5 %/s);
  assert.match(m, /Baseline.*2\.00 percentage points/s);
  assert.match(m, /Not available.*—/s);
  assert.doesNotMatch(m, /cpi/i);
  assert.match(modelSummary({id: 'abcdefgh', accuracy: []}), /on a date not recorded/);
  assert.equal(maintenanceList([]), '<p>No maintenance is scheduled.</p>');
  assert.match(maintenanceList([{active: true, starts_at: '2026-12-14 01:00', ends_at: '2026-12-14 02:00', message: 'Work <now>'}, {active: false, starts_at: 'a', ends_at: 'b', message: ''}]), /In progress.*Work &lt;now&gt;.*Planned/s);
});

test('tabs switch panels by click, arrow keys and address', () => {
  const doc = fakeDocument(['a', 'b']);
  const list = new FakeElement('list');
  const tabs = ['a', 'b'].map(id => { const t = new FakeElement('tab-' + id); t.attributes['aria-controls'] = id; return t; });
  list.querySelectorAll = () => tabs;
  const shown = [];
  const select = initTabs(doc, list, {hash: '#b', onShow: id => shown.push(id)});
  assert.equal(doc.els.a.hidden, true);
  assert.equal(tabs[1].attributes['aria-selected'], 'true');
  tabs[0].fire('click');
  assert.equal(doc.els.b.hidden, true);
  tabs[0].fire('keydown', {key: 'ArrowLeft'});
  assert.equal(tabs[1].focused, true);
  tabs[1].fire('keydown', {key: 'Enter'});
  select('a'); select('zzz');
  assert.deepEqual(shown, ['b', 'a', 'b', 'a']);
  initTabs(fakeDocument(['a', 'b']), list);
});

test('confirmation and information message boxes', async () => {
  const doc = fakeDocument(['confirmDialog', 'confirmTitle', 'confirmText', 'confirmOk', 'confirmCancel', 'infoDialog', 'infoTitle', 'infoText', 'infoLink']);
  const asked = confirmBox(doc, {title: 'Reset all?', message: 'This clears 2 values.', action: 'Reset all', danger: true});
  assert.equal(doc.els.confirmDialog.attributes.open, '');
  assert.equal(doc.els.confirmOk.className, 'btn btn-danger');
  doc.els.confirmOk.onclick();
  assert.equal(await asked, true);
  assert.equal(doc.els.confirmDialog.attributes.open, undefined);
  const second = confirmBox(doc, {title: 'x', message: 'y'});
  assert.equal(doc.els.confirmOk.textContent, 'Continue');
  doc.els.confirmCancel.onclick();
  assert.equal(await second, false);
  const third = confirmBox(doc, {title: 'x', message: 'y'});
  doc.els.confirmDialog.oncancel();
  assert.equal(await third, false);
  assert.equal(showTerm(doc, 'equity'), true);
  assert.equal(doc.els.infoTitle.textContent, 'Home equity');
  assert.equal(doc.els.infoLink.attributes.href, 'learn.html#equity');
  assert.equal(showTerm(doc, 'nope'), false);
  const dialog = {showModal() { this.open = true; }, close() { this.open = false; }};
  open(dialog); assert.equal(dialog.open, true);
  close(dialog); assert.equal(dialog.open, false);
});

test('administrator link points at the private server sign-in', () => {
  assert.equal(adminURL('https://example.test'), 'https://example.test/admin/login');
  assert.equal(adminURL(), 'https://142.44.240.172/admin/login');
});
