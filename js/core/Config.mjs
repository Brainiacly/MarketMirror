// /js/core/config.mjs
// Public API origin; the local preview substitutes loopback in its HTTP response.
export const API_ORIGIN = "https://142.44.240.172";
export const STATIC_SITE = true;
export function apiURL(path) { return API_ORIGIN + path; }
