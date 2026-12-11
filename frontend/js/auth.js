/**
 * INNOVI Debug Arena — Live Backend Authentication Handlers
 */

import {
  apiRequest,
  clearStoredSession,
  getStoredSession,
  setStoredSession,
} from './api.js';
import { showToast } from './ui.js';

export async function loginUser(email, password, requiredRole = 'participant') {
  const endpoint =
    requiredRole === 'admin' ? '/auth/admin/login' : '/auth/login';
  try {
    const data = await apiRequest(endpoint, {
      method: 'POST',
      auth: false,
      body: { email, password },
    });
    setStoredSession(data.access_token, data.user);
    return { ok: true, user: data.user };
  } catch (err) {
    return { ok: false, error: err.message || 'Authentication failed.' };
  }
}

export async function registerParticipant(payload) {
  try {
    const data = await apiRequest('/auth/register', {
      method: 'POST',
      auth: false,
      body: {
        name: payload.name,
        email: payload.email,
        password: payload.password,
        confirm_password: payload.confirmPassword,
        college: payload.college,
        department: payload.department,
        contact: payload.contact || '',
      },
    });
    setStoredSession(data.access_token, data.user);
    return { ok: true, user: data.user };
  } catch (err) {
    return { ok: false, error: err.message || 'Registration failed.' };
  }
}

export async function verifySession(requiredRole, basePath = '') {
  const session = getStoredSession();
  if (!session?.accessToken) {
    window.location.href =
      requiredRole === 'admin'
        ? `${basePath}admin/login.html`
        : `${basePath}login.html`;
    return null;
  }

  try {
    const res = await apiRequest('/auth/me');
    const user = res.user;
    if (!user) throw new Error('Invalid session');
    setStoredSession(session.accessToken, user);

    if (requiredRole === 'admin' && user.role !== 'admin') {
      window.location.href = `${basePath}dashboard.html`;
      return null;
    }
    if (requiredRole === 'participant' && user.role === 'admin') {
      window.location.href = `${basePath}admin/dashboard.html`;
      return null;
    }
    return user;
  } catch {
    clearStoredSession();
    window.location.href =
      requiredRole === 'admin'
        ? `${basePath}admin/login.html`
        : `${basePath}login.html`;
    return null;
  }
}

export function bindPasswordToggles() {
  document.querySelectorAll('[data-toggle-password]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-toggle-password');
      const input = document.getElementById(targetId);
      if (!input) return;
      input.type = input.type === 'password' ? 'text' : 'password';
      btn.textContent = input.type === 'password' ? 'Show' : 'Hide';
    });
  });
}

export async function handleForgotPassword(email) {
  try {
    const res = await apiRequest('/auth/forgot-password', {
      method: 'POST',
      auth: false,
      body: { email },
    });
    showToast(res.message, 'info', 'Password Reset');
  } catch (err) {
    showToast(err.message, 'error', 'Password Reset');
  }
}
