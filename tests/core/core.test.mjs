// /tests/core/core.test.mjs — formatting, HTML escaping, API calls, money fields and the session.
import test from '../select-test.mjs';
import assert from 'node:assert/strict';
import {money, compactMoney, percent, monthName, shortMonth, displayDates} from '../../js/core/format.mjs';
import {esc, table, tag} from '../../js/core/html.mjs';
import {request, download} from '../../js/core/api.mjs';
import {attachMoney, formatMoney, moneyNumber, refreshMoney, moneyNames} from '../../js/core/money.mjs';
import {load, store, clear, touch, idleState, KEY, TIMEOUT, WARNING} from '../../js/core/session.mjs';
import {apiURL, API_ORIGIN, STATIC_SITE} from '../../js/core/config.mjs';
import {memoryWindow} from '../fixtures.mjs';

test('numbers and dates are written the same way everywhere', () => {
  assert.equal(money(1234.6), '$1,235');
  assert.equal(money(NaN), '—');
  assert.deepEqual([compactMoney(1500000), compactMoney(12000000), compactMoney(750400), compactMoney(12), compactMoney(Infinity)], ['$1.5M', '$12M', '$750K', '$12', '—']);
  assert.equal(percent(.01234), '1.23%');
  assert.equal(percent(undefined), '—');
  assert.equal(monthName('2016-03'), 'March 2016');
  assert.equal(monthName('soon'), 'soon');
  assert.equal(monthName(undefined), '');
  assert.equal(shortMonth('2016-03-01'), 'Mar 2016');
  assert.equal(shortMonth(null), '');
  assert.equal(displayDates('From 2026-12-14T15:05:00Z to 2026-12-15'), 'From December 14, 2026 at 3:05:00 PM UTC to December 15, 2026');
  assert.equal(displayDates('2026-01-02 00:30:15+02:00'), 'January 2, 2026 at 12:30:15 AM +02:00');
  assert.equal(displayDates(null), 'Not recorded');
});

test('HTML helpers escape every value', () => {
  assert.equal(esc(`<a href="x">'&'</a>`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  assert.equal(esc(null), '');
  const html = table('Cap <1>', [{title: 'Name'}, {title: 'Value', num: true}], [['<b>', 5]]);
  assert.match(html, /<caption class="visually-hidden">Cap &lt;1&gt;<\/caption>/);
  assert.match(html, /<th scope="row">&lt;b&gt;<\/th><td class="num">5<\/td>/);
  assert.match(table('c', [{title: 'a'}, {title: 'b'}], [['<i>x</i>', '<u>y</u>']], {raw: true}), /<th scope="row"><i>x<\/i><\/th><td><u>y<\/u><\/td>/);
  assert.equal(tag('User entered'), '<span class="tag User-entered">User entered</span>');
});

test('API calls explain failures in plain words', async () => {
  assert.equal(apiURL('/api/x'), API_ORIGIN + '/api/x');
  assert.equal(STATIC_SITE, true);
  const calls = [];
  const ok = async (url, options) => { calls.push([url, options]); return {ok: true, json: async () => ({a: 1}), blob: async () => 'pdf'}; };
  assert.deepEqual(await request('/api/data', undefined, ok), {a: 1});
  await request('/api/compare', {x: 1}, ok);
  assert.equal(calls[1][1].method, 'POST');
  assert.equal(calls[1][1].body, '{"x":1}');
  assert.equal(calls[1][1].credentials, 'omit');
  await assert.rejects(request('/api/data', undefined, async () => { throw new Error(); }), /Could not reach Market Mirror/);
  await assert.rejects(request('/api/data', undefined, async () => ({ok: false, status: 422, json: async () => ({detail: 'Start too late.'})})), /Start too late/);
  await assert.rejects(request('/api/data', undefined, async () => ({ok: false, status: 422, json: async () => ({detail: [{}]})})), /check the entered values/);
  await assert.rejects(request('/api/data', undefined, async () => ({ok: false, status: 500, json: async () => { throw new Error(); }})), /HTTP 500/);
  assert.equal(await download('/api/report.pdf', {a: 1}, ok), 'pdf');
  await assert.rejects(download('/api/report.pdf', {}, async () => ({ok: false})), /report could not be created/);
  await assert.rejects(download('/api/report.pdf', {}, async () => { throw new Error(); }), /Could not reach/);
});

test('money fields show separators when not being edited', () => {
  for (const name of moneyNames) {
    const events = {}, classes = new Set();
    const input = {name, value: '80000', dataset: {}, classList: {add: v => classes.add(v), contains: v => classes.has(v)},
      setCustomValidity(v) { this.error = v; }, addEventListener(k, fn) { events[k] = fn; }};
    attachMoney(input);
    assert.equal(input.value, '80,000');
    assert.equal(events.focus, undefined);
    input.value = '12345.67'; events.input(); events.blur();
    assert.equal(input.value, '12,345.67');
    assert.equal(input.error, '');
    input.value = 'abc'; events.input();
    assert.ok(input.error);
    input.value = ''; refreshMoney(input);
    assert.equal(input.error, '');
  }
  attachMoney(null);
  refreshMoney({classList: {contains: () => false}});
  assert.equal(formatMoney('1234567.00'), '1,234,567.00');
  assert.equal(formatMoney('x1'), 'x1');
  assert.equal(moneyNumber('1,000.25'), 1000.25);
  assert.ok(Number.isNaN(moneyNumber('100.999')));
});

test('session information is kept in the tab and cleared after 45 minutes idle', () => {
  const win = memoryWindow();
  assert.deepEqual(load(win), {});
  store(win, {a: 1}); store(win, {b: 2});
  assert.deepEqual(load(win), {a: 1, b: 2});
  assert.equal(idleState(win, 0), 'active');
  touch(win, 1000);
  assert.equal(idleState(win, 1000 + WARNING - 1), 'active');
  assert.equal(idleState(win, 1000 + WARNING), 'warning');
  assert.equal(idleState(win, 1000 + TIMEOUT), 'expired');
  assert.deepEqual(load(win), {});
  store(win, {a: 1}); clear(win);
  assert.equal(win.data.has(KEY), false);
  win.data.set(KEY, '{bad');
  assert.deepEqual(load(win), {});
  const blocked = {get sessionStorage() { throw new Error('blocked'); }};
  store(blocked, {a: 1}); clear(blocked);
  assert.deepEqual(load(blocked), {});
  const full = {sessionStorage: {getItem: () => null, setItem: () => { throw new Error('full'); }, removeItem: () => { throw new Error('x'); }}};
  store(full, {a: 1}); clear(full);
});
