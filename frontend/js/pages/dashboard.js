import { apiRequest } from '../api.js';
import {
  badgeIconForId,
  escapeHtml,
  formatRelativeTime,
  icon,
  mountParticipantShell,
  renderBarChart,
  showToast,
} from '../ui.js';

async function initDashboard() {
  const shell = await mountParticipantShell({
    activeNav: 'dashboard',
    pageTitle: 'Participant Dashboard',
  });
  if (!shell) return;

  const { contentEl, updateTopbar } = shell;
  try {
    const data = await apiRequest('/participant/dashboard');
    const user = data.user;
    updateTopbar({
      status: data.competition_status,
      endTimestamp: data.end_timestamp,
      points: data.total_points,
    });

    const recentSubs = data.recent_submissions || [];
    const achievements = data.achievements || [];
    const unlockedCount = achievements.filter((a) => a.unlocked).length;
    const tierCounts = data.tier_counts || { Easy: 0, Medium: 0, Hard: 0 };

    contentEl.innerHTML = `
      <section class="hero-banner">
        <div style="max-width:650px;position:relative;z-index:1;">
          <div style="display:flex;align-items:center;gap:0.6rem;margin-bottom:0.65rem;flex-wrap:wrap;">
            <span class="badge badge-info">Current Unlocked: Level ${data.current_unlocked_level}</span>
            <span class="badge badge-purple">${escapeHtml(user.college)}</span>
          </div>
          <h2 style="font-size:clamp(1.5rem, 2.8vw, 2.1rem);margin-bottom:0.45rem;">
            Welcome back, <span class="text-gradient">${escapeHtml(user.name)}</span>
          </h2>
          <p class="text-muted" style="font-size:0.95rem;margin-bottom:1.15rem;">
            You have solved <strong>${data.completed_count} of ${data.total_levels}</strong> debugging challenges.
            ${
              data.remaining_levels > 0
                ? `Jump straight into Level ${data.current_unlocked_level} to unlock the next stage.`
                : 'All 15 levels conquered!'
            }
          </p>
          <div style="display:flex;align-items:center;gap:1rem;flex-wrap:wrap;">
            <a href="challenge.html?level=${data.current_unlocked_level}" class="btn btn-primary btn-lg">
              ${icon('code', 18)} Continue Challenge (Level ${data.current_unlocked_level})
            </a>
            <a href="levels.html" class="btn btn-secondary">View All ${data.total_levels} Levels</a>
          </div>
        </div>

        <div style="min-width:220px;position:relative;z-index:1;">
          <div style="display:flex;justify-content:space-between;font-size:0.84rem;margin-bottom:0.45rem;">
            <span class="text-muted">Overall Progress</span>
            <strong>${data.progress_percent}%</strong>
          </div>
          <div class="progress-bar-wrap" style="height:12px;margin-bottom:0.75rem;">
            <div class="progress-bar-fill" style="width:${data.progress_percent}%;"></div>
          </div>
          <div style="font-size:0.82rem;color:var(--text-secondary);">
            ${data.remaining_levels} level${data.remaining_levels === 1 ? '' : 's'} remaining • Max Base: 3,000 pts
          </div>
        </div>
      </section>

      <section class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Total Points</span>
            <div class="kpi-icon">${icon('zap')}</div>
          </div>
          <div class="kpi-value text-gradient">${data.total_points}</div>
          <div class="kpi-meta">Includes first-attempt bonuses</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Current Rank</span>
            <div class="kpi-icon purple">${icon('trophy')}</div>
          </div>
          <div class="kpi-value">${data.current_rank ? `#${data.current_rank}` : '—'}</div>
          <div class="kpi-meta">Out of ${data.total_participants} participants</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Completed Levels</span>
            <div class="kpi-icon green">${icon('check')}</div>
          </div>
          <div class="kpi-value">${data.completed_count} / ${data.total_levels}</div>
          <div class="kpi-meta">${data.remaining_levels} remaining</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Accuracy</span>
            <div class="kpi-icon amber">${icon('target')}</div>
          </div>
          <div class="kpi-value">${data.accuracy}%</div>
          <div class="kpi-meta">Verified across submissions</div>
        </div>
      </section>

      <section class="grid-dashboard">
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">Recent Submissions</div>
              <div class="card-subtitle">Your latest verification runs across languages</div>
            </div>
            <a href="profile.html" class="btn btn-ghost btn-sm">Full History →</a>
          </div>
          ${
            recentSubs.length === 0
              ? `<div class="empty-state">No submissions yet. Open Level 1 to start debugging!</div>`
              : `
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Level</th>
                    <th>Challenge</th>
                    <th>Lang</th>
                    <th>Status</th>
                    <th>Points</th>
                    <th>When</th>
                  </tr>
                </thead>
                <tbody>
                  ${recentSubs
                    .map(
                      (s) => `
                    <tr>
                      <td class="mono">L${s.level_number}</td>
                      <td>${escapeHtml(s.question_title)}</td>
                      <td><span class="badge badge-info">${escapeHtml(String(s.language).toUpperCase())}</span></td>
                      <td><span class="badge ${s.status === 'Accepted' ? 'badge-success' : 'badge-danger'}">${escapeHtml(s.status)}</span></td>
                      <td class="mono">${s.points_awarded > 0 ? `+${s.points_awarded}` : '0'}</td>
                      <td class="text-muted" style="font-size:0.8rem;">${formatRelativeTime(s.created_at)}</td>
                    </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>`
          }
        </div>

        <div style="display:flex;flex-direction:column;gap:1.25rem;">
          <div class="card">
            <div class="card-header">
              <div>
                <div class="card-title">Tier Breakdown</div>
                <div class="card-subtitle">Completed levels per difficulty</div>
              </div>
            </div>
            <div class="chart-container" id="tierChart"></div>
          </div>

          <div class="card">
            <div class="card-header">
              <div>
                <div class="card-title">Achievement Badges (${unlockedCount}/${achievements.length})</div>
              </div>
              <a href="profile.html" class="btn btn-ghost btn-sm">View All</a>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:0.6rem;">
              ${achievements
                .map(
                  (b) => `
                <span class="badge ${b.unlocked ? 'badge-purple' : 'badge-locked'}" title="${escapeHtml(b.description)}">
                  ${icon(badgeIconForId(b.id), 13)} ${escapeHtml(b.name)}
                </span>`
                )
                .join('')}
            </div>
          </div>
        </div>
      </section>
    `;

    renderBarChart(document.getElementById('tierChart'), [
      { label: 'Easy (5)', value: tierCounts.Easy || 0, color: 'linear-gradient(180deg,#10b981,#059669)' },
      { label: 'Medium (5)', value: tierCounts.Medium || 0, color: 'linear-gradient(180deg,#f59e0b,#d97706)' },
      { label: 'Hard (5)', value: tierCounts.Hard || 0, color: 'linear-gradient(180deg,#f43f5e,#e11d48)' },
    ]);
  } catch (err) {
    showToast(err.message, 'error', 'Dashboard Load Error');
    contentEl.innerHTML = `<div class="card"><div class="empty-state text-danger">${escapeHtml(err.message)}</div></div>`;
  }
}

initDashboard();
