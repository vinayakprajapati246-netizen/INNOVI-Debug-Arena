/**
 * INNOVI Debug Arena — Centralized REST API Client
 * Attaches JWT Bearer tokens and handles FastAPI error responses uniformly.
 */

import { APP_CONFIG } from './config.js';

export function getStoredSession() {
  try {
    const raw = localStorage.getItem(APP_CONFIG.SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setStoredSession(accessToken, user) {
  localStorage.setItem(
    APP_CONFIG.SESSION_KEY,
    JSON.stringify({ accessToken, user })
  );
}

export function clearStoredSession() {
  localStorage.removeItem(APP_CONFIG.SESSION_KEY);
}

export async function apiRequest(path, options = {}) {
  const {
    method = 'GET',
    body = null,
    auth = true,
    headers: customHeaders = {},
  } = options;

  const headers = { ...customHeaders };
  if (body !== null && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  if (auth) {
    const session = getStoredSession();
    if (session?.accessToken) {
      headers['Authorization'] = `Bearer ${session.accessToken}`;
    }
  }

  const url = `${APP_CONFIG.API_BASE_URL}${path}`;
  let response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body:
        body === null
          ? undefined
          : body instanceof FormData
          ? body
          : JSON.stringify(body),
    });
  } catch {
    const err = new Error(
      'Unable to reach the INNOVI Debug Arena backend server. Please verify the API server is running.'
    );
    err.status = 0;
    throw err;
  }

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    const detail =
      typeof data === 'object' && data !== null
        ? data.detail || data.message || JSON.stringify(data)
        : data || `Request failed (${response.status})`;
    const err = new Error(detail);
    err.status = response.status;
    throw err;
  }

  return data;
}

export async function apiDownloadBlob(path, filename) {
  const session = getStoredSession();
  const headers = {};
  if (session?.accessToken) {
    headers['Authorization'] = `Bearer ${session.accessToken}`;
  }

  const response = await fetch(`${APP_CONFIG.API_BASE_URL}${path}`, {
    method: 'GET',
    headers,
  });
  if (!response.ok) {
    throw new Error(`Export failed (${response.status})`);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
