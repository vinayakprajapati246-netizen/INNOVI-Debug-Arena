import { apiDownloadBlob, apiRequest } from '../api.js';
import { escapeHtml, formatDuration, mountAdminShell, showToast } from '../ui.js';

async function initAdminLeaderboard() {
  const shell = await mountAdminShell({
    activeNav: 'leaderboard',
    pageTitle: 'Leaderboard & Export',
  });
  if (!shell) return;

  const { contentEl } = shell;
  const resetModal = document.getElementById('resetLbModal');
  let search = '';
  let rows = [];
  let archivesCount = 0;

  async function loadAndRender() {
    try {
      const [lbRes, dashRes] = await Promise.all([
        apiRequest('/leaderboard'),
        apiRequest('/admin/dashboard'),
      ]);
      rows = lbRes.rankings || [];
      archivesCount = dashRes.archives_count || 0;
      render();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function render() {
    const q = search.toLowerCase();
    const filtered = rows.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        (r.college || '').toLowerCase().includes(q)
    );

    contentEl.innerHTML = `
      <div class="card">
        <div class="toolbar">
          <div>
            <h2 style="font-size:1.2rem;">Official Standings (${rows.length} Participants)</h2>
            <p class="text-muted" style="font-size:0.84rem;">Archived snapshots preserved: ${archivesCount}</p>
          </div>
          <div style="display:flex;gap:0.65rem;flex-wrap:wrap;">
            <input class="form-control" id="adminLbSearch" type="search" value="${escapeHtml(search)}" placeholder="Search participant or college..." style="width:230px;" />
            <button class="btn btn-secondary" id="exportCsvBtn">Export CSV</button>
            <button class="btn btn-danger" id="openResetLbBtn">Reset Leaderboard</button>
          </div>
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Rank</th>
                <th>Participant</th>
                <th>College</th>
                <th>Dept</th>
                <th>Total Points</th>
                <th>Completed</th>
                <th>Accuracy</th>
                <th>Time</th>
              </tr>
            </thead>
            <tbody>
              ${
                filtered.length === 0
                  ? `<tr><td colspan="8" class="empty-state">No participants found.</td></tr>`
                  : filtered
                      .map(
                        (r) => `
                    <tr>
                      <td class="mono" style="font-weight:700;">#${r.rank}</td>
                      <td><strong>${escapeHtml(r.name)}</strong></td>
                      <td class="text-muted">${escapeHtml(r.college)}</td>
                      <td class="text-muted">${escapeHtml(r.department)}</td>
                      <td class="mono" style="color:var(--blue-bright);font-weight:700;">${r.total_points}</td>
                      <td>${r.completed_levels}/15</td>
                      <td>${r.accuracy}%</td>
                      <td class="mono">${formatDuration(r.total_time_seconds)}</td>
                    </tr>`
                      )
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById('adminLbSearch').oninput = (e) => {
      search = e.target.value;
      render();
      const inp = document.getElementById('adminLbSearch');
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    };

    document.getElementById('exportCsvBtn').onclick = async () => {
      try {
        await apiDownloadBlob('/admin/leaderboard/export', 'innovi_leaderboard.csv');
        showToast('Leaderboard CSV exported.', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    };

    document.getElementById('openResetLbBtn').onclick = () => {
      document.getElementById('resetPhraseInput').value = '';
      resetModal.classList.add('open');
    };
  }

  document.getElementById('closeResetLbModal').onclick = () => resetModal.classList.remove('open');
  document.getElementById('cancelResetLbBtn').onclick = () => resetModal.classList.remove('open');

  document.getElementById('confirmResetLbBtn').onclick = async () => {
    const phrase = document.getElementById('resetPhraseInput').value.trim();
    if (phrase !== 'RESET ARENA') {
      showToast('Type RESET ARENA exactly to confirm.', 'error');
      return;
    }
    try {
      await apiRequest('/admin/leaderboard/reset', {
        method: 'POST',
        body: {
          confirmation_phrase: phrase,
          archive_snapshot: document.getElementById('archiveSnapshotCheck').checked,
        },
      });
      resetModal.classList.remove('open');
      showToast('Leaderboard reset completed.', 'warning');
      await loadAndRender();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  await loadAndRender();
}

initAdminLeaderboard();
