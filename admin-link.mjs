// /admin-link.mjs
import {API_ORIGIN} from './config.mjs';
export function adminURL(origin=API_ORIGIN) { return new URL('/admin/login',origin).href; }
if (typeof document !== 'undefined') for (const link of document.querySelectorAll('[data-admin-link]')) link.href=adminURL();
