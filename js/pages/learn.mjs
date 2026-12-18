// /js/pages/learn.mjs — Learning Resources: search, organize by topic or comparison stage, open a topic.
import {TERMS, search, organize, STAGES, TOPICS} from '../core/terms.mjs';
import {esc} from '../core/html.mjs';
import {initShell} from '../components/shell.mjs';

export function renderLearn(doc, query = '', by = 'topic') {
  const found = search(query);
  const groups = organize(found, by);
  doc.getElementById('learnCount').textContent = query ? `${found.length} of ${TERMS.length} topics match “${query}”.` : `${TERMS.length} topics.`;
  doc.getElementById('learnList').innerHTML = groups.length ? groups.map(g => `<section class="topic-group" aria-label="${esc(g.name)}"><h2>${esc(g.name)}</h2>`
    + g.terms.map(t => `<details class="term" id="${esc(t.id)}"><summary>${esc(t.title)}</summary><div class="term-body"><p>${esc(t.text)}</p>`
      + `<p class="meta">${esc(TOPICS[t.topic])} · ${esc(STAGES[t.stage])}</p></div></details>`).join('') + '</section>').join('')
    : '<p class="message warn">No topics match. Try a shorter word, such as “loan” or “rent”.</p>';
  return found.length;
}

export function openTerm(doc, hash) {
  const target = hash ? doc.getElementById(decodeURIComponent(hash.slice(1))) : null;
  if (!target || target.tagName !== 'DETAILS') return false;
  target.open = true;
  target.scrollIntoView?.({block: 'start'});
  return true;
}

export function initializeLearn(env) {
  const {document: doc} = env;
  const q = doc.getElementById('learnSearch'), by = doc.getElementById('learnOrganize');
  const update = () => renderLearn(doc, q.value.trim(), by.value);
  q.addEventListener('input', update);
  by.addEventListener('change', update);
  doc.getElementById('learnForm').addEventListener('submit', event => event.preventDefault());
  update();
  openTerm(doc, env.location?.hash);
  env.window.addEventListener('hashchange', () => { q.value = ''; update(); openTerm(doc, env.location.hash); });
}

if (typeof document !== 'undefined') { initShell(globalThis); initializeLearn(globalThis); }
