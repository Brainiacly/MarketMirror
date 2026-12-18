// /js/components/shell.mjs — parts shared by every public page: the menu, the Results link, information (ⓘ)
// controls, confirmation messages, and the 45-minute session expiration warning.
import './admin-link.mjs';
import {term} from '../core/terms.mjs';
import {load, touch, clear, idleState} from '../core/session.mjs';

const DIALOGS = `
<dialog id="infoDialog" aria-labelledby="infoTitle"><div class="dialog-body">
<h2 id="infoTitle"></h2><p id="infoText"></p>
<div class="actions"><a class="btn btn-secondary" id="infoLink" href="learn.html">Read more in Learn</a><button class="btn btn-primary" type="button" data-close>Close</button></div>
</div></dialog>
<dialog id="confirmDialog" aria-labelledby="confirmTitle"><div class="dialog-body">
<h2 id="confirmTitle"></h2><p id="confirmText"></p>
<div class="actions"><button class="btn btn-secondary" type="button" id="confirmCancel">Cancel</button><button class="btn btn-primary" type="button" id="confirmOk">Continue</button></div>
</div></dialog>
<dialog id="sessionDialog" aria-labelledby="sessionTitle"><div class="dialog-body">
<h2 id="sessionTitle">Your session will end soon</h2>
<p>For your privacy, your inputs, results and pinned scenarios are cleared after 45 minutes without activity. Continue to keep them, or clear them now.</p>
<div class="actions"><button class="btn btn-secondary" type="button" id="sessionClear">Clear session</button><button class="btn btn-primary" type="button" id="sessionContinue">Continue session</button></div>
</div></dialog>`;

export function open(dialog) { if (dialog.showModal) dialog.showModal(); else dialog.setAttribute('open', ''); }
export function close(dialog) { if (dialog.close) dialog.close(); else dialog.removeAttribute('open'); }

// Confirmation message: names the item, explains the consequence and offers Cancel (resolves false).
export function confirmBox(doc, {title, message, action = 'Continue', danger = false}) {
  const dialog = doc.getElementById('confirmDialog');
  doc.getElementById('confirmTitle').textContent = title;
  doc.getElementById('confirmText').textContent = message;
  const ok = doc.getElementById('confirmOk'), cancel = doc.getElementById('confirmCancel');
  ok.textContent = action;
  ok.className = 'btn ' + (danger ? 'btn-danger' : 'btn-primary');
  return new Promise(resolve => {
    const done = value => { ok.onclick = cancel.onclick = dialog.oncancel = null; close(dialog); resolve(value); };
    ok.onclick = () => done(true);
    cancel.onclick = () => done(false);
    dialog.oncancel = () => done(false);
    open(dialog);
  });
}

export function showTerm(doc, id) {
  const t = term(id);
  if (!t) return false;
  doc.getElementById('infoTitle').textContent = t.title;
  doc.getElementById('infoText').textContent = t.text;
  doc.getElementById('infoLink').setAttribute('href', `learn.html#${t.id}`);
  open(doc.getElementById('infoDialog'));
  return true;
}

export function initShell(env, {now = () => Date.now(), every = (fn, ms) => env.window.setInterval(fn, ms)} = {}) {
  const {document: doc, window: win} = env;
  const $ = id => doc.getElementById(id);
  if (!$('infoDialog')) doc.body.insertAdjacentHTML('beforeend', DIALOGS);

  // Menu: a single button on phones and tablets; the links show in the header on desktops.
  const menu = $('menuButton'), nav = $('siteNav');
  menu?.addEventListener('click', () => {
    const opened = menu.getAttribute('aria-expanded') !== 'true';
    menu.setAttribute('aria-expanded', String(opened));
    nav.classList.toggle('open', opened);
  });
  doc.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu?.getAttribute('aria-expanded') === 'true') { menu.setAttribute('aria-expanded', 'false'); nav.classList.remove('open'); menu.focus(); }
  });

  // RESULTS appears in the navigation once a comparison has been completed in this session.
  const refreshResultsLink = () => { for (const link of doc.querySelectorAll('[data-results-link]')) link.hidden = !load(win).result; };
  refreshResultsLink();

  // Information controls open the matching Learn explanation without leaving the page.
  doc.addEventListener('click', event => {
    const button = event.target.closest?.('[data-term]');
    if (button) { event.preventDefault(); showTerm(doc, button.dataset.term); }
    const closer = event.target.closest?.('[data-close]');
    if (closer) close(closer.closest('dialog'));
  });

  // Session expiration (UI design: 45 minutes of inactivity, with a warning first).
  touch(win, now());
  let last = 0;
  const activity = () => { if (now() - last > 15000) { last = now(); if ($('sessionDialog').open !== true) touch(win, now()); } };
  for (const name of ['click', 'keydown', 'input', 'pointerdown']) doc.addEventListener(name, activity, {passive: true});
  $('sessionContinue').addEventListener('click', () => { touch(win, now()); close($('sessionDialog')); });
  $('sessionClear').addEventListener('click', () => { clear(win); close($('sessionDialog')); env.location?.assign('compare.html'); });
  const check = () => {
    const state = idleState(win, now());
    if (state === 'warning' && !$('sessionDialog').open) open($('sessionDialog'));
    if (state === 'expired') { close($('sessionDialog')); env.location?.assign('compare.html?expired=1'); }
  };
  every(check, 30000);
  return {check, refreshResultsLink};
}

