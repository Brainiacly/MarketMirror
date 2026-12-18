// /js/pages/home.mjs — Landing page uses the real shared session and navigation.
import {initShell} from '../components/shell.mjs';
import {load, store} from '../core/session.mjs';
if (typeof document !== 'undefined') {
  initShell(globalThis);
  const notice = document.getElementById('disclaimer');
  if (load(window).disclaimerDismissed) notice.hidden = true;
  document.getElementById('dismissDisclaimer')?.addEventListener('click', () => { notice.hidden = true; store(window, {disclaimerDismissed: true}); });
}
