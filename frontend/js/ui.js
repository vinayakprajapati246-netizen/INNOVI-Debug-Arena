/**
 * INNOVI Debug Arena — Shared UI Shell, Icons, Toasts, Modals & Charts
 */

import { clearStoredSession } from './api.js';
import { verifySession } from './auth.js';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getInitials(name) {
  return (name || 'U')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

export function formatDuration(seconds) {
  const s = Math.max(0, Number(seconds) || 0);
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export function formatRelativeTime(isoString) {
  if (!isoString) return '—';
  const date = new Date(isoString);
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const ICONS = {
  dashboard: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/></svg>`,
  levels: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>`,
  code: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`,
  trophy: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>`,
  user: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  rules: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`,
  users: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  questions: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
  settings: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
  logs: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>`,
  logout: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`,
  lock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`,
  check: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>`,
  zap: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
  target: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>`,
  award: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="7"/><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"/></svg>`,
  shield: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
  menu: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/></svg>`,
};

export function icon(name, size = 18) {
  const svg = ICONS[name] || ICONS.code;
  return svg.replace('<svg ', `<svg width="${size}" height="${size}" `);
}

export function badgeIconForId(badgeId) {
  const map = {
    first_blood: 'zap',
    bug_hunter: 'target',
    code_master: 'award',
    debug_expert: 'shield',
    arena_champion: 'trophy',
  };
  return map[badgeId] || 'award';
}

export function showToast(message, type = 'info', title = '') {
  let container = document.getElementById('toastContainer');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toastContainer';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `
    <div style="flex:1;">
      ${title ? `<div style="font-weight:700;font-size:0.88rem;margin-bottom:0.15rem;">${escapeHtml(title)}</div>` : ''}
      <div style="font-size:0.85rem;color:var(--text-secondary);">${escapeHtml(message)}</div>
    </div>
  `;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateX(20px)';
    el.style.transition = 'all 200ms ease';
    setTimeout(() => el.remove(), 220);
  }, 3600);
}

export function getCompetitionStatusBadge(status) {
  const map = {
    Live: '<span class="badge badge-success"><span class="status-dot pulse"></span> Live</span>',
    Paused: '<span class="badge badge-warning"><span class="status-dot"></span> Paused</span>',
    Upcoming: '<span class="badge badge-info"><span class="status-dot"></span> Upcoming</span>',
    Ended: '<span class="badge badge-danger"><span class="status-dot"></span> Ended</span>',
  };
  return map[status] || map.Live;
}

export function renderDifficultyBadge(diff) {
  const cls =
    diff === 'Easy' ? 'badge-easy' : diff === 'Medium' ? 'badge-medium' : 'badge-hard';
  return `<span class="badge ${cls}">${escapeHtml(diff)}</span>`;
}

export async function mountParticipantShell({ activeNav, pageTitle }) {
  const user = await verifySession('participant', '');
  if (!user) return null;

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', href: 'dashboard.html', icon: 'dashboard' },
    { id: 'levels', label: '15 Levels', href: 'levels.html', icon: 'levels' },
    { id: 'leaderboard', label: 'Leaderboard', href: 'leaderboard.html', icon: 'trophy' },
    { id: 'profile', label: 'Profile & Badges', href: 'profile.html', icon: 'user' },
    { id: 'rules', label: 'Competition Rules', href: 'rules.html', icon: 'rules' },
  ];

  const shell = document.getElementById('appShell');
  shell.innerHTML = `
    <div class="sidebar-overlay" id="sidebarOverlay"></div>
    <aside class="sidebar" id="sidebar">
      <a href="index.html" class="sidebar-brand">
        <div class="brand-logo">&lt;/&gt;</div>
        <div>
          <div class="brand-name">INNOVI Arena</div>
          <div class="brand-sub">Participant Panel</div>
        </div>
      </a>
      <nav class="sidebar-nav">
        <div class="nav-section-label">Arena Navigation</div>
        ${navItems
          .map(
            (item) => `
          <a href="${item.href}" class="nav-link ${activeNav === item.id ? 'active' : ''}">
            ${icon(item.icon)}
            <span>${item.label}</span>
          </a>`
          )
          .join('')}
      </nav>
      <div class="sidebar-footer">
        <div class="user-mini-card">
          <div class="avatar-circle">${escapeHtml(getInitials(user.name))}</div>
          <div style="min-width:0;flex:1;">
            <div style="font-size:0.86rem;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(user.name)}</div>
            <div style="font-size:0.75rem;color:var(--text-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(user.college)}</div>
          </div>
        </div>
        <button class="btn btn-secondary btn-sm" id="logoutBtn" style="width:100%;">
          ${icon('logout', 15)} Logout
        </button>
      </div>
    </aside>
    <div class="main-area">
      <header class="topbar">
        <div class="topbar-left">
          <button class="mobile-menu-btn" id="mobileMenuBtn" aria-label="Toggle Menu">${icon('menu')}</button>
          <div>
            <h1 style="font-size:1.15rem;">${escapeHtml(pageTitle)}</h1>
          </div>
        </div>
        <div class="topbar-right">
          <span id="topbarStatusBadge">${getCompetitionStatusBadge('Live')}</span>
          <span class="badge badge-info mono" id="globalTimerBadge">--:--:--</span>
          <span class="badge badge-purple" id="topbarPointsBadge">0 pts</span>
        </div>
      </header>
      <main class="page-content" id="pageContent">
        <div class="card"><div class="empty-state">Loading live arena data...</div></div>
      </main>
    </div>
  `;

  bindShellControls('');
  return {
    user,
    contentEl: document.getElementById('pageContent'),
    updateTopbar({ status, endTimestamp, points }) {
      if (status) {
        const sb = document.getElementById('topbarStatusBadge');
        if (sb) sb.innerHTML = getCompetitionStatusBadge(status);
      }
      if (typeof points === 'number') {
        const pb = document.getElementById('topbarPointsBadge');
        if (pb) pb.textContent = `${points} pts`;
      }
      if (status || endTimestamp) {
        startCompetitionCountdown('globalTimerBadge', {
          status: status || 'Live',
          endTimestamp,
        });
      }
    },
  };
}

export async function mountAdminShell({ activeNav, pageTitle }) {
  const user = await verifySession('admin', '../');
  if (!user) return null;

  const navItems = [
    { id: 'dashboard', label: 'Admin Overview', href: 'dashboard.html', icon: 'dashboard' },
    { id: 'participants', label: 'Participants', href: 'participants.html', icon: 'users' },
    { id: 'levels', label: 'Level Management', href: 'levels.html', icon: 'levels' },
    { id: 'questions', label: 'Question Bank', href: 'questions.html', icon: 'questions' },
    { id: 'leaderboard', label: 'Leaderboard & Export', href: 'leaderboard.html', icon: 'trophy' },
    { id: 'settings', label: 'Competition Settings', href: 'settings.html', icon: 'settings' },
    { id: 'logs', label: 'Activity Audit Logs', href: 'logs.html', icon: 'logs' },
  ];

  const shell = document.getElementById('appShell');
  shell.innerHTML = `
    <div class="sidebar-overlay" id="sidebarOverlay"></div>
    <aside class="sidebar" id="sidebar">
      <a href="../index.html" class="sidebar-brand">
        <div class="brand-logo">&lt;/&gt;</div>
        <div>
          <div class="brand-name">INNOVI Arena</div>
          <div class="brand-sub" style="color:#d8b4fe;">Admin Control</div>
        </div>
      </a>
      <nav class="sidebar-nav">
        <div class="nav-section-label">Management</div>
        ${navItems
          .map(
            (item) => `
          <a href="${item.href}" class="nav-link ${activeNav === item.id ? 'active' : ''}">
            ${icon(item.icon)}
            <span>${item.label}</span>
          </a>`
          )
          .join('')}
      </nav>
      <div class="sidebar-footer">
        <div class="user-mini-card">
          <div class="avatar-circle" style="background:linear-gradient(135deg,#8b5cf6,#ec4899);">${escapeHtml(getInitials(user.name))}</div>
          <div style="min-width:0;flex:1;">
            <div style="font-size:0.86rem;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(user.name)}</div>
            <div style="font-size:0.74rem;color:#d8b4fe;">Administrator</div>
          </div>
        </div>
        <button class="btn btn-secondary btn-sm" id="logoutBtn" style="width:100%;">
          ${icon('logout', 15)} Logout
        </button>
      </div>
    </aside>
    <div class="main-area">
      <header class="topbar">
        <div class="topbar-left">
          <button class="mobile-menu-btn" id="mobileMenuBtn" aria-label="Toggle Menu">${icon('menu')}</button>
          <div style="display:flex;align-items:center;gap:0.75rem;flex-wrap:wrap;">
            <h1 style="font-size:1.15rem;">${escapeHtml(pageTitle)}</h1>
            <span class="admin-badge">${icon('shield', 12)} Admin Panel</span>
          </div>
        </div>
        <div class="topbar-right">
          <span id="adminStatusBadge">${getCompetitionStatusBadge('Live')}</span>
          <a href="../index.html" class="btn btn-ghost btn-sm">Public Site</a>
        </div>
      </header>
      <main class="page-content" id="pageContent">
        <div class="card"><div class="empty-state">Loading admin data...</div></div>
      </main>
    </div>
  `;

  bindShellControls('../');
  return {
    user,
    contentEl: document.getElementById('pageContent'),
    setStatusBadge(status) {
      const el = document.getElementById('adminStatusBadge');
      if (el && status) el.innerHTML = getCompetitionStatusBadge(status);
    },
  };
}

function bindShellControls(basePath) {
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebarOverlay');
  const menuBtn = document.getElementById('mobileMenuBtn');
  const logoutBtn = document.getElementById('logoutBtn');

  menuBtn?.addEventListener('click', () => {
    sidebar.classList.toggle('open');
    overlay.classList.toggle('open');
  });
  overlay?.addEventListener('click', () => {
    sidebar.classList.remove('open');
    overlay.classList.remove('open');
  });
  logoutBtn?.addEventListener('click', () => {
    clearStoredSession();
    window.location.href = `${basePath}login.html`;
  });
}

let activeTimerInterval = null;

export function startCompetitionCountdown(elementId, settings) {
  const el = document.getElementById(elementId);
  if (!el) return;
  if (activeTimerInterval) clearInterval(activeTimerInterval);

  const tick = () => {
    if (settings.status === 'Ended') {
      el.textContent = '00:00:00';
      return;
    }
    if (settings.status === 'Paused') {
      el.textContent = 'PAUSED';
      return;
    }
    if (!settings.endTimestamp) {
      el.textContent = 'LIVE';
      return;
    }
    const diff = Math.max(0, Math.floor((settings.endTimestamp - Date.now()) / 1000));
    const h = Math.floor(diff / 3600);
    const m = Math.floor((diff % 3600) / 60);
    const s = diff % 60;
    el.textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };
  tick();
  activeTimerInterval = setInterval(tick, 1000);
  return activeTimerInterval;
}

export function renderBarChart(container, items) {
  const maxVal = Math.max(1, ...items.map((i) => i.value));
  container.innerHTML = `
    <div class="bar-chart">
      ${items
        .map((item) => {
          const pct = Math.max(6, Math.round((item.value / maxVal) * 100));
          return `
            <div class="bar-col" title="${escapeHtml(item.label)}: ${item.value}">
              <span class="bar-value">${item.value}</span>
              <div class="bar-fill" style="height:${pct}%;${item.color ? `background:${item.color};` : ''}"></div>
              <span class="bar-label">${escapeHtml(item.label)}</span>
            </div>`;
        })
        .join('')}
    </div>
  `;
}

export function renderDonutChart(container, segments, centerLabel, centerValue) {
  const total = Math.max(
    1,
    segments.reduce((acc, s) => acc + s.value, 0)
  );
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  const circles = segments
    .map((seg) => {
      const length = (seg.value / total) * circumference;
      const circle = `
        <circle cx="70" cy="70" r="${radius}" fill="none" stroke="${seg.color}"
          stroke-width="16" stroke-dasharray="${length} ${circumference}"
          stroke-dashoffset="${-offset}" transform="rotate(-90 70 70)" />`;
      offset += length;
      return circle;
    })
    .join('');

  container.innerHTML = `
    <div class="donut-wrap">
      <svg width="140" height="140" viewBox="0 0 140 140">
        <circle cx="70" cy="70" r="${radius}" fill="none" stroke="rgba(148,163,184,0.12)" stroke-width="16"/>
        ${circles}
        <text x="70" y="66" text-anchor="middle" fill="#f8fafc" font-size="20" font-weight="700" font-family="Space Grotesk, sans-serif">${escapeHtml(centerValue)}</text>
        <text x="70" y="84" text-anchor="middle" fill="#94a3b8" font-size="10">${escapeHtml(centerLabel)}</text>
      </svg>
      <div class="donut-legend">
        ${segments
          .map(
            (s) => `
          <div class="legend-item">
            <span class="legend-swatch" style="background:${s.color};"></span>
            <span class="text-muted">${escapeHtml(s.label)}:</span>
            <strong>${s.value}</strong>
          </div>`
          )
          .join('')}
      </div>
    </div>
  `;
}
