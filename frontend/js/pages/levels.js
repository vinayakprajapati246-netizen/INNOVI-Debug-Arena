import { apiRequest } from '../api.js';
import {
  escapeHtml,
  icon,
  mountParticipantShell,
  renderDifficultyBadge,
  showToast,
} from '../ui.js';

async function initLevels() {
  const shell = await mountParticipantShell({
    activeNav: 'levels',
    pageTitle: '15 Sequential Levels',
  });
  if (!shell) return;

  const { contentEl, updateTopbar } = shell;
  let activeFilter = 'All';
  let levelsData = [];
  let currentUnlockedLevel = 1;

  const statusMeta = {
    locked: { label: 'Locked', badge: 'badge-locked', btnText: 'Locked', icon: 'lock' },
    available: { label: 'Available', badge: 'badge-info', btnText: 'Start Debugging', icon: 'code' },
    in_progress: { label: 'In Progress', badge: 'badge-purple', btnText: 'Resume Level', icon: 'zap' },
    completed: { label: 'Completed', badge: 'badge-success', btnText: 'Review / Practice', icon: 'check' },
  };

  function render() {
    const completedCount = levelsData.filter((l) => l.status === 'completed').length;
    const totalCount = levelsData.length || 15;
    const progressPercent = totalCount ? Math.round((completedCount / totalCount) * 100) : 0;

    const filtered = levelsData.filter((lvl) => {
      if (activeFilter === 'All') return true;
      if (['Easy', 'Medium', 'Hard'].includes(activeFilter)) return lvl.difficulty === activeFilter;
      if (activeFilter === 'Unlocked') return lvl.status !== 'locked';
      if (activeFilter === 'Completed') return lvl.status === 'completed';
      return true;
    });

    contentEl.innerHTML = `
      <div class="card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:1rem;flex-wrap:wrap;margin-bottom:1rem;">
          <div>
            <h2 style="font-size:1.3rem;">Sequential Challenge Progression</h2>
            <p class="text-muted" style="font-size:0.9rem;">
              Complete Level N to unlock Level N+1. Base Score: <strong>${completedCount} / ${totalCount}</strong> solved • Max Base: 3,000 pts (+20 first-attempt bonus per level).
            </p>
          </div>
          <a href="challenge.html?level=${currentUnlockedLevel}" class="btn btn-primary">
            Continue Level ${currentUnlockedLevel} →
          </a>
        </div>
        <div class="progress-bar-wrap">
          <div class="progress-bar-fill" style="width:${progressPercent}%;"></div>
        </div>
      </div>

      <div class="toolbar">
        <div class="pill-tabs" id="levelFilterTabs">
          ${['All', 'Easy', 'Medium', 'Hard', 'Unlocked', 'Completed']
            .map(
              (tab) =>
                `<button class="pill-tab ${activeFilter === tab ? 'active' : ''}" data-filter="${tab}">${tab}</button>`
            )
            .join('')}
        </div>
        <div class="text-muted" style="font-size:0.85rem;">
          Showing ${filtered.length} of ${levelsData.length} active levels
        </div>
      </div>

      <div class="levels-grid">
        ${filtered
          .map((lvl) => {
            const meta = statusMeta[lvl.status] || statusMeta.locked;
            return `
              <article class="level-card status-${lvl.status}">
                <div>
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;margin-bottom:0.85rem;">
                    <span class="level-num-pill">LEVEL ${String(lvl.level_number).padStart(2, '0')}</span>
                    ${renderDifficultyBadge(lvl.difficulty)}
                  </div>
                  <h3 style="font-size:1.08rem;margin-bottom:0.45rem;">
                    ${escapeHtml(lvl.title)}
                  </h3>
                  <div style="display:flex;flex-wrap:wrap;gap:0.45rem;margin-bottom:0.8rem;">
                    <span class="badge ${meta.badge}">${icon(meta.icon, 12)} ${meta.label}</span>
                    <span class="badge badge-info">${lvl.points} pts</span>
                    <span class="badge badge-locked">${lvl.time_limit_minutes} min</span>
                  </div>
                  <p class="text-muted" style="font-size:0.83rem;">
                    ${
                      lvl.locked
                        ? `Complete Level ${lvl.level_number - 1} to unlock this challenge.`
                        : lvl.status === 'completed'
                        ? lvl.first_attempt_bonus_earned
                          ? 'Solved on 1st attempt (+20 bonus awarded).'
                          : 'Solved & verified. Points credited.'
                        : lvl.hint_used
                        ? 'Hint revealed (first-attempt bonus forfeited).'
                        : '+20 first-attempt bonus available (without hint).'
                    }
                  </p>
                </div>

                <div>
                  ${
                    lvl.locked
                      ? `<button class="btn btn-secondary" style="width:100%;opacity:0.65;" data-locked-level="${lvl.level_number}">
                          ${icon('lock', 15)} Locked
                        </button>`
                      : `<a href="challenge.html?level=${lvl.level_number}" class="btn ${lvl.status === 'completed' ? 'btn-secondary' : 'btn-primary'}" style="width:100%;">
                          ${icon(meta.icon, 15)} ${meta.btnText}
                        </a>`
                  }
                </div>
              </article>
            `;
          })
          .join('')}
      </div>
    `;

    document.querySelectorAll('#levelFilterTabs .pill-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeFilter = btn.getAttribute('data-filter');
        render();
      });
    });

    document.querySelectorAll('[data-locked-level]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const num = Number(btn.getAttribute('data-locked-level'));
        showToast(
          `Level ${num} is locked. Complete Level ${num - 1} first to unlock it sequentially.`,
          'warning',
          'Sequential Progression Enforced'
        );
      });
    });
  }

  try {
    const [lvlRes, dashRes] = await Promise.all([
      apiRequest('/participant/levels'),
      apiRequest('/participant/dashboard'),
    ]);
    levelsData = lvlRes.levels || [];
    currentUnlockedLevel = lvlRes.current_unlocked_level || 1;
    updateTopbar({
      status: dashRes.competition_status,
      endTimestamp: dashRes.end_timestamp,
      points: dashRes.total_points,
    });
    render();
  } catch (err) {
    showToast(err.message, 'error', 'Failed to Load Levels');
    contentEl.innerHTML = `<div class="card"><div class="empty-state text-danger">${escapeHtml(err.message)}</div></div>`;
  }
}

initLevels();
