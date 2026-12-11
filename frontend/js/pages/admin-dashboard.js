import { apiRequest } from '../api.js';
import {
  escapeHtml,
  formatDuration,
  formatRelativeTime,
  getCompetitionStatusBadge,
  icon,
  mountAdminShell,
  renderBarChart,
  renderDonutChart,
  showToast,
} from '../ui.js';

async function initAdminDashboard() {
  const shell = await mountAdminShell({
    activeNav: 'dashboard',
    pageTitle: 'Admin Overview',
  });
  if (!shell) return;

  const { contentEl, setStatusBadge } = shell;
  try {
    const data = await apiRequest('/admin/dashboard');
    setStatusBadge(data.competition_status);

    const top5 = data.top_five || [];
    const recentSubs = data.recent_activity || [];
    const verdicts = data.verdict_counts || { accepted: 0, failed: 0 };
    const funnel = data.level_solve_counts || [];

    contentEl.innerHTML = `
      <section class="hero-banner" style="border-color:rgba(168,85,247,0.38);">
        <div>
          <div style="display:flex;align-items:center;gap:0.65rem;margin-bottom:0.55rem;">
            ${getCompetitionStatusBadge(data.competition_status)}
            <span class="badge badge-info">Registrations: ${data.registrations_open ? 'Open' : 'Closed'}</span>
          </div>
          <h2 style="font-size:1.65rem;margin-bottom:0.35rem;">INNOVI Debug Arena Control Center</h2>
          <p class="text-muted" style="font-size:0.93rem;">Monitor live participation, manage 15 sequential levels, curate hidden test cases, and control competition state.</p>
        </div>
        <div style="display:flex;gap:0.75rem;flex-wrap:wrap;">
          <a href="questions.html" class="btn btn-primary">+ Manage Questions</a>
          <a href="settings.html" class="btn btn-secondary">Competition Controls</a>
        </div>
      </section>

      <section class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">Registered Coders</span><div class="kpi-icon">${icon('users')}</div></div>
          <div class="kpi-value">${data.total_participants}</div>
          <div class="kpi-meta">${data.active_participants} active • ${data.total_participants - data.active_participants} blocked</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">Active Challenges</span><div class="kpi-icon purple">${icon('levels')}</div></div>
          <div class="kpi-value">${data.total_challenges}</div>
          <div class="kpi-meta">${data.total_questions} questions in bank</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">Level Solves</span><div class="kpi-icon green">${icon('check')}</div></div>
          <div class="kpi-value">${data.completed_challenges}</div>
          <div class="kpi-meta">Cumulative completions</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">Total Submissions</span><div class="kpi-icon amber">${icon('code')}</div></div>
          <div class="kpi-value">${data.total_submissions}</div>
          <div class="kpi-meta">${verdicts.accepted} accepted • ${verdicts.failed} rejected</div>
        </div>
      </section>

      <section class="grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">Level Completion Funnel (L1–L10)</div>
              <div class="card-subtitle">Participants who solved each sequential level</div>
            </div>
          </div>
          <div class="chart-container" id="funnelChart"></div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">Submission Verdict Distribution</div>
              <div class="card-subtitle">Accepted vs Rejected attempts</div>
            </div>
          </div>
          <div class="chart-container" id="verdictChart"></div>
        </div>
      </section>

      <section class="grid-dashboard">
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">Top 5 Participants</div>
              <div class="card-subtitle">Live podium standings</div>
            </div>
            <a href="leaderboard.html" class="btn btn-ghost btn-sm">Export / Manage →</a>
          </div>
          ${
            top5.length === 0
              ? `<div class="empty-state">No participants registered yet.</div>`
              : `<div class="table-wrap">
                  <table class="data-table">
                    <thead>
                      <tr><th>Rank</th><th>Name</th><th>College</th><th>Score</th><th>Solved</th><th>Time</th></tr>
                    </thead>
                    <tbody>
                      ${top5
                        .map(
                          (r) => `
                        <tr>
                          <td class="mono" style="font-weight:700;">#${r.rank}</td>
                          <td><strong>${escapeHtml(r.name)}</strong></td>
                          <td class="text-muted">${escapeHtml(r.college)}</td>
                          <td class="mono" style="color:var(--blue-bright);font-weight:700;">${r.total_points}</td>
                          <td>${r.completed_levels}/15</td>
                          <td class="mono text-muted">${formatDuration(r.total_time_seconds)}</td>
                        </tr>`
                        )
                        .join('')}
                    </tbody>
                  </table>
                </div>`
          }
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">Recent Participant Activity</div>
              <div class="card-subtitle">Latest code evaluations</div>
            </div>
          </div>
          <div style="display:flex;flex-direction:column;gap:0.7rem;">
            ${
              recentSubs.length === 0
                ? `<div class="empty-state">No submissions yet.</div>`
                : recentSubs
                    .map(
                      (s) => `
                  <div class="testcase-row" style="margin:0;">
                    <div>
                      <div style="font-weight:600;font-size:0.88rem;">${escapeHtml(s.user_name)} • L${s.level_number}</div>
                      <div class="text-muted" style="font-size:0.78rem;">${escapeHtml(String(s.language).toUpperCase())} • ${formatRelativeTime(s.created_at)}</div>
                    </div>
                    <span class="badge ${s.status === 'Accepted' ? 'badge-success' : 'badge-danger'}">${escapeHtml(s.status)}</span>
                  </div>`
                    )
                    .join('')
            }
          </div>
        </div>
      </section>
    `;

    renderBarChart(document.getElementById('funnelChart'), funnel);
    renderDonutChart(
      document.getElementById('verdictChart'),
      [
        { label: 'Accepted', value: verdicts.accepted, color: '#10b981' },
        { label: 'Wrong / Error', value: verdicts.failed, color: '#ef4444' },
      ],
      'Submissions',
      String(data.total_submissions)
    );
  } catch (err) {
    showToast(err.message, 'error', 'Admin Overview Error');
    contentEl.innerHTML = `<div class="card"><div class="empty-state text-danger">${escapeHtml(err.message)}</div></div>`;
  }
}

initAdminDashboard();
