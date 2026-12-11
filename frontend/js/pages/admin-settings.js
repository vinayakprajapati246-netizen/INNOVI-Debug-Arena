import { apiRequest } from '../api.js';
import { escapeHtml, getCompetitionStatusBadge, mountAdminShell, showToast } from '../ui.js';

async function initAdminSettings() {
  const shell = await mountAdminShell({
    activeNav: 'settings',
    pageTitle: 'Competition Settings',
  });
  if (!shell) return;

  const { contentEl, setStatusBadge } = shell;
  let cfg = null;

  async function loadAndRender() {
    try {
      const res = await apiRequest('/admin/settings');
      cfg = res.settings;
      setStatusBadge(cfg.status);
      render();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function render() {
    const startLocal = cfg.start_date_time
      ? String(cfg.start_date_time).slice(0, 16)
      : '';

    contentEl.innerHTML = `
      <div class="grid-2">
        <section class="card">
          <div class="card-header">
            <div>
              <div class="card-title">Competition Lifecycle Control</div>
              <div class="card-subtitle">Start, pause, resume, or end the live arena</div>
            </div>
            ${getCompetitionStatusBadge(cfg.status)}
          </div>

          <div style="display:flex;gap:0.6rem;flex-wrap:wrap;margin-bottom:1.35rem;">
            <button class="btn btn-success btn-sm" data-status-action="Live">Start / Resume</button>
            <button class="btn btn-secondary btn-sm" data-status-action="Paused">Pause</button>
            <button class="btn btn-danger btn-sm" data-status-action="Ended">End Competition</button>
          </div>

          <form id="settingsForm">
            <div class="form-row">
              <div class="form-group">
                <label class="form-label" for="startDateTime">Start Date & Time</label>
                <input class="form-control" type="datetime-local" id="startDateTime" value="${escapeHtml(startLocal)}" />
              </div>
              <div class="form-group">
                <label class="form-label" for="durationMinutes">Duration (minutes)</label>
                <input class="form-control" type="number" id="durationMinutes" min="15" value="${cfg.duration_minutes || 180}" />
              </div>
            </div>

            <div class="testcase-row">
              <div>
                <strong>Allow New Registrations</strong>
                <div class="text-muted" style="font-size:0.8rem;">Controls whether register.html accepts new participants</div>
              </div>
              <label class="toggle-switch">
                <input type="checkbox" id="regToggle" ${cfg.registrations_open ? 'checked' : ''} />
                <span class="toggle-slider"></span>
              </label>
            </div>

            <div class="testcase-row" style="margin-bottom:1.15rem;">
              <div>
                <strong>Publish Final Results</strong>
                <div class="text-muted" style="font-size:0.8rem;">Marks standings as official post-competition</div>
              </div>
              <label class="toggle-switch">
                <input type="checkbox" id="publishToggle" ${cfg.results_published ? 'checked' : ''} />
                <span class="toggle-slider"></span>
              </label>
            </div>

            <button type="submit" class="btn btn-primary">Save Settings</button>
          </form>
        </section>

        <section class="card">
          <div class="card-header">
            <div>
              <div class="card-title">Editable Competition Rules</div>
              <div class="card-subtitle">Changes immediately reflect on the Participant Rules page</div>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" id="addRuleBtn">+ Add Rule</button>
          </div>
          <div id="rulesEditorList" style="display:flex;flex-direction:column;gap:0.6rem;margin-bottom:1rem;">
            ${(cfg.rules || [])
              .map(
                (rule, idx) => `
              <div style="display:flex;gap:0.5rem;align-items:center;">
                <span class="mono text-muted" style="width:24px;">${idx + 1}.</span>
                <input class="form-control" data-rule-idx="${idx}" value="${escapeHtml(rule)}" />
                <button type="button" class="btn btn-danger btn-sm" data-del-rule="${idx}">✕</button>
              </div>`
              )
              .join('')}
          </div>
          <div style="display:flex;justify-content:flex-start;border-top:1px solid var(--border-subtle);padding-top:1rem;">
            <button type="button" class="btn btn-primary" id="saveRulesBtn">Save Rules</button>
          </div>
        </section>
      </div>
    `;

    document.querySelectorAll('[data-status-action]').forEach((btn) => {
      btn.onclick = async () => {
        try {
          const res = await apiRequest('/admin/settings', {
            method: 'PUT',
            body: { status: btn.getAttribute('data-status-action') },
          });
          cfg = res.settings;
          setStatusBadge(cfg.status);
          showToast(`Competition status set to ${cfg.status}.`, 'success');
          render();
        } catch (err) {
          showToast(err.message, 'error');
        }
      };
    });

    document.getElementById('settingsForm').onsubmit = async (e) => {
      e.preventDefault();
      try {
        const res = await apiRequest('/admin/settings', {
          method: 'PUT',
          body: {
            start_date_time: document.getElementById('startDateTime').value,
            duration_minutes: Number(document.getElementById('durationMinutes').value),
            registrations_open: document.getElementById('regToggle').checked,
            results_published: document.getElementById('publishToggle').checked,
          },
        });
        cfg = res.settings;
        showToast('Competition settings saved.', 'success');
        render();
      } catch (err) {
        showToast(err.message, 'error');
      }
    };

    document.getElementById('addRuleBtn').onclick = () => {
      cfg.rules = [...(cfg.rules || []), 'New competition guideline.'];
      render();
    };

    document.querySelectorAll('[data-del-rule]').forEach((btn) => {
      btn.onclick = () => {
        cfg.rules.splice(Number(btn.getAttribute('data-del-rule')), 1);
        render();
      };
    });

    document.getElementById('saveRulesBtn').onclick = async () => {
      const updated = Array.from(document.querySelectorAll('[data-rule-idx]'))
        .map((inp) => inp.value.trim())
        .filter(Boolean);
      try {
        const res = await apiRequest('/admin/settings', {
          method: 'PUT',
          body: { rules: updated },
        });
        cfg = res.settings;
        showToast('Competition rules published.', 'success');
        render();
      } catch (err) {
        showToast(err.message, 'error');
      }
    };
  }

  await loadAndRender();
}

initAdminSettings();
