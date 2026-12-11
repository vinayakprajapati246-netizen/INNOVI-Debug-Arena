/**
 * INNOVI Debug Arena — Frontend Configuration
 *
 * Deployment modes:
 * 1. Single-server (FastAPI serves both /api and frontend static files): leave PRODUCTION_API_URL as ''.
 * 2. Split hosting (e.g., Frontend on Vercel + Backend on Render): set PRODUCTION_API_URL
 *    to 'https://your-backend-service.onrender.com/api'.
 */

const PRODUCTION_API_URL = '';

function resolveApiBaseUrl() {
  if (typeof window === 'undefined') return 'http://127.0.0.1:8000/api';

  const override =
    window.__INNOVI_API_URL__ || localStorage.getItem('innovi_api_url');
  if (override) return override.replace(/\/$/, '');

  const { hostname, port } = window.location;
  const isLocal = hostname === '127.0.0.1' || hostname === 'localhost';
  if (isLocal && port && port !== '8000') {
    return `http://${hostname}:8000/api`;
  }

  return PRODUCTION_API_URL ? PRODUCTION_API_URL.replace(/\/$/, '') : '/api';
}

export const APP_CONFIG = {
  APP_NAME: 'INNOVI Debug Arena',
  TAGLINE: 'Find the Bug. Fix the Code. Own the Rank.',
  API_BASE_URL: resolveApiBaseUrl(),
  SESSION_KEY: 'innovi_debug_arena_auth_v1',
  TOTAL_LEVELS: 15,
  MAX_BASE_SCORE: 3000,
  FIRST_ATTEMPT_BONUS: 20,
  SUPPORTED_LANGUAGES: [
    { id: 'python', label: 'Python 3', monacoLang: 'python' },
    { id: 'c', label: 'C (GCC)', monacoLang: 'c' },
    { id: 'cpp', label: 'C++ (G++ 17)', monacoLang: 'cpp' },
    { id: 'java', label: 'Java 17', monacoLang: 'java' },
  ],
};
