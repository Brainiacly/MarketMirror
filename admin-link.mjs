// /admin-link.mjs
// The production administrator is intentionally not exposed by the public API proxy.
export function adminURL(hostname) {
  return ['localhost','127.0.0.1','[::1]'].includes(hostname)
    ? 'http://127.0.0.1:8000/admin' : 'http://127.0.0.1:18000/admin';
}
if (typeof document !== 'undefined') {
  for (const link of document.querySelectorAll('[data-admin-link]')) {
    link.href = adminURL(window.location.hostname);
    link.title = 'Private administrator access; production requires the SSH tunnel.';
  }
}
