import { apiRequest } from '../api.js';
import {
  badgeIconForId,
  escapeHtml,
  formatDuration,
  formatRelativeTime,
  getInitials,
  icon,
  mountParticipantShell,
  showToast,
} from '../ui.js';

async function initProfile() {
  const shell = await mountParticipantShell({
    activeNav: 'profile',
    pageTitle: 'Profile & Achievements',
  });
  if (!shell) return;

  const { contentEl, updateTopbar } = shell;
  try {
    const [data, dashRes] = await Promise.all([
      apiRequest('/participant/profile'),
      apiRequest('/participant/dashboard'),
    ]);

    updateTopbar({
      status: dashRes.competition_status,
      endTimestamp: dashRes.end_timestamp,
      points: data.total_points,
    });

    const user = data.user;
    const subs = data.submissions || [];
    const achievements = data.achievements || [];

    contentEl.innerHTML = `
      <section class="card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:1.5rem;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:1.25rem;">
            <div class="avatar-circle lg">${escapeHtml(getInitials(user.name))}</div>
            <div>
              <h2 style="font-size:1.45rem;margin-bottom:0.2rem;">${escapeHtml(user.name)}</h2>
              <p class="text-muted" style="font-size:0.9rem;">${escapeHtml(user.email)}</p>
              <div style="display:flex;gap:0.5rem;flex-wrap:wrap;margin-top:0.5rem;">
                <span class="badge badge-info">${escapeHtml(user.college)}</span>
                <span class="badge badge-purple">${escapeHtml(user.department)}</span>
              </div>
            </div>
          </div>
          <div style="display:flex;gap:1.5rem;flex-wrap:wrap;">
            <div><div class="text-muted" style="font-size:0.78rem;">TOTAL POINTS</div><div class="kpi-value text-gradient">${data.total_points}</div></div>
            <div><div class="text-muted" style="font-size:0.78rem;">RANK</div><div class="kpi-value">${data.current_rank ? `#${data.current_rank}` : '—'}</div></div>
            <div><div class="text-muted" style="font-size:0.78rem;">ACCURACY</div><div class="kpi-value">${data.accuracy}%</div></div>
            <div><div class="text-muted" style="font-size:0.78rem;">TOTAL TIME</div><div class="kpi-value" style="font-size:1.35rem;">${formatDuration(data.total_time_seconds)}</div></div>
          </div>
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <div>
            <div class="card-title">Achievement Badges</div>
            <div class="card-subtitle">Milestones automatically unlocked as you progress</div>
          </div>
        </div>
        <div class="badges-grid">
          ${achievements
            .map(
              (b) => `
            <div class="achievement-card ${b.unlocked ? 'unlocked' : 'locked'}">
              <div class="achievement-icon">${icon(badgeIconForId(b.id), 20)}</div>
              <div>
                <div style="font-weight:700;font-size:0.95rem;margin-bottom:0.2rem;">${escapeHtml(b.name)}</div>
                <div class="text-muted" style="font-size:0.82rem;margin-bottom:0.4rem;">${escapeHtml(b.description)}</div>
                <span class="badge ${b.unlocked ? 'badge-success' : 'badge-locked'}">${b.unlocked ? 'Unlocked' : 'Locked'}</span>
              </div>
            </div>`
            )
            .join('')}
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <div class="card-title">Submission History (${subs.length})</div>
        </div>
        ${
          subs.length === 0
            ? `<div class="empty-state">No submissions recorded yet.</div>`
            : `<div class="table-wrap">
                <table class="data-table">
                  <thead>
                    <tr>
                      <th>Level</th>
                      <th>Challenge</th>
                      <th>Language</th>
                      <th>Status</th>
                      <th>Test Cases</th>
                      <th>Runtime</th>
                      <th>Points</th>
                      <th>Submitted</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${subs
                      .map(
                        (s) => `
                      <tr>
                        <td class="mono">L${s.level_number}</td>
                        <td>${escapeHtml(s.question_title)}</td>
                        <td><span class="badge badge-info">${escapeHtml(String(s.language).toUpperCase())}</span></td>
                        <td><span class="badge ${s.status === 'Accepted' ? 'badge-success' : 'badge-danger'}">${escapeHtml(s.status)}</span></td>
                        <td class="mono">${escapeHtml(s.passed_tests)}</td>
                        <td class="mono text-muted">${s.execution_time_ms} ms</td>
                        <td class="mono">${s.points_awarded > 0 ? `+${s.points_awarded}` : '0'}</td>
                        <td class="text-muted" style="font-size:0.82rem;">${formatRelativeTime(s.created_at)}</td>
                      </tr>`
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>`
        }
      </section>
    `;
  } catch (err) {
    showToast(err.message, 'error', 'Profile Load Error');
    contentEl.innerHTML = `<div class="card"><div class="empty-state text-danger">${escapeHtml(err.message)}</div></div>`;
  }
}

initProfile();
