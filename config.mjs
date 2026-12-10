// /config.mjs
// Public API origin; the local preview substitutes loopback in its HTTP response.
export const API_ORIGIN = "https://142.44.240.172";
export const STATIC_SITE = true;
export function apiURL(path) { return API_ORIGIN + path; }
export function pageURL(path) {
  if (!STATIC_SITE) return path;
  const [base, rest=''] = path.split(/(?=[?#])/u, 2);
  const pages = {'/':'index.html','/learn':'learn.html','/help':'help.html','/model':'model.html','/status':'status.html','/problem':'problem.html','/calculations':'calculations.html','/data/view':'data.html'};
  return (pages[base] || 'index.html') + rest;
}
