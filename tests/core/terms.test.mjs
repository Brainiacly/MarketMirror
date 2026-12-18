// /tests/core/terms.test.mjs — the learning library used by Learn and the information controls.
import test from '../select-test.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {TERMS, TOPICS, STAGES, term, search, organize} from '../../js/core/terms.mjs';

test('every topic has a unique id, a topic, a stage and plain text', () => {
  assert.equal(new Set(TERMS.map(t => t.id)).size, TERMS.length);
  for (const t of TERMS) {
    assert.ok(TOPICS[t.topic] && STAGES[t.stage], t.id);
    assert.ok(t.text.length > 40 && !/advice to buy|you should buy/i.test(t.text), t.id);
  }
  assert.equal(term('equity').title, 'Home equity');
  assert.equal(term('missing'), undefined);
});

test('search matches every word and grouping keeps library order', () => {
  const found = search('down payment').map(t => t.id);
  assert.ok(found.includes('down-payment') && found.includes('loan-types'));
  assert.deepEqual(found, TERMS.filter(t => found.includes(t.id)).map(t => t.id));
  assert.equal(search('').length, TERMS.length);
  assert.equal(search('zzzz').length, 0);
  assert.ok(search('FORECAST').length >= 2);
  const byTopic = organize(TERMS);
  assert.deepEqual(byTopic.map(g => g.name), TOPICS);
  assert.equal(byTopic.flatMap(g => g.terms).length, TERMS.length);
  assert.deepEqual(organize(TERMS, 'stage').map(g => g.name), STAGES);
  assert.deepEqual(organize(search('equity'), 'stage').map(g => g.name), ['Reading your results']);
});

test('every information control and Learn link names a real topic', () => {
  const ids = new Set(TERMS.map(t => t.id));
  for (const page of ['compare.html', 'results.html', 'help.html', 'model.html']) {
    const html = readFileSync(new URL(`../../${page}`, import.meta.url), 'utf8');
    for (const [, id] of html.matchAll(/data-term="([\w-]+)"/g)) assert.ok(ids.has(id), `${page}: ${id}`);
    for (const [, id] of html.matchAll(/learn\.html#([\w-]+)/g)) assert.ok(ids.has(id), `${page}: ${id}`);
  }
});
