// /js/components/admin-link.mjs — the footer's Admin sign in link points at the private server.
import {API_ORIGIN} from '../core/config.mjs';
export function adminURL(origin=API_ORIGIN) { return new URL('/admin/login',origin).href; }
if (typeof document !== 'undefined') for (const link of document.querySelectorAll('[data-admin-link]')) link.href=adminURL();


