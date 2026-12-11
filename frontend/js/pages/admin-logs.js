import { apiRequest } from '../api.js';
import { escapeHtml, formatRelativeTime, mountAdminShell, showToast } from '../ui.js';

async function initAdminLogs() {
  const shell = await mountAdminShell({
    activeNav: 'logs',
    pageTitle: 'Admin Activity Audit Logs',
  });
  if (!shell) return;

  const { contentEl } = shell;
  let allLogs = [];
  let search = '';

  async function loadAndRender() {
    try {
      const res = await apiRequest('/admin/logs');
      allLogs = res.logs || [];
      render();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function render() {
    const q = search.trim().toLowerCase();
    const logs = allLogs.filter(
      (l) =>
        !q ||
        l.action.toLowerCase().includes(q) ||
        l.target.toLowerCase().includes(q) ||
        l.details.toLowerCase().includes(q)
    );

    contentEl.innerHTML = `
      <div class="card">
        <div class="toolbar">
          <div>
            <h2 style="font-size:1.2rem;">Audit Trail (${logs.length} Events)</h2>
            <p class="text-muted" style="font-size:0.84rem;">Immutable record of administrative operations.</p>
          </div>
          <input class="form-control" id="logSearchInput" type="search" value="${escapeHtml(search)}" placeholder="Filter action, target, or details..." style="max-width:300px;" />
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Action</th>
                <th>Administrator</th>
                <th>Target</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              ${
                logs.length === 0
                  ? `<tr><td colspan="5" class="empty-state">No audit events match your filter.</td></tr>`
                  : logs
                      .map(
                        (l) => `
                      <tr>
                        <td class="text-muted" style="font-size:0.82rem;white-space:nowrap;">${formatRelativeTime(l.timestamp)}</td>
                        <td><span class="badge badge-purple mono">${escapeHtml(l.action)}</span></td>
                        <td>${escapeHtml(l.admin_name)}</td>
                        <td><strong>${escapeHtml(l.target)}</strong></td>
                        <td class="text-muted">${escapeHtml(l.details)}</td>
                      </tr>`
                      )
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById('logSearchInput').oninput = (e) => {
      search = e.target.value;
      render();
      const inp = document.getElementById('logSearchInput');
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    };
  }

  await loadAndRender();
}

initAdminLogs();
