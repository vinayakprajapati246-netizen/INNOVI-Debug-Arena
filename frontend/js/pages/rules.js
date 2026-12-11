import { apiRequest, getStoredSession } from '../api.js';
import { escapeHtml, mountParticipantShell } from '../ui.js';

function renderRulesMarkup(rules) {
  return `
    <div class="card">
      <div class="card-header">
        <div>
          <h2 style="font-size:1.35rem;">Official Competition Rules & Guidelines</h2>
          <p class="card-subtitle">Managed by the INNOVI Debug Arena Organizing Committee</p>
        </div>
        <span class="badge badge-info">Individual Participation</span>
      </div>
      <div style="display:grid;gap:0.85rem;">
        ${rules
          .map(
            (rule, idx) => `
          <div style="display:flex;gap:1rem;align-items:flex-start;padding:0.95rem 1.1rem;border-radius:var(--radius-md);background:rgba(5,8,17,0.55);border:1px solid var(--border-subtle);">
            <span class="level-num-pill" style="flex-shrink:0;">#${String(idx + 1).padStart(2, '0')}</span>
            <div style="font-size:0.95rem;color:var(--text-primary);">${escapeHtml(rule)}</div>
          </div>`
          )
          .join('')}
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <h3 style="margin-bottom:0.75rem;">Scoring Breakdown</h3>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Difficulty</th><th>Levels</th><th>Base Points</th><th>1st Attempt Bonus</th></tr>
            </thead>
            <tbody>
              <tr><td><span class="badge badge-easy">Easy</span></td><td>1 – 5</td><td class="mono">100 pts</td><td class="mono text-success">+20 pts</td></tr>
              <tr><td><span class="badge badge-medium">Medium</span></td><td>6 – 10</td><td class="mono">200 pts</td><td class="mono text-success">+20 pts</td></tr>
              <tr><td><span class="badge badge-hard">Hard</span></td><td>11 – 15</td><td class="mono">300 pts</td><td class="mono text-success">+20 pts</td></tr>
            </tbody>
          </table>
        </div>
      </div>
      <div class="card">
        <h3 style="margin-bottom:0.75rem;">Important Notes</h3>
        <ul style="list-style:none;display:flex;flex-direction:column;gap:0.65rem;color:var(--text-secondary);font-size:0.92rem;">
          <li>• Maximum base score across all 15 levels is <strong>3,000 points</strong>.</li>
          <li>• Maximum achievable bonus points (all 15 on first try without hints) is <strong>+300 points</strong>.</li>
          <li>• Bonus points never unlock levels or bypass sequential progression.</li>
          <li>• Ties on the leaderboard break strictly by lower cumulative completion time.</li>
        </ul>
      </div>
    </div>
  `;
}

async function initRules() {
  const root = document.getElementById('rulesRoot');
  const session = getStoredSession();
  let rules = [];

  try {
    const res = await apiRequest('/participant/rules', { auth: false });
    rules = res.rules || [];
  } catch {
    rules = ['Unable to load rules from server. Please check API connection.'];
  }

  if (session?.accessToken && session?.user?.role === 'participant') {
    root.innerHTML = `<div class="app-shell" id="appShell"></div>`;
    const shell = await mountParticipantShell({
      activeNav: 'rules',
      pageTitle: 'Competition Rules',
    });
    if (shell) {
      shell.contentEl.innerHTML = renderRulesMarkup(rules);
      apiRequest('/participant/dashboard')
        .then((d) =>
          shell.updateTopbar({
            status: d.competition_status,
            endTimestamp: d.end_timestamp,
            points: d.total_points,
          })
        )
        .catch(() => {});
    }
  } else {
    root.innerHTML = `
      <header class="landing-nav">
        <a href="index.html" style="display:flex;align-items:center;gap:0.75rem;">
          <div class="brand-logo">&lt;/&gt;</div>
          <div>
            <div class="brand-name">INNOVI Debug Arena</div>
            <div class="brand-sub">Official Rules</div>
          </div>
        </a>
        <div style="display:flex;gap:0.65rem;">
          <a href="index.html" class="btn btn-ghost btn-sm">Home</a>
          <a href="login.html" class="btn btn-secondary btn-sm">Login</a>
          <a href="register.html" class="btn btn-primary btn-sm">Register</a>
        </div>
      </header>
      <main class="landing-section" style="padding-top:2rem;display:flex;flex-direction:column;gap:1.5rem;">
        ${renderRulesMarkup(rules)}
      </main>
    `;
  }
}

initRules();
