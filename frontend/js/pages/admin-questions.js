import { apiRequest } from '../api.js';
import {
  escapeHtml,
  mountAdminShell,
  renderDifficultyBadge,
  showToast,
} from '../ui.js';

async function initAdminQuestions() {
  const shell = await mountAdminShell({
    activeNav: 'questions',
    pageTitle: 'Question Bank & Hidden Tests',
  });
  if (!shell) return;

  const { contentEl } = shell;
  const qModal = document.getElementById('questionModal');
  const previewModal = document.getElementById('previewModal');
  let questions = [];
  let levels = [];
  let filterDiff = 'All';
  let searchText = '';
  let workingBuggyCode = { python: '', c: '', cpp: '', java: '' };
  let workingHiddenTests = [];

  async function loadAndRender() {
    try {
      const [qRes, lRes] = await Promise.all([
        apiRequest('/admin/questions'),
        apiRequest('/admin/levels'),
      ]);
      questions = qRes.questions || [];
      levels = lRes.levels || [];
      render();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function render() {
    const filtered = questions.filter((q) => {
      const matchDiff = filterDiff === 'All' || q.difficulty === filterDiff;
      const matchSearch =
        !searchText.trim() ||
        q.title.toLowerCase().includes(searchText.trim().toLowerCase());
      return matchDiff && matchSearch;
    });

    contentEl.innerHTML = `
      <div class="card">
        <div class="toolbar">
          <div class="pill-tabs" id="qFilterTabs">
            ${['All', 'Easy', 'Medium', 'Hard']
              .map(
                (t) =>
                  `<button class="pill-tab ${filterDiff === t ? 'active' : ''}" data-diff="${t}">${t}</button>`
              )
              .join('')}
          </div>
          <div style="display:flex;gap:0.75rem;flex-wrap:wrap;">
            <input class="form-control" id="qSearchInput" type="search" value="${escapeHtml(searchText)}" placeholder="Search question title..." style="width:240px;" />
            <button class="btn btn-primary" id="newQuestionBtn">+ Create Question</button>
          </div>
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Assigned Level</th>
                <th>Difficulty</th>
                <th>Points</th>
                <th>Hidden Tests</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${filtered
                .map((q) => {
                  const assignedLvl = levels.find((l) => l.question_id === q.id);
                  return `
                    <tr>
                      <td><strong>${escapeHtml(q.title)}</strong></td>
                      <td class="mono">${assignedLvl ? `Level ${assignedLvl.level_number}` : '<span class="text-dim">Unassigned</span>'}</td>
                      <td>${renderDifficultyBadge(q.difficulty)}</td>
                      <td class="mono">${q.points}</td>
                      <td><span class="badge badge-purple">${(q.hidden_test_cases || []).length} private</span></td>
                      <td>
                        <div style="display:flex;gap:0.4rem;flex-wrap:wrap;">
                          <button class="btn btn-secondary btn-sm" data-preview="${q.id}">Preview</button>
                          <button class="btn btn-secondary btn-sm" data-edit="${q.id}">Edit</button>
                          <button class="btn btn-danger btn-sm" data-delete="${q.id}">Delete</button>
                        </div>
                      </td>
                    </tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.querySelectorAll('#qFilterTabs .pill-tab').forEach((btn) => {
      btn.onclick = () => {
        filterDiff = btn.getAttribute('data-diff');
        render();
      };
    });

    document.getElementById('qSearchInput').oninput = (e) => {
      searchText = e.target.value;
      render();
      const inp = document.getElementById('qSearchInput');
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    };

    document.getElementById('newQuestionBtn').onclick = () => openEditor(null);
    document.querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => openEditor(b.getAttribute('data-edit'))));
    document.querySelectorAll('[data-preview]').forEach((b) => (b.onclick = () => openPreview(b.getAttribute('data-preview'))));
    document.querySelectorAll('[data-delete]').forEach((b) => (b.onclick = () => deleteQuestion(b.getAttribute('data-delete'))));
  }

  function renderHiddenTcEditor() {
    const host = document.getElementById('hiddenTestCasesList');
    host.innerHTML = workingHiddenTests
      .map(
        (tc, i) => `
      <div class="hidden-tc-row">
        <textarea class="form-control mono" data-tc-in="${i}" placeholder="Hidden stdin" style="min-height:56px;">${escapeHtml(tc.input)}</textarea>
        <textarea class="form-control mono" data-tc-out="${i}" placeholder="Expected stdout" style="min-height:56px;">${escapeHtml(tc.expected_output)}</textarea>
        <button type="button" class="btn btn-danger btn-sm" data-tc-del="${i}">Remove</button>
      </div>`
      )
      .join('');

    host.querySelectorAll('[data-tc-in]').forEach((el) => {
      el.oninput = () => (workingHiddenTests[Number(el.getAttribute('data-tc-in'))].input = el.value);
    });
    host.querySelectorAll('[data-tc-out]').forEach((el) => {
      el.oninput = () => (workingHiddenTests[Number(el.getAttribute('data-tc-out'))].expected_output = el.value);
    });
    host.querySelectorAll('[data-tc-del]').forEach((btn) => {
      btn.onclick = () => {
        workingHiddenTests.splice(Number(btn.getAttribute('data-tc-del')), 1);
        renderHiddenTcEditor();
      };
    });
  }

  function openEditor(qId) {
    const levelSel = document.getElementById('qAssignLevel');
    levelSel.innerHTML =
      `<option value="">— Do not reassign —</option>` +
      [...levels]
        .sort((a, b) => a.level_number - b.level_number)
        .map((l) => `<option value="${l.id}">Level ${l.level_number}</option>`)
        .join('');

    if (qId) {
      const q = questions.find((item) => item.id === qId);
      const assigned = levels.find((l) => l.question_id === q.id);
      document.getElementById('questionModalTitle').textContent = `Edit Question: ${q.title}`;
      document.getElementById('qId').value = q.id;
      document.getElementById('qTitle').value = q.title;
      document.getElementById('qDifficulty').value = q.difficulty;
      document.getElementById('qPoints').value = q.points;
      document.getElementById('qTimeLimit').value = q.time_limit_minutes;
      document.getElementById('qDescription').value = q.description;
      document.getElementById('qInstructions').value = q.instructions;
      document.getElementById('qSampleInput').value = q.sample_input;
      document.getElementById('qSampleOutput').value = q.sample_output;
      document.getElementById('qHint').value = q.hint || '';
      document.getElementById('qAssignLevel').value = assigned ? assigned.id : '';
      workingBuggyCode = { python: '', c: '', cpp: '', java: '', ...(q.buggy_code || {}) };
      workingHiddenTests = (q.hidden_test_cases || []).map((t) => ({
        input: t.input || '',
        expected_output: t.expected_output || '',
      }));
    } else {
      document.getElementById('questionModalTitle').textContent = 'Create Debugging Question';
      document.getElementById('qId').value = '';
      document.getElementById('questionForm').reset();
      workingBuggyCode = {
        python: '# Buggy Python starter code\n',
        c: '// Buggy C code\n',
        cpp: '// Buggy C++ code\n',
        java: '// Buggy Java code\n',
      };
      workingHiddenTests = [{ input: '', expected_output: '' }];
    }

    const langSel = document.getElementById('qLangSelect');
    const codeBox = document.getElementById('qBuggyCode');
    langSel.value = 'python';
    codeBox.value = workingBuggyCode.python;
    langSel.onchange = () => {
      codeBox.value = workingBuggyCode[langSel.value] || '';
    };
    codeBox.oninput = () => {
      workingBuggyCode[langSel.value] = codeBox.value;
    };

    renderHiddenTcEditor();
    qModal.classList.add('open');
  }

  function openPreview(qId) {
    const q = questions.find((item) => item.id === qId);
    if (!q) return;
    document.getElementById('previewTitle').textContent = `Preview: ${q.title}`;
    document.getElementById('previewBody').innerHTML = `
      <div style="display:flex;gap:0.5rem;margin-bottom:1rem;">
        ${renderDifficultyBadge(q.difficulty)}
        <span class="badge badge-info">${q.points} pts</span>
        <span class="badge badge-locked">${q.time_limit_minutes} min</span>
      </div>
      <p style="margin-bottom:0.85rem;">${escapeHtml(q.description)}</p>
      <p class="text-muted" style="margin-bottom:1rem;">${escapeHtml(q.instructions)}</p>
      <div class="grid-2" style="margin-bottom:1rem;">
        <div class="io-example-box"><div class="text-muted" style="font-size:0.75rem;">Sample Input</div><pre class="mono">${escapeHtml(q.sample_input)}</pre></div>
        <div class="io-example-box"><div class="text-muted" style="font-size:0.75rem;">Sample Output</div><pre class="mono">${escapeHtml(q.sample_output)}</pre></div>
      </div>
      <div class="io-example-box">
        <div class="text-muted" style="font-size:0.75rem;">Buggy Python Starter Code</div>
        <pre class="mono">${escapeHtml((q.buggy_code && q.buggy_code.python) || '')}</pre>
      </div>
    `;
    previewModal.classList.add('open');
  }

  async function deleteQuestion(qId) {
    const q = questions.find((item) => item.id === qId);
    if (!q || !confirm(`Delete question "${q.title}"?`)) return;
    try {
      await apiRequest(`/admin/questions/${qId}`, { method: 'DELETE' });
      showToast('Question deleted.', 'warning');
      await loadAndRender();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  document.getElementById('addHiddenTcBtn').onclick = () => {
    workingHiddenTests.push({ input: '', expected_output: '' });
    renderHiddenTcEditor();
  };

  document.getElementById('closeQuestionModal').onclick = () => qModal.classList.remove('open');
  document.getElementById('cancelQuestionBtn').onclick = () => qModal.classList.remove('open');
  document.getElementById('closePreviewModal').onclick = () => previewModal.classList.remove('open');

  document.getElementById('questionForm').onsubmit = async (e) => {
    e.preventDefault();
    const qId = document.getElementById('qId').value;
    const assignLevelId = document.getElementById('qAssignLevel').value || null;

    const body = {
      title: document.getElementById('qTitle').value.trim(),
      difficulty: document.getElementById('qDifficulty').value,
      points: Number(document.getElementById('qPoints').value),
      time_limit_minutes: Number(document.getElementById('qTimeLimit').value),
      description: document.getElementById('qDescription').value.trim(),
      instructions: document.getElementById('qInstructions').value.trim(),
      sample_input: document.getElementById('qSampleInput').value,
      sample_output: document.getElementById('qSampleOutput').value,
      hint: document.getElementById('qHint').value.trim(),
      buggy_code: { ...workingBuggyCode },
      hidden_test_cases: workingHiddenTests.filter((t) => t.input || t.expected_output),
      assign_level_id: assignLevelId,
    };

    try {
      if (qId) {
        await apiRequest(`/admin/questions/${qId}`, { method: 'PUT', body });
      } else {
        await apiRequest('/admin/questions', { method: 'POST', body });
      }
      qModal.classList.remove('open');
      showToast('Question saved to MongoDB.', 'success');
      await loadAndRender();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  await loadAndRender();
}

initAdminQuestions();
