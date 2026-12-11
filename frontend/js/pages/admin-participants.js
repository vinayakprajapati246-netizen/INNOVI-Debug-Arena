import { apiRequest } from '../api.js';
import {
  escapeHtml,
  formatDuration,
  formatRelativeTime,
  mountAdminShell,
  showToast,
} from '../ui.js';

async function initAdminParticipants() {
  const shell = await mountAdminShell({
    activeNav: 'participants',
    pageTitle: 'Participant Management',
  });
  if (!shell) return;

  const { contentEl } = shell;
  let searchTerm = '';
  let statusFilter = 'All';
  let participants = [];
  let pendingResetUser = null;
  let pendingDeleteUser = null;

  async function loadAndRender() {
    try {
      const res = await apiRequest('/admin/participants');
      participants = res.participants || [];
      render();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function render() {
    const q = searchTerm.trim().toLowerCase();
    const filtered = participants.filter((p) => {
      const matchesText =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        (p.college || '').toLowerCase().includes(q) ||
        (p.department || '').toLowerCase().includes(q);
      const matchesStatus =
        statusFilter === 'All' || p.status === statusFilter.toLowerCase();
      return matchesText && matchesStatus;
    });

    contentEl.innerHTML = `
      <div class="card">
        <div class="toolbar">
          <div class="pill-tabs" id="statusFilterTabs">
            ${['All', 'Active', 'Blocked']
              .map(
                (t) =>
                  `<button class="pill-tab ${statusFilter === t ? 'active' : ''}" data-status="${t}">${t}</button>`
              )
              .join('')}
          </div>
          <input class="form-control" id="participantSearch" type="search" value="${escapeHtml(searchTerm)}" placeholder="Search name, email, college, dept..." style="max-width:320px;" />
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Participant</th>
                <th>College / Dept</th>
                <th>Score</th>
                <th>Completed</th>
                <th>Total Time</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${
                filtered.length === 0
                  ? `<tr><td colspan="7" class="empty-state">No participants found.</td></tr>`
                  : filtered
                      .map((p) => `
                        <tr>
                          <td>
                            <div style="font-weight:700;">${escapeHtml(p.name)}</div>
                            <div class="text-muted" style="font-size:0.78rem;">${escapeHtml(p.email)}</div>
                          </td>
                          <td>
                            <div>${escapeHtml(p.college)}</div>
                            <div class="text-muted" style="font-size:0.78rem;">${escapeHtml(p.department)}</div>
                          </td>
                          <td class="mono" style="font-weight:700;color:var(--blue-bright);">${p.total_points || 0}</td>
                          <td>${(p.completed_levels || []).length} / 15</td>
                          <td class="mono text-muted">${formatDuration(p.total_time_seconds || 0)}</td>
                          <td>
                            <span class="badge ${p.status === 'active' ? 'badge-success' : 'badge-danger'}">${escapeHtml(p.status.toUpperCase())}</span>
                          </td>
                          <td>
                            <div style="display:flex;gap:0.4rem;flex-wrap:wrap;">
                              <button class="btn btn-secondary btn-sm" data-view-id="${p.id}">Profile</button>
                              <button class="btn ${p.status === 'active' ? 'btn-danger' : 'btn-success'} btn-sm" data-toggle-id="${p.id}" data-blocked="${p.status === 'blocked'}">
                                ${p.status === 'active' ? 'Block' : 'Unblock'}
                              </button>
                              <button class="btn btn-ghost btn-sm" data-reset-id="${p.id}">Reset</button>
                              <button class="btn btn-danger btn-sm" data-delete-id="${p.id}">Delete</button>
                            </div>
                          </td>
                        </tr>`)
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.querySelectorAll('#statusFilterTabs .pill-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        statusFilter = btn.getAttribute('data-status');
        render();
      });
    });

    const searchInput = document.getElementById('participantSearch');
    searchInput.addEventListener('input', (e) => {
      searchTerm = e.target.value;
      render();
      const el = document.getElementById('participantSearch');
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });

    document.querySelectorAll('[data-view-id]').forEach((btn) => {
      btn.onclick = () => openProfileModal(btn.getAttribute('data-view-id'));
    });

    document.querySelectorAll('[data-toggle-id]').forEach((btn) => {
      btn.onclick = () =>
        toggleBlockUser(
          btn.getAttribute('data-toggle-id'),
          btn.getAttribute('data-blocked') !== 'true'
        );
    });

    document.querySelectorAll('[data-reset-id]').forEach((btn) => {
      btn.onclick = () => promptResetUser(btn.getAttribute('data-reset-id'));
    });

    document.querySelectorAll('[data-delete-id]').forEach((btn) => {
      btn.onclick = () => promptDeleteUser(btn.getAttribute('data-delete-id'));
    });
  }

  async function openProfileModal(userId) {
    try {
      const detail = await apiRequest(`/admin/participants/${userId}`);
      const p = detail.participant;
      const prog = detail.progress || {};
      const subs = detail.submissions || [];

      document.getElementById('participantModalTitle').textContent = p.name;
      document.getElementById('participantModalBody').innerHTML = `
        <div class="grid-2" style="margin-bottom:1.1rem;">
          <div>
            <div class="text-muted" style="font-size:0.8rem;">Email</div>
            <div>${escapeHtml(p.email)}</div>
          </div>
          <div>
            <div class="text-muted" style="font-size:0.8rem;">College & Dept</div>
            <div>${escapeHtml(p.college)} • ${escapeHtml(p.department)}</div>
          </div>
          <div>
            <div class="text-muted" style="font-size:0.8rem;">Completed Levels</div>
            <div class="mono">${(prog.completed_levels || []).join(', ') || 'None yet'}</div>
          </div>
          <div>
            <div class="text-muted" style="font-size:0.8rem;">Score & Time</div>
            <div class="mono">${prog.total_points || 0} pts • ${formatDuration(prog.total_time_seconds || 0)}</div>
          </div>
        </div>
        <h4 style="margin-bottom:0.65rem;">Submission History (${subs.length})</h4>
        ${
          subs.length === 0
            ? `<div class="empty-state" style="padding:1.25rem;">No submissions from this participant.</div>`
            : `<div class="table-wrap">
                <table class="data-table">
                  <thead><tr><th>Level</th><th>Lang</th><th>Status</th><th>Tests</th><th>Pts</th><th>Time</th></tr></thead>
                  <tbody>
                    ${subs
                      .map(
                        (s) => `
                      <tr>
                        <td class="mono">L${s.level_number}</td>
                        <td>${escapeHtml(String(s.language).toUpperCase())}</td>
                        <td><span class="badge ${s.status === 'Accepted' ? 'badge-success' : 'badge-danger'}">${escapeHtml(s.status)}</span></td>
                        <td class="mono">${escapeHtml(s.passed_tests)}</td>
                        <td class="mono">${s.points_awarded}</td>
                        <td class="text-muted" style="font-size:0.8rem;">${formatRelativeTime(s.created_at)}</td>
                      </tr>`
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>`
        }
      `;
      document.getElementById('participantModal').classList.add('open');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function toggleBlockUser(userId, block) {
    try {
      await apiRequest(`/admin/participants/${userId}/block`, {
        method: 'PATCH',
        body: {
          blocked: block,
          reason: block ? 'Blocked via Admin Panel' : 'Unblocked via Admin Panel',
        },
      });
      showToast(`Participant ${block ? 'blocked' : 'unblocked'}.`, block ? 'warning' : 'success');
      await loadAndRender();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function promptResetUser(userId) {
    const p = participants.find((u) => u.id === userId);
    if (!p) return;
    pendingResetUser = p;
    document.getElementById('resetModalText').textContent =
      `This will reset all completed levels, points, bonuses, and submissions for ${p.name} (${p.email}) back to Level 1.`;
    document.getElementById('resetConfirmModal').classList.add('open');
  }

  function promptDeleteUser(userId) {
    const p = participants.find((u) => u.id === userId);
    if (!p) return;
    pendingDeleteUser = p;
    document.getElementById('deleteModalText').textContent =
      `This will permanently delete ${p.name} (${p.email}) along with their score, progress, and submission history. This action cannot be undone.`;
    document.getElementById('deleteConfirmModal').classList.add('open');
  }

  document.getElementById('closeParticipantModal').onclick = () =>
    document.getElementById('participantModal').classList.remove('open');
  document.getElementById('closeResetModal').onclick = () =>
    document.getElementById('resetConfirmModal').classList.remove('open');
  document.getElementById('cancelResetBtn').onclick = () =>
    document.getElementById('resetConfirmModal').classList.remove('open');
  document.getElementById('closeDeleteModal').onclick = () =>
    document.getElementById('deleteConfirmModal').classList.remove('open');
  document.getElementById('cancelDeleteBtn').onclick = () =>
    document.getElementById('deleteConfirmModal').classList.remove('open');

  document.getElementById('confirmResetBtn').onclick = async () => {
    if (!pendingResetUser) return;
    try {
      await apiRequest(`/admin/participants/${pendingResetUser.id}/reset`, {
        method: 'POST',
      });
      showToast(`Progress reset for ${pendingResetUser.name}.`, 'info');
      document.getElementById('resetConfirmModal').classList.remove('open');
      pendingResetUser = null;
      await loadAndRender();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  document.getElementById('confirmDeleteBtn').onclick = async () => {
    if (!pendingDeleteUser) return;
    try {
      await apiRequest(`/admin/participants/${pendingDeleteUser.id}`, {
        method: 'DELETE',
      });
      showToast(`Deleted participant ${pendingDeleteUser.name}.`, 'warning');
      document.getElementById('deleteConfirmModal').classList.remove('open');
      pendingDeleteUser = null;
      await loadAndRender();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  await loadAndRender();
}

initAdminParticipants();
