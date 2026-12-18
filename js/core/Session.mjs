// /js/core/session.mjs — comparison inputs, results and pinned scenarios stay in this browser tab only.
// sessionStorage is cleared when the tab closes; inactivity also clears it after 45 minutes.
export const KEY = 'marketmirror.session.v5';
export const TIMEOUT = 45 * 60 * 1000;
export const WARNING = 40 * 60 * 1000;

function storage(win) { try { return win.sessionStorage; } catch { return null; } }

export function load(win) {
  try { return JSON.parse(storage(win)?.getItem(KEY) || '{}') || {}; } catch { return {}; }
}

export function store(win, changes) {
  try { storage(win)?.setItem(KEY, JSON.stringify({...load(win), ...changes})); } catch { /* storage unavailable */ }
}

export function clear(win) {
  try { storage(win)?.removeItem(KEY); } catch { /* storage unavailable */ }
}

export function touch(win, now = Date.now()) { store(win, {active: now}); }

// 'active', 'warning' (show the expiration warning) or 'expired' (information already cleared).
export function idleState(win, now = Date.now()) {
  const data = load(win);
  if (!data.active) return 'active';
  const idle = now - data.active;
  if (idle >= TIMEOUT) { clear(win); return 'expired'; }
  return idle >= WARNING ? 'warning' : 'active';
}
