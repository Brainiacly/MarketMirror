// /js/pages/help.mjs — Help and User Support: how to use, questions, and the problem report form.
import {request} from '../core/api.mjs';
import {initShell} from '../components/shell.mjs';
import {initTabs} from '../components/tabs.mjs';

export function initializeHelp(env, api = request) {
  const {document: doc} = env;
  const $ = id => doc.getElementById(id);
  const select = initTabs(doc, $('helpTabs'), {hash: env.location?.hash});
  // Links such as the footer's Report a problem change only the address hash on this page.
  env.window?.addEventListener('hashchange', () => select(env.location.hash.slice(1)));
  const form = $('problem'), out = $('problemStatus');
  const say = (text, kind) => { out.textContent = text; out.className = kind ? `message ${kind}` : 'status'; };
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const message = form.elements.message.value.trim();
    if (!message) { say('Describe the problem before you submit.', 'error'); form.elements.message.setAttribute('aria-invalid', 'true'); form.elements.message.focus?.(); return; }
    form.elements.message.removeAttribute('aria-invalid');
    $('submitProblem').disabled = true;
    say('Sending your report…');
    try {
      await api('/api/problem', {category: form.elements.category.value, message});
      form.reset();
      say('Thank you. Your report was received and will be reviewed by the administrator.', 'success');
    } catch (err) { say(`${err.message} Your description is still here.`, 'error'); }
    finally { $('submitProblem').disabled = false; }
  });
  $('cancelProblem').addEventListener('click', () => { form.reset(); say(''); select('howto'); });
}

if (typeof document !== 'undefined') { initShell(globalThis); initializeHelp(globalThis); }
