import { apiRequest } from '../api.js';
import { verifySession } from '../auth.js';
import { APP_CONFIG } from '../config.js';
import {
  escapeHtml,
  getCompetitionStatusBadge,
  renderDifficultyBadge,
  showToast,
} from '../ui.js';

async function initChallengeWorkspace() {
  const user = await verifySession('participant', '');
  if (!user) return;

  const params = new URLSearchParams(window.location.search);
  const requestedLevelNum = Number(params.get('level') || 1);

  let challengeData;
  let dashData;
  try {
    [challengeData, dashData] = await Promise.all([
      apiRequest(`/challenges/${requestedLevelNum}`),
      apiRequest('/participant/dashboard'),
    ]);
  } catch (err) {
    showToast(err.message, 'warning', 'Access Restricted');
    setTimeout(() => {
      window.location.href = 'levels.html';
    }, 900);
    return;
  }

  const level = challengeData.level;
  const question = challengeData.question;
  let selectedLang = 'python';
  let editorInstance = null;
  let fallbackTextarea = null;
  let levelSecondsRemaining = (level.time_limit_minutes || 15) * 60;

  const topbar = document.getElementById('challengeTopbar');
  const workspace = document.getElementById('challengeWorkspace');
  const isCompleted = challengeData.completed;
  let hintRevealed = challengeData.hint_revealed;
  let bonusEligible = challengeData.first_attempt_bonus_eligible;

  topbar.innerHTML = `
    <div style="display:flex;align-items:center;gap:0.85rem;flex-wrap:wrap;">
      <a href="levels.html" class="btn btn-secondary btn-sm">← Levels</a>
      <span class="level-num-pill">LEVEL ${String(level.level_number).padStart(2, '0')}</span>
      <strong style="font-size:0.98rem;">${escapeHtml(question.title)}</strong>
      ${renderDifficultyBadge(level.difficulty)}
    </div>
    <div style="display:flex;align-items:center;gap:0.75rem;flex-wrap:wrap;">
      ${getCompetitionStatusBadge(dashData.competition_status)}
      <span class="badge badge-info mono" id="levelTimerBadge">${String(level.time_limit_minutes).padStart(2, '0')}:00</span>
      <span class="badge badge-purple" id="userPointsBadge">${dashData.total_points || 0} pts</span>
    </div>
  `;

  workspace.innerHTML = `
    <section class="challenge-left">
      <div class="challenge-left-scroll">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:0.75rem;flex-wrap:wrap;">
          <h1 style="font-size:1.35rem;">${escapeHtml(question.title)}</h1>
          <span class="badge ${isCompleted ? 'badge-success' : 'badge-info'}">
            ${isCompleted ? 'Completed' : `${level.points} Base Points`}
          </span>
        </div>

        <div id="bonusStatusBanner" class="badge ${bonusEligible ? 'badge-success' : 'badge-locked'}" style="width:fit-content;">
          ${
            isCompleted
              ? 'Level completed — points already awarded once'
              : bonusEligible
              ? 'First-Attempt Bonus (+20 pts) Eligible'
              : 'First-Attempt Bonus (+20 pts) Not Eligible'
          }
        </div>

        <div>
          <h3 style="font-size:0.92rem;text-transform:uppercase;letter-spacing:0.06em;color:var(--text-secondary);margin-bottom:0.4rem;">Problem Description</h3>
          <p style="font-size:0.94rem;color:var(--text-primary);">${escapeHtml(question.description)}</p>
        </div>

        <div>
          <h3 style="font-size:0.92rem;text-transform:uppercase;letter-spacing:0.06em;color:var(--text-secondary);margin-bottom:0.4rem;">Debugging Instructions</h3>
          <p style="font-size:0.92rem;color:var(--text-secondary);">${escapeHtml(question.instructions)}</p>
        </div>

        <div class="grid-2" style="gap:0.85rem;">
          <div class="io-example-box">
            <div style="font-size:0.76rem;font-weight:700;color:var(--text-accent);text-transform:uppercase;">Sample Input</div>
            <pre class="mono">${escapeHtml(question.sample_input)}</pre>
          </div>
          <div class="io-example-box">
            <div style="font-size:0.76rem;font-weight:700;color:var(--status-success);text-transform:uppercase;">Expected Output</div>
            <pre class="mono">${escapeHtml(question.sample_output)}</pre>
          </div>
        </div>

        <div class="hint-box">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:0.75rem;">
            <strong style="font-size:0.88rem;color:var(--status-warning);">Optional Hint</strong>
            <button type="button" class="btn btn-secondary btn-sm ${hintRevealed ? 'hidden' : ''}" id="revealHintBtn">
              Reveal Hint (-Bonus)
            </button>
          </div>
          <p id="hintText" class="${hintRevealed ? '' : 'hidden'}" style="margin-top:0.55rem;font-size:0.88rem;color:var(--text-primary);">
            ${escapeHtml(question.hint || '')}
          </p>
          <p id="hintPlaceholder" class="${hintRevealed ? 'hidden' : ''}" style="margin-top:0.4rem;font-size:0.82rem;color:var(--text-secondary);">
            Stuck on the defect? Revealing a hint disables the +20 first-attempt bonus for this level.
          </p>
        </div>

        <div style="font-size:0.8rem;color:var(--text-muted);border-top:1px solid var(--border-subtle);padding-top:0.85rem;">
          Hidden test cases are evaluated securely via Judge0 on the server and are never exposed in the browser.
        </div>
      </div>
    </section>

    <section class="challenge-right">
      <div class="editor-panel">
        <div class="editor-toolbar">
          <div style="display:flex;align-items:center;gap:0.65rem;">
            <label for="langSelect" class="form-label" style="margin:0;">Language:</label>
            <select id="langSelect" class="form-control" style="width:auto;padding:0.4rem 0.75rem;font-size:0.86rem;">
              ${APP_CONFIG.SUPPORTED_LANGUAGES.map(
                (l) => `<option value="${l.id}">${l.label}</option>`
              ).join('')}
            </select>
          </div>
          <div style="display:flex;align-items:center;gap:0.6rem;flex-wrap:wrap;">
            <button type="button" id="resetCodeBtn" class="btn btn-secondary btn-sm">Reset Code</button>
            <button type="button" id="runCodeBtn" class="btn btn-secondary btn-sm">▶ Run Code</button>
            <button type="button" id="submitCodeBtn" class="btn btn-success btn-sm">✓ Submit Solution</button>
          </div>
        </div>
        <div class="monaco-host" id="monacoHost"></div>
      </div>

      <div class="output-panel">
        <div class="output-tabs">
          <div style="display:flex;align-items:center;gap:0.65rem;">
            <strong style="font-size:0.88rem;">Execution & Test Results</strong>
            <span id="execStatusBadge" class="badge badge-locked">Ready</span>
          </div>
          <span id="execMetaText" class="mono text-muted" style="font-size:0.78rem;">Time limit: ${level.time_limit_minutes}m • Memory limit: 256 MB</span>
        </div>
        <div class="output-body" id="outputBody">
          <div class="text-muted">Click <strong>Run Code</strong> to test against sample input, or <strong>Submit Solution</strong> to validate against hidden test cases and unlock the next level.</div>
        </div>
      </div>
    </section>
  `;

  const monacoHost = document.getElementById('monacoHost');
  const getStarterCode = (lang) =>
    (question.buggy_code && question.buggy_code[lang]) || '# Write your fixed code here';

  function getEditorCode() {
    if (editorInstance) return editorInstance.getValue();
    if (fallbackTextarea) return fallbackTextarea.value;
    return '';
  }

  function setEditorCode(code, lang) {
    if (editorInstance && window.monaco) {
      const model = editorInstance.getModel();
      window.monaco.editor.setModelLanguage(model, lang === 'cpp' ? 'cpp' : lang);
      editorInstance.setValue(code);
    } else if (fallbackTextarea) {
      fallbackTextarea.value = code;
    }
  }

  function mountFallbackEditor() {
    monacoHost.innerHTML = `<textarea class="fallback-editor" id="fallbackCodeArea" spellcheck="false"></textarea>`;
    fallbackTextarea = document.getElementById('fallbackCodeArea');
    fallbackTextarea.value = getStarterCode(selectedLang);
  }

  if (typeof window.require === 'function') {
    try {
      window.require.config({
        paths: { vs: 'https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/min/vs' },
      });
      window.require(['vs/editor/editor.main'], () => {
        editorInstance = window.monaco.editor.create(monacoHost, {
          value: getStarterCode(selectedLang),
          language: selectedLang,
          theme: 'vs-dark',
          automaticLayout: true,
          fontSize: 14,
          fontFamily: 'JetBrains Mono, Consolas, monospace',
          minimap: { enabled: false },
          scrollBeyondLastLine: false,
          padding: { top: 12, bottom: 12 },
        });
      });
    } catch {
      mountFallbackEditor();
    }
  } else {
    mountFallbackEditor();
  }

  document.getElementById('langSelect').addEventListener('change', (e) => {
    selectedLang = e.target.value;
    setEditorCode(getStarterCode(selectedLang), selectedLang);
  });

  document.getElementById('resetCodeBtn').addEventListener('click', () => {
    setEditorCode(getStarterCode(selectedLang), selectedLang);
    showToast('Starter buggy code restored.', 'info');
  });

  const timerEl = document.getElementById('levelTimerBadge');
  setInterval(() => {
    if (levelSecondsRemaining > 0) levelSecondsRemaining -= 1;
    const m = Math.floor(levelSecondsRemaining / 60);
    const s = levelSecondsRemaining % 60;
    timerEl.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }, 1000);

  // Hint confirmation
  const hintModal = document.getElementById('hintConfirmModal');
  document.getElementById('revealHintBtn')?.addEventListener('click', () => {
    hintModal.classList.add('open');
  });
  document.getElementById('closeHintModal').onclick = () => hintModal.classList.remove('open');
  document.getElementById('cancelHintBtn').onclick = () => hintModal.classList.remove('open');
  document.getElementById('confirmHintBtn').onclick = async () => {
    hintModal.classList.remove('open');
    try {
      const res = await apiRequest('/challenges/hint', {
        method: 'POST',
        body: { level_number: level.level_number },
      });
      hintRevealed = true;
      bonusEligible = false;
      document.getElementById('hintText').textContent = res.hint || 'No hint available.';
      document.getElementById('hintText').classList.remove('hidden');
      document.getElementById('hintPlaceholder').classList.add('hidden');
      document.getElementById('revealHintBtn').classList.add('hidden');
      const bonusBanner = document.getElementById('bonusStatusBanner');
      bonusBanner.className = 'badge badge-locked';
      bonusBanner.textContent = 'First-Attempt Bonus (+20 pts) Forfeited (Hint Used)';
      showToast('Hint revealed. First-attempt bonus forfeited.', 'warning');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  function renderResultPanel(result, isSubmission) {
    const badge = document.getElementById('execStatusBadge');
    const meta = document.getElementById('execMetaText');
    const body = document.getElementById('outputBody');

    badge.className = `badge ${result.passed ? 'badge-success' : 'badge-danger'}`;
    badge.textContent = result.status;
    meta.textContent = `Runtime: ${result.execution_time_ms} ms • Memory: ${Math.round((result.memory_kb || 0) / 1024)} MB`;

    body.innerHTML = `
      <div class="testcase-row">
        <div>
          <strong>Sample Test Case</strong>
          <div class="text-muted" style="font-size:0.8rem;">Compilation: ${result.compiled ? 'Success' : 'Failed'}</div>
        </div>
        <span class="badge ${result.sample_passed ? 'badge-success' : 'badge-danger'}">
          ${result.sample_passed ? 'Passed' : 'Failed'}
        </span>
      </div>
      ${
        isSubmission
          ? `<div class="testcase-row">
              <div>
                <strong>Hidden Test Suite</strong>
                <div class="text-muted" style="font-size:0.8rem;">Private server-side Judge0 evaluation</div>
              </div>
              <span class="badge ${result.passed ? 'badge-success' : 'badge-danger'}">
                ${result.hidden_passed_count} / ${result.hidden_total_count} Passed
              </span>
            </div>`
          : ''
      }
      ${
        result.error
          ? `<div class="io-example-box" style="border-color:rgba(239,68,68,0.35);margin-top:0.5rem;">
              <div style="font-size:0.78rem;font-weight:700;color:#fca5a5;">Execution Feedback</div>
              <pre class="mono" style="color:#fca5a5;">${escapeHtml(result.error)}</pre>
            </div>`
          : `<div style="margin-top:0.5rem;color:var(--status-success);font-weight:600;">
              Output matched expected sample output cleanly!
            </div>`
      }
    `;
  }

  function setActionButtonsDisabled(disabled, runningLabel = null) {
    const runBtn = document.getElementById('runCodeBtn');
    const subBtn = document.getElementById('submitCodeBtn');
    runBtn.disabled = disabled;
    subBtn.disabled = disabled;
    if (runningLabel) {
      document.getElementById('execStatusBadge').className = 'badge badge-info';
      document.getElementById('execStatusBadge').textContent = runningLabel;
      document.getElementById('outputBody').innerHTML = `<div class="text-muted">Executing in isolated Judge0 sandbox...</div>`;
    }
  }

  document.getElementById('runCodeBtn').onclick = async () => {
    setActionButtonsDisabled(true, 'Running...');
    try {
      const res = await apiRequest('/challenges/run', {
        method: 'POST',
        body: {
          level_number: level.level_number,
          language: selectedLang,
          source_code: getEditorCode(),
        },
      });
      renderResultPanel(res, false);
    } catch (err) {
      document.getElementById('execStatusBadge').className = 'badge badge-danger';
      document.getElementById('execStatusBadge').textContent = 'Error';
      document.getElementById('outputBody').innerHTML = `<div class="text-danger">${escapeHtml(err.message)}</div>`;
      showToast(err.message, 'error');
    } finally {
      setActionButtonsDisabled(false);
    }
  };

  document.getElementById('submitCodeBtn').onclick = async () => {
    setActionButtonsDisabled(true, 'Judging...');
    try {
      const res = await apiRequest('/challenges/submit', {
        method: 'POST',
        body: {
          level_number: level.level_number,
          language: selectedLang,
          source_code: getEditorCode(),
        },
      });
      renderResultPanel(res, true);
      document.getElementById('userPointsBadge').textContent = `${res.total_points} pts`;

      if (res.passed) {
        const nextNum = res.newly_unlocked_level;
        const modal = document.getElementById('successModal');
        document.getElementById('successModalBody').innerHTML = `
          <p style="margin-bottom:0.85rem;">All hidden test cases passed for <strong>Level ${level.level_number}: ${escapeHtml(question.title)}</strong>.</p>
          <div class="kpi-grid" style="grid-template-columns:repeat(2,minmax(0,1fr));">
            <div class="kpi-card">
              <div class="kpi-label">Points Credited</div>
              <div class="kpi-value text-success">+${res.points_awarded}</div>
              <div class="kpi-meta">${res.already_completed ? 'Already completed earlier' : res.bonus_awarded ? 'Includes +20 first-attempt bonus' : 'Base completion score'}</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-label">Total Score</div>
              <div class="kpi-value text-gradient">${res.total_points}</div>
              <div class="kpi-meta">${nextNum ? `Level ${nextNum} Unlocked!` : 'Progression updated!'}</div>
            </div>
          </div>
        `;
        document.getElementById('successModalFooter').innerHTML = `
          <a href="levels.html" class="btn btn-secondary">All Levels</a>
          ${
            nextNum
              ? `<a href="challenge.html?level=${nextNum}" class="btn btn-primary">Next: Level ${nextNum} →</a>`
              : `<a href="leaderboard.html" class="btn btn-primary">View Leaderboard</a>`
          }
        `;
        modal.classList.add('open');
        document.getElementById('closeSuccessModal').onclick = () => modal.classList.remove('open');
      } else {
        showToast(res.error || 'Solution failed hidden test cases.', 'error', res.status);
      }
    } catch (err) {
      document.getElementById('execStatusBadge').className = 'badge badge-danger';
      document.getElementById('execStatusBadge').textContent = 'Error';
      document.getElementById('outputBody').innerHTML = `<div class="text-danger">${escapeHtml(err.message)}</div>`;
      showToast(err.message, 'error');
    } finally {
      setActionButtonsDisabled(false);
    }
  };
}

initChallengeWorkspace();
