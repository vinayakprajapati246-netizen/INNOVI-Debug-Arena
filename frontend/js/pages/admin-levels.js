import { apiRequest } from '../api.js';
import {
  escapeHtml,
  mountAdminShell,
  renderDifficultyBadge,
  showToast,
} from '../ui.js';

async function initAdminLevels() {
  const shell = await mountAdminShell({
    activeNav: 'levels',
    pageTitle: 'Level Management',
  });
  if (!shell) return;

  const { contentEl } = shell;
  const modal = document.getElementById('levelModal');
  let levels = [];
  let questions = [];

  async function loadAndRender() {
    try {
      const [lvlRes, qRes] = await Promise.all([
        apiRequest('/admin/levels'),
        apiRequest('/admin/questions'),
      ]);
      levels = (lvlRes.levels || []).sort((a, b) => a.level_number - b.level_number);
      questions = qRes.questions || [];
      render();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function render() {
    contentEl.innerHTML = `
      <div class="card">
        <div class="toolbar">
          <div>
            <h2 style="font-size:1.2rem;">Sequential Levels (${levels.length})</h2>
            <p class="text-muted" style="font-size:0.85rem;">Configure difficulty, points, time limits, sequence order, lock override, and active state.</p>
          </div>
          <button class="btn btn-primary" id="addLevelBtn">+ Add Level</button>
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Seq</th>
                <th>Challenge Title</th>
                <th>Difficulty</th>
                <th>Points</th>
                <th>Time Limit</th>
                <th>Admin Lock</th>
                <th>Active</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${levels
                .map(
                  (lvl, idx) => `
                <tr>
                  <td class="mono" style="font-weight:700;">#${lvl.level_number}</td>
                  <td><strong>${escapeHtml(lvl.title)}</strong></td>
                  <td>${renderDifficultyBadge(lvl.difficulty)}</td>
                  <td class="mono">${lvl.points}</td>
                  <td class="mono">${lvl.time_limit_minutes}m</td>
                  <td>
                    <button class="btn btn-sm ${lvl.admin_locked ? 'btn-danger' : 'btn-secondary'}" data-lock-id="${lvl.id}">
                      ${lvl.admin_locked ? 'Locked' : 'Unlocked'}
                    </button>
                  </td>
                  <td>
                    <label class="toggle-switch">
                      <input type="checkbox" ${lvl.is_active ? 'checked' : ''} data-active-id="${lvl.id}" />
                      <span class="toggle-slider"></span>
                    </label>
                  </td>
                  <td>
                    <div style="display:flex;gap:0.35rem;flex-wrap:wrap;">
                      <button class="btn btn-ghost btn-sm" ${idx === 0 ? 'disabled' : ''} data-move-up="${lvl.id}" title="Move Earlier">↑</button>
                      <button class="btn btn-ghost btn-sm" ${idx === levels.length - 1 ? 'disabled' : ''} data-move-down="${lvl.id}" title="Move Later">↓</button>
                      <button class="btn btn-secondary btn-sm" data-edit-id="${lvl.id}">Edit</button>
                      <button class="btn btn-danger btn-sm" data-delete-id="${lvl.id}">Delete</button>
                    </div>
                  </td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById('addLevelBtn').onclick = () => openModal(null);
    document.querySelectorAll('[data-edit-id]').forEach((btn) => {
      btn.onclick = () => openModal(btn.getAttribute('data-edit-id'));
    });

    document.querySelectorAll('[data-lock-id]').forEach((btn) => {
      btn.onclick = async () => {
        const lvl = levels.find((l) => l.id === btn.getAttribute('data-lock-id'));
        if (!lvl) return;
        await updateLevelDoc(lvl, { admin_locked: !lvl.admin_locked });
      };
    });

    document.querySelectorAll('[data-active-id]').forEach((chk) => {
      chk.onchange = async () => {
        const lvl = levels.find((l) => l.id === chk.getAttribute('data-active-id'));
        if (!lvl) return;
        await updateLevelDoc(lvl, { is_active: chk.checked });
      };
    });

    document.querySelectorAll('[data-move-up]').forEach((btn) => {
      btn.onclick = () => reorder(btn.getAttribute('data-move-up'), -1);
    });
    document.querySelectorAll('[data-move-down]').forEach((btn) => {
      btn.onclick = () => reorder(btn.getAttribute('data-move-down'), 1);
    });

    document.querySelectorAll('[data-delete-id]').forEach((btn) => {
      btn.onclick = async () => {
        const lvl = levels.find((l) => l.id === btn.getAttribute('data-delete-id'));
        if (!lvl || !confirm(`Delete Level ${lvl.level_number}: ${lvl.title}?`)) return;
        try {
          await apiRequest(`/admin/levels/${lvl.id}`, { method: 'DELETE' });
          showToast('Level deleted.', 'warning');
          await loadAndRender();
        } catch (err) {
          showToast(err.message, 'error');
        }
      };
    });
  }

  async function updateLevelDoc(lvl, overrides) {
    try {
      await apiRequest(`/admin/levels/${lvl.id}`, {
        method: 'PUT',
        body: {
          level_number: lvl.level_number,
          question_id: lvl.question_id,
          difficulty: lvl.difficulty,
          points: lvl.points,
          time_limit_minutes: lvl.time_limit_minutes,
          is_active: lvl.is_active,
          admin_locked: lvl.admin_locked,
          ...overrides,
        },
      });
      showToast(`Level ${lvl.level_number} updated.`, 'success');
      await loadAndRender();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function reorder(levelId, dir) {
    const ids = levels.map((l) => l.id);
    const idx = ids.indexOf(levelId);
    const swapIdx = idx + dir;
    if (idx < 0 || swapIdx < 0 || swapIdx >= ids.length) return;
    [ids[idx], ids[swapIdx]] = [ids[swapIdx], ids[idx]];
    try {
      await apiRequest('/admin/levels/reorder', {
        method: 'POST',
        body: { ordered_level_ids: ids },
      });
      await loadAndRender();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function openModal(levelId) {
    const qSelect = document.getElementById('lvlQuestion');
    qSelect.innerHTML = questions
      .map((q) => `<option value="${q.id}">${escapeHtml(q.title)} (${q.difficulty})</option>`)
      .join('');

    if (levelId) {
      const lvl = levels.find((l) => l.id === levelId);
      document.getElementById('levelModalTitle').textContent = `Edit Level ${lvl.level_number}`;
      document.getElementById('lvlId').value = lvl.id;
      document.getElementById('lvlNumber').value = lvl.level_number;
      document.getElementById('lvlDifficulty').value = lvl.difficulty;
      document.getElementById('lvlQuestion').value = lvl.question_id;
      document.getElementById('lvlPoints').value = lvl.points;
      document.getElementById('lvlTime').value = lvl.time_limit_minutes;
    } else {
      const nextNum = levels.length ? Math.max(...levels.map((l) => l.level_number)) + 1 : 1;
      document.getElementById('levelModalTitle').textContent = 'Add New Level';
      document.getElementById('lvlId').value = '';
      document.getElementById('lvlNumber').value = nextNum;
      document.getElementById('lvlDifficulty').value = 'Easy';
      document.getElementById('lvlPoints').value = 100;
      document.getElementById('lvlTime').value = 15;
    }
    modal.classList.add('open');
  }

  document.getElementById('closeLevelModal').onclick = () => modal.classList.remove('open');
  document.getElementById('cancelLevelBtn').onclick = () => modal.classList.remove('open');

  document.getElementById('levelForm').onsubmit = async (e) => {
    e.preventDefault();
    const id = document.getElementById('lvlId').value;
    const existing = levels.find((l) => l.id === id);
    const body = {
      level_number: Number(document.getElementById('lvlNumber').value),
      question_id: document.getElementById('lvlQuestion').value,
      difficulty: document.getElementById('lvlDifficulty').value,
      points: Number(document.getElementById('lvlPoints').value),
      time_limit_minutes: Number(document.getElementById('lvlTime').value),
      is_active: existing ? existing.is_active : true,
      admin_locked: existing ? existing.admin_locked : false,
    };

    try {
      if (id) {
        await apiRequest(`/admin/levels/${id}`, { method: 'PUT', body });
      } else {
        await apiRequest('/admin/levels', { method: 'POST', body });
      }
      modal.classList.remove('open');
      showToast('Level configuration saved.', 'success');
      await loadAndRender();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  await loadAndRender();
}

initAdminLevels();
