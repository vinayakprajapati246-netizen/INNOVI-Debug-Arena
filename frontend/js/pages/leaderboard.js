import { apiRequest } from '../api.js';
import {
  escapeHtml,
  formatDuration,
  getInitials,
  mountParticipantShell,
  showToast,
} from '../ui.js';

async function initLeaderboard() {
  const shell = await mountParticipantShell({
    activeNav: 'leaderboard',
    pageTitle: 'Live Leaderboard',
  });
  if (!shell) return;

  const { user, contentEl, updateTopbar } = shell;
  let allRows = [];
  let myRow = null;
  let searchQuery = '';

  function renderTable() {
    const q = searchQuery.trim().toLowerCase();
    const filtered = allRows.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        (r.college || '').toLowerCase().includes(q)
    );

    const tbody = document.getElementById('leaderboardTableBody');
    if (!tbody) return;
    tbody.innerHTML =
      filtered.length === 0
        ? `<tr><td colspan="7" class="empty-state">No participants match "${escapeHtml(searchQuery)}".</td></tr>`
        : filtered
            .map(
              (r) => `
          <tr class="${r.user_id === user.id ? 'row-highlight' : ''}">
            <td class="mono" style="font-weight:700;">#${r.rank}</td>
            <td>
              <div style="display:flex;align-items:center;gap:0.65rem;">
                <div class="avatar-circle" style="width:30px;height:30px;font-size:0.74rem;">${escapeHtml(getInitials(r.name))}</div>
                <div style="font-weight:600;">${escapeHtml(r.name)} ${r.user_id === user.id ? '<span class="badge badge-info">You</span>' : ''}</div>
              </div>
            </td>
            <td class="text-muted">${escapeHtml(r.college)}</td>
            <td class="mono" style="font-weight:700;color:var(--blue-bright);">${r.total_points}</td>
            <td>${r.completed_levels} / 15</td>
            <td>${r.accuracy}%</td>
            <td class="mono text-muted">${formatDuration(r.total_time_seconds)}</td>
          </tr>`
            )
            .join('');
  }

  try {
    const [lbRes, meRes, dashRes] = await Promise.all([
      apiRequest('/leaderboard'),
      apiRequest('/leaderboard/me'),
      apiRequest('/participant/dashboard'),
    ]);

    allRows = lbRes.rankings || [];
    myRow = meRes.my_rank;
    updateTopbar({
      status: dashRes.competition_status,
      endTimestamp: dashRes.end_timestamp,
      points: dashRes.total_points,
    });

    const top3 = allRows.slice(0, 3);
    contentEl.innerHTML = `
      <section class="podium-grid">
        ${top3
          .map(
            (p) => `
          <div class="podium-card rank-${p.rank}">
            <div class="podium-medal">#${p.rank}</div>
            <h3 style="font-size:1.12rem;margin-bottom:0.2rem;">${escapeHtml(p.name)}</h3>
            <p class="text-muted" style="font-size:0.83rem;margin-bottom:0.85rem;">${escapeHtml(p.college)}</p>
            <div class="kpi-value text-gradient" style="font-size:1.65rem;">${p.total_points} pts</div>
            <div style="margin-top:0.55rem;font-size:0.82rem;color:var(--text-secondary);">
              ${p.completed_levels} levels • ${formatDuration(p.total_time_seconds)}
            </div>
          </div>`
          )
          .join('')}
      </section>

      ${
        myRow
          ? `<section class="card" style="border-color:rgba(59,130,246,0.45);background:linear-gradient(90deg,rgba(59,130,246,0.14),rgba(139,92,246,0.1));">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:1rem;flex-wrap:wrap;">
                <div style="display:flex;align-items:center;gap:1rem;">
                  <div class="badge badge-info" style="font-size:0.92rem;padding:0.45rem 0.9rem;">My Rank: #${myRow.rank}</div>
                  <div>
                    <div style="font-weight:700;">${escapeHtml(myRow.name)}</div>
                    <div class="text-muted" style="font-size:0.84rem;">${escapeHtml(myRow.college)}</div>
                  </div>
                </div>
                <div style="display:flex;gap:1.5rem;flex-wrap:wrap;">
                  <div><span class="text-muted" style="font-size:0.8rem;">Points</span><div class="mono" style="font-weight:700;">${myRow.total_points}</div></div>
                  <div><span class="text-muted" style="font-size:0.8rem;">Levels</span><div class="mono" style="font-weight:700;">${myRow.completed_levels}/15</div></div>
                  <div><span class="text-muted" style="font-size:0.8rem;">Accuracy</span><div class="mono" style="font-weight:700;">${myRow.accuracy}%</div></div>
                  <div><span class="text-muted" style="font-size:0.8rem;">Time</span><div class="mono" style="font-weight:700;">${formatDuration(myRow.total_time_seconds)}</div></div>
                </div>
              </div>
            </section>`
          : ''
      }

      <section class="card">
        <div class="toolbar">
          <div>
            <h2 style="font-size:1.15rem;">Full Competition Rankings</h2>
            <p class="text-muted" style="font-size:0.83rem;">Sorted by highest total score, then lowest total completion time.</p>
          </div>
          <input class="form-control" id="leaderboardSearch" type="search" placeholder="Search participant or college..." style="max-width:290px;" />
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Rank</th>
                <th>Participant</th>
                <th>College</th>
                <th>Total Points</th>
                <th>Completed</th>
                <th>Accuracy</th>
                <th>Completion Time</th>
              </tr>
            </thead>
            <tbody id="leaderboardTableBody"></tbody>
          </table>
        </div>
      </section>
    `;

    renderTable();
    document.getElementById('leaderboardSearch').addEventListener('input', (e) => {
      searchQuery = e.target.value;
      renderTable();
    });
  } catch (err) {
    showToast(err.message, 'error', 'Leaderboard Load Error');
    contentEl.innerHTML = `<div class="card"><div class="empty-state text-danger">${escapeHtml(err.message)}</div></div>`;
  }
}

initLeaderboard();
