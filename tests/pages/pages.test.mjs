// /tests/pages/pages.test.mjs — page scripts (Learn, Status, Model & data, Help, the shared shell)
// and the page template every public page follows. Full page flows run in a browser in the backend suite.
import test from '../select-test.mjs';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, existsSync} from 'node:fs';
import {renderLearn, openTerm, initializeLearn} from '../../js/pages/learn.mjs';
import {renderStatus} from '../../js/pages/status.mjs';
import {initializeModel} from '../../js/pages/model.mjs';
import {initializeHelp} from '../../js/pages/help.mjs';
import {initShell} from '../../js/components/shell.mjs';
import {round, LOAN_NOTES, TERM_NOTES} from '../../js/pages/compare.mjs';
import {TABS, withTotals, exportCSV, marketValue, marketKind} from '../../js/pages/results.mjs';
import {TERMS} from '../../js/core/terms.mjs';
import {load, store, WARNING, TIMEOUT} from '../../js/core/session.mjs';
import {FakeElement, fakeDocument} from '../fake-dom.mjs';
import {result, memoryWindow} from '../fixtures.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = name => readFileSync(new URL(name, ROOT), 'utf8');
const PAGES = {'index.html': 'Home', 'compare.html': 'Compare', 'results.html': 'Results', 'learn.html': 'Learn', 'model.html': 'Model &amp; data', 'help.html': 'Help', 'status.html': 'Status'};

test('only the pages in the UI design are published, organized into folders', () => {
  assert.deepEqual(readdirSync(ROOT).filter(n => n.endsWith('.html')).sort(), Object.keys(PAGES).sort());
  for (const folder of ['css', 'js/core', 'js/components', 'js/pages', 'assets']) assert.ok(existsSync(new URL(folder, ROOT)), folder);
  for (const old of ['style.css', 'ui.mjs', 'problem.html', 'data.html', 'calculations.html', 'brand.svg']) assert.equal(existsSync(new URL(old, ROOT)), false, old);
});

test('every page uses the same frame: header, menu, navigation, scrolling content and footer', () => {
  const frame = html => html.replace(/^<!-- [^>]+ -->\n/, '').replace(/<title>.*<\/title>/, '').replace(/<script type="module" src="[^"]+"><\/script>/, '')
    .replace(/ aria-current="page"/, '').replace(/<div class="content">[^]*<\/div>\n<\/main>/, '')
    .replace(/<h1 class="page-title">[^<]*<\/h1>\n/, '').replace(/<div class="notice-strip"[^]*?<\/div>\n/, '');
  const first = frame(read('index.html'));
  for (const [page, label] of Object.entries(PAGES)) {
    const html = read(page);
    assert.equal(frame(html), first, `${page} frame differs`);
    assert.match(html, new RegExp(`<a href="${page}"[^>]* aria-current="page">${label}</a>`), page);
    assert.equal((html.match(/aria-current="page"/g) || []).length, 1, page);
    assert.match(html, /<script type="module" src="js\/pages\/\w+\.mjs(?:\?[^\"]+)?"><\/script>/);
    assert.doesNotMatch(html, /style="/, `${page} has inline styles`);
  }
  assert.match(first, /<a href="results.html" data-results-link hidden>Results<\/a>/);
  assert.match(first, /<img src="assets\/market-mirror.svg" alt="" width="40" height="40">/);
  assert.match(first, /<button class="menu-button" id="menuButton" type="button" aria-expanded="false" aria-controls="siteNav">Menu<\/button>/);
  assert.match(first, /<main id="main" class="frame" tabindex="-1">/);
  assert.match(first, /<footer class="site-footer">[^]*data-admin-link[^]*<\/footer>/);
  assert.match(first, /href="css\/main\.css/);
});

test('buttons share one style: primary, secondary or danger', () => {
  for (const page of Object.keys(PAGES)) {
    for (const [, cls] of read(page).matchAll(/<(?:button|a) class="(btn[^"]*)"/g)) assert.match(cls, /^btn btn-(primary|secondary|danger)$/, `${page}: ${cls}`);
  }
  const css = read('css/components/buttons.css');
  assert.match(css, /\.btn \{[^}]*height: var\(--control-h\)/);
  assert.match(read('css/responsive/tablet.css'), /\.btn \{\s*width: auto;\s*min-width: 14rem;/);
  assert.match(read('css/layout/frame.css'), /grid-template-rows: auto 1fr auto/);
});

test('Learn: search, organize and open a topic from the address', () => {
  const doc = fakeDocument(['learnCount', 'learnList', 'learnSearch', 'learnOrganize', 'learnForm']);
  assert.equal(renderLearn(doc), TERMS.length);
  assert.match(doc.els.learnList.innerHTML, /<details class="term" id="how-it-works">/);
  assert.equal(doc.els.learnCount.textContent, `${TERMS.length} topics.`);
  renderLearn(doc, 'equity', 'stage');
  assert.match(doc.els.learnCount.textContent, /of 22 topics match “equity”/);
  assert.match(doc.els.learnList.innerHTML, /Reading your results/);
  assert.equal(renderLearn(doc, 'qqqq'), 0);
  assert.match(doc.els.learnList.innerHTML, /No topics match/);
  const details = new FakeElement('equity', 'details');
  const finder = {getElementById: id => id === 'equity' ? details : id === 'x' ? new FakeElement('x') : null};
  assert.equal(openTerm(finder, '#equity'), true);
  assert.equal(details.open, true);
  assert.equal(openTerm(finder, '#x'), false);
  assert.equal(openTerm(finder, ''), false);
  const handlers = {};
  const env = {document: doc, location: {hash: '#nothing'}, window: {addEventListener: (n, fn) => { handlers[n] = fn; }}};
  initializeLearn(env);
  doc.els.learnSearch.value = 'rent';
  doc.els.learnSearch.fire('input');
  assert.match(doc.els.learnCount.textContent, /match “rent”/);
  doc.els.learnOrganize.value = 'stage'; doc.els.learnOrganize.fire('change');
  assert.equal(doc.els.learnForm.fire('submit') instanceof Promise, true);
  env.location.hash = '#equity'; handlers.hashchange();
  assert.equal(doc.els.learnSearch.value, '');
});

test('Status shows availability, maintenance, data and the model', async () => {
  const doc = fakeDocument(['pageStatus', 'maintenance', 'updated', 'sources', 'model']);
  const overview = {maintenance: [], updated: '2026-12-01T03:00:00', model: null, sources: [{name: 'Rent', provider: 'Zillow', latest: '2026-10', downloaded: '2026-12-01'}]};
  await renderStatus(doc, async path => path === '/api/health' ? {} : overview);
  assert.equal(doc.els.pageStatus.textContent, 'Market Mirror is running.');
  assert.equal(doc.els.pageStatus.className, 'message success');
  assert.equal(doc.els.updated.textContent, 'Data last published December 1, 2026.');
  assert.match(doc.els.sources.innerHTML, /October 2026/);
  assert.match(doc.els.model.innerHTML, /No forecasting model/);
  await renderStatus(doc, async path => path === '/api/health' ? {} : {...overview, updated: null});
  assert.equal(doc.els.updated.textContent, 'Data has not been published yet.');
  await renderStatus(doc, async () => { throw new Error('Could not reach Market Mirror.'); });
  assert.equal(doc.els.pageStatus.className, 'message error');
});

test('Model & data loads sources and the model, and still reads well offline', async () => {
  const ids = ['modelTabs', 'sourceTable', 'modelInfo'];
  const doc = fakeDocument(ids);
  doc.els.modelTabs.querySelectorAll = () => [];
  const handlers = {};
  await initializeModel({document: doc, location: {hash: ''}, window: {addEventListener: (n, fn) => { handlers[n] = fn; }}}, async () => ({sources: [{name: 'Rent', provider: 'Zillow'}], model: null}));
  handlers.hashchange && (handlers.hashchange.call(null), true);
  assert.match(doc.els.sourceTable.innerHTML, /Rent/);
  await initializeModel({document: doc}, async () => { throw new Error('Offline <x>'); });
  assert.match(doc.els.modelInfo.innerHTML, /Offline x The descriptions/);
});

test('Help: problem reports need a description, can be cancelled, and are acknowledged', async () => {
  const doc = fakeDocument(['helpTabs', 'problem', 'problemStatus', 'submitProblem', 'cancelProblem', 'howto', 'report']);
  const tabs = ['howto', 'report'].map(id => { const t = new FakeElement('tab-' + id); t.attributes['aria-controls'] = id; return t; });
  doc.els.helpTabs.querySelectorAll = () => tabs;
  const form = doc.els.problem;
  form.elements = {message: new FakeElement('m'), category: new FakeElement('c')};
  form.elements.category.value = 'data';
  const sent = [];
  let fail = false;
  const handlers = {}, location = {hash: '#report'};
  initializeHelp({document: doc, location, window: {addEventListener: (n, fn) => { handlers[n] = fn; }}}, async (path, body) => { if (fail) throw new Error('Try later.'); sent.push([path, body]); return {}; });
  assert.equal(doc.els.howto.hidden, true);
  await form.fire('submit');
  assert.match(doc.els.problemStatus.textContent, /Describe the problem/);
  assert.equal(form.elements.message.attributes['aria-invalid'], 'true');
  form.elements.message.value = '  The chart is blank. ';
  await form.fire('submit');
  assert.deepEqual(sent, [['/api/problem', {category: 'data', message: 'The chart is blank.'}]]);
  assert.match(doc.els.problemStatus.textContent, /Your report was received/);
  assert.equal(doc.els.problemStatus.className, 'message success');
  form.elements.message.value = 'again'; fail = true;
  await form.fire('submit');
  assert.match(doc.els.problemStatus.textContent, /Try later. Your description is still here/);
  assert.equal(doc.els.submitProblem.disabled, false);
  await doc.els.cancelProblem.fire('click');
  assert.equal(doc.els.howto.hidden, false);
  location.hash = '#report'; handlers.hashchange();
  assert.equal(doc.els.report.hidden, false);
  assert.equal(doc.els.problemStatus.textContent, '');
});

test('shell: menu, Results link, information controls and session expiration', () => {
  const doc = fakeDocument(['menuButton', 'siteNav', 'infoDialog', 'infoTitle', 'infoText', 'infoLink', 'sessionDialog', 'sessionContinue', 'sessionClear']);
  const link = new FakeElement('results');
  doc.querySelectorAll = () => [link];
  const win = memoryWindow();
  let clock = 1000, tick;
  const visited = [];
  const env = {document: doc, window: win, location: {assign: url => visited.push(url)}};
  const shell = initShell(env, {now: () => clock, every: fn => { tick = fn; }});
  assert.equal(link.hidden, true);
  store(win, {result: result()});
  shell.refreshResultsLink();
  assert.equal(link.hidden, false);
  doc.els.menuButton.attributes['aria-expanded'] = 'false';
  doc.els.menuButton.fire('click');
  assert.equal(doc.els.menuButton.attributes['aria-expanded'], 'true');
  assert.equal(doc.els.siteNav.classList.contains('open'), true);
  for (const fn of doc.listeners.keydown) fn({key: 'Escape'});
  assert.equal(doc.els.menuButton.attributes['aria-expanded'], 'false');
  const button = {dataset: {term: 'rent'}, closest: sel => sel === '[data-term]' ? button : null};
  let prevented = false;
  for (const fn of doc.listeners.click) fn({target: button, preventDefault: () => { prevented = true; }});
  assert.equal(prevented, true);
  assert.equal(doc.els.infoTitle.textContent, 'Rent and renters insurance');
  const closer = {closest: sel => sel === '[data-close]' ? closer : doc.els.infoDialog};
  for (const fn of doc.listeners.click) fn({target: closer, preventDefault() {}});
  assert.equal(doc.els.infoDialog.attributes.open, undefined);
  clock += WARNING; tick();
  assert.equal(doc.els.sessionDialog.attributes.open, '');
  doc.els.sessionContinue.fire('click');
  assert.equal(doc.els.sessionDialog.attributes.open, undefined);
  clock += 20000; for (const fn of doc.listeners.input) fn();
  clock += TIMEOUT; tick();
  assert.deepEqual(visited, ['compare.html?expired=1']);
  assert.equal(load(win).result, undefined);
  store(win, {result: result()});
  doc.els.sessionClear.fire('click');
  assert.equal(load(win).result, undefined);
  assert.equal(visited.at(-1), 'compare.html');
});

test('Compare helpers explain loan choices and round shown values', () => {
  assert.equal(round(1.23456, 3), 1.235);
  assert.match(LOAN_NOTES.va, /Eligibility is not checked/);
  assert.deepEqual(Object.keys(LOAN_NOTES), ['conventional', 'fha', 'va']);
  assert.deepEqual(Object.keys(TERM_NOTES).sort(), ['15', '30']);
});

test('Results tabs: every tab has a graph and table drawn from the monthly values', () => {
  const r = result(), rows = withTotals(r.monthly);
  assert.equal(rows[1].owner_total, 6000);
  assert.equal(rows[1].rent_total, 2500 + 2501);
  assert.deepEqual(Object.keys(TABS), ['overview', 'housing', 'investments', 'equity', 'market']);
  for (const [key, spec] of Object.entries(TABS)) {
    if (key === 'market') continue;
    assert.ok(spec.series.length >= 2 && spec.columns.length >= 3, key);
    for (const [, get] of spec.columns) assert.notEqual(get(rows[3]), undefined);
  }
  const invested = TABS.housing.columns.at(-1)[1];
  assert.match(invested({owner_cost: 3, rent_cost: 1}), /by renter/);
  assert.match(invested({owner_cost: 1, rent_cost: 3}), /by owner/);
  assert.equal(invested({owner_cost: 1, rent_cost: 1}), '—');
  assert.equal(marketValue(rows[3], 'home'), 500003);
  assert.equal(marketKind(rows[3], 'home'), 'Estimated');
  assert.equal(marketKind({month_data_type: 'Forecast'}, 'rent'), 'Forecast');
  assert.equal(marketKind({}, 'rent'), 'Historical');
  const csv = exportCSV(r).split('\n');
  assert.equal(csv[0], "Month,Data type,Buying wealth,Renting wealth,Home value,Loan owed,Home equity,Buyer's investments,Owning cost,Renting cost,Stock return");
  assert.equal(csv.length, 26);
  assert.match(csv[1], /^2020-01,Historical,1000,1000,500000,400000,100000,0,3000,2500,0.01$/);
  assert.equal(exportCSV({monthly: [{month: 'a,"b"'}]}).split('\n')[1].startsWith('"a,""b"""'), true);
  assert.equal(exportCSV({}).split('\n').length, 1);
});

test('Week 1 visual stylesheet is the public entry point and Home is first', () => {
  assert.match(read('css/main.css'), /@import url\("base\/variables.css"\)/);
  for (const page of Object.keys(PAGES)) {
    const html = read(page);
    assert.match(html, /<body class="site">/);
    assert.match(html, /<nav id="siteNav"[^>]*>\s*<a href="index.html"/);
    assert.doesNotMatch(html, /prototype-banner|data-week=/);
  }
});


test('comparison requires a separate assumptions step before calculating', () => {
  const html = read('compare.html');
  const at = id => html.indexOf(`id="${id}"`);
  assert.ok(at('requiredHeading') < at('assumptionsToggle') && at('assumptionsToggle') < at('assumptionsHeading'));
  assert.ok(at('assumptionsHeading') < at('calculate') && at('calculate') < at('summary'));
  assert.match(html, /id="assumptionsToggle"[^>]*>Continue to assumptions/);
  assert.match(html, /id="assumptions"[^>]* hidden>/);
  assert.match(html, /id="summary"[^>]* hidden>/);
  assert.match(html, /id="backDetails"/);
  assert.match(html, /id="editAssumptions"/);
});
