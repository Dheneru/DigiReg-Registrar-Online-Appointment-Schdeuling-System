/**
 * Central API configuration.
 *
 * HOW TO CHANGE THE BACKEND URL:
 *  - Development (same machine):  leave VITE_API_BASE_URL empty in .env
 *    → calls become /api/... which Vite's dev proxy forwards to localhost:3000
 *  - Production / different machine (e.g. defense laptop):
 *    set VITE_API_BASE_URL=http://192.168.x.x:3000 in .env then rebuild
 */
const _origin = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

/** Base URL for all /api/* calls.  e.g. `${API_BASE}/auth/login` */
export const API_BASE = `${_origin}/api`;

/** Base URL for static files (/uploads/*).  e.g. `${STATIC_BASE}${path}` */
export const STATIC_BASE = _origin;
