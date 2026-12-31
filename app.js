/* ============================================================================
   Arrhenius Lab — Main Orchestrator, Audio, Confetti, Mini Calc & Mastery Quiz
   ============================================================================ */

const STORAGE_KEY = 'arrhenius_lab_state_v1';

const App = (() => {
  let state = {
    lang: 'en',
    sound: true,
    stars: 0,
    trials: { thiosulfate: [], peroxide: [], iodine_propanone: [] },
    solved: {
      thiosulfate: { twoPoint: null, tpErr: null, graphical: null, grErr: null },
      peroxide: { twoPoint: null, tpErr: null, graphical: null, grErr: null },
      iodine_propanone: { twoPoint: null, tpErr: null, graphical: null, grErr: null }
    },
    quiz: {} // { q1: chosenIdx, ... }
  };

  let audioCtx = null;
  let confettiPieces = [];
  let confettiRaf = null;

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          state = {
            ...state,
            ...parsed,
            trials: { ...state.trials, ...(parsed.trials || {}) },
            solved: { ...state.solved, ...(parsed.solved || {}) },
            quiz: parsed.quiz || {}
          };
        }
      }
    } catch (_) { /* ignore storage errors */ }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) { /* ignore */ }
  }

  function t(key) {
    return (I18N[state.lang] && I18N[state.lang][key]) || I18N.en[key] || key;
  }

  function getLang() { return state.lang; }

  function applyLanguage() {
    document.documentElement.lang = state.lang === 'zh' ? 'zh-Hant' : 'en';
    document.querySelectorAll('[data-i18n]').forEach(el => {
      const key = el.getAttribute('data-i18n');
      if (I18N[state.lang] && I18N[state.lang][key] !== undefined) {
        el.textContent = I18N[state.lang][key];
      }
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
      const key = el.getAttribute('data-i18n-placeholder');
      if (I18N[state.lang] && I18N[state.lang][key] !== undefined) {
        el.setAttribute('placeholder', I18N[state.lang][key]);
      }
    });
    document.querySelectorAll('.lang-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.lang === state.lang);
    });
    Explorer.refreshLanguage();
    VirtualLab.renderAll();
    CalculatorStage.refreshView();
    renderReport();
  }

  // Soft Web Audio chimes
  function ensureAudio() {
    if (!state.sound) return null;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(kind) {
    const ac = ensureAudio();
    if (!ac) return;
    const now = ac.currentTime;

    function beep(freq, dur, startOffset = 0, type = 'sine', gainVal = 0.08) {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      g.gain.setValueAtTime(0.0001, now + startOffset);
      g.gain.exponentialRampToValueAtTime(gainVal, now + startOffset + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + dur);
      osc.connect(g);
      g.connect(ac.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + dur + 0.02);
    }

    if (kind === 'tap') beep(520, 0.08, 0, 'triangle', 0.05);
    else if (kind === 'pop') beep(660, 0.11, 0, 'sine', 0.07);
    else if (kind === 'pour') { beep(340, 0.14, 0, 'sine', 0.06); beep(420, 0.16, 0.09, 'sine', 0.05); }
    else if (kind === 'ding') { beep(784, 0.25, 0, 'sine', 0.09); beep(1046, 0.35, 0.08, 'sine', 0.07); }
    else if (kind === 'chime') { beep(523, 0.2, 0); beep(659, 0.22, 0.07); beep(784, 0.28, 0.14); }
    else if (kind === 'success') {
      beep(523, 0.22, 0, 'triangle', 0.08);
      beep(659, 0.22, 0.08, 'triangle', 0.08);
      beep(784, 0.24, 0.16, 'triangle', 0.08);
      beep(1046, 0.42, 0.24, 'sine', 0.09);
    }
  }

  function showToast(msg, variant = '') {
    const stack = document.getElementById('toast-stack');
    if (!stack) return;
    const el = document.createElement('div');
    el.className = 'toast' + (variant ? ' ' + variant : '');
    el.textContent = msg;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s';
      setTimeout(() => el.remove(), 260);
    }, 2700);
  }

  function launchConfetti() {
    const c = document.getElementById('confetti-canvas');
    if (!c) return;
    c.width = window.innerWidth;
    c.height = window.innerHeight;
    const colors = ['#F59E0B', '#D96543', '#3D8770', '#FFD166', '#E57A5C', '#7BC4B0'];
    for (let i = 0; i < 64; i++) {
      confettiPieces.push({
        x: c.width * (0.25 + Math.random() * 0.5),
        y: -15 - Math.random() * 30,
        vx: (Math.random() - 0.5) * 6,
        vy: 2.5 + Math.random() * 4.5,
        size: 6 + Math.random() * 6,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.22,
        color: colors[i % colors.length],
        life: 1
      });
    }
    if (!confettiRaf) stepConfetti();
  }

  function stepConfetti() {
    const c = document.getElementById('confetti-canvas');
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, c.width, c.height);
    for (let i = confettiPieces.length - 1; i >= 0; i--) {
      const p = confettiPieces[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.09;
      p.rot += p.vr;
      p.life -= 0.008;
      if (p.y > c.height + 20 || p.life <= 0) {
        confettiPieces.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
      ctx.restore();
    }
    if (confettiPieces.length > 0) confettiRaf = requestAnimationFrame(stepConfetti);
    else { ctx.clearRect(0, 0, c.width, c.height); confettiRaf = null; }
  }

  // Stars
  function addStar(n = 1) {
    state.stars += n;
    updateStarDisplay(true);
    saveState();
  }

  function updateStarDisplay(bump = false) {
    const el = document.getElementById('star-count');
    const pill = document.getElementById('star-pill');
    if (el) el.textContent = state.stars;
    if (bump && pill) {
      pill.classList.remove('bump');
      void pill.offsetWidth;
      pill.classList.add('bump');
    }
  }

  // Trials storage
  function getTrials(rxnId) {
    return state.trials[rxnId] || [];
  }

  function saveTrial(rxnId, tempC, timeSec) {
    if (!state.trials[rxnId]) state.trials[rxnId] = [];
    const list = state.trials[rxnId];
    const existing = list.findIndex(item => item.tempC === tempC);
    const replaced = existing >= 0;
    if (replaced) list[existing] = { tempC, timeSec };
    else list.push({ tempC, timeSec });
    saveState();
    return replaced;
  }

  function deleteTrial(rxnId, tempC) {
    state.trials[rxnId] = (state.trials[rxnId] || []).filter(item => item.tempC !== tempC);
    saveState();
  }

  function clearTrials(rxnId) {
    state.trials[rxnId] = [];
    saveState();
  }

  // Solved records
  function getSolved(rxnId) {
    return state.solved[rxnId] || { twoPoint: null, tpErr: null, graphical: null, grErr: null };
  }

  function recordSolved(rxnId, method, val, errPct) {
    if (!state.solved[rxnId]) state.solved[rxnId] = { twoPoint: null, tpErr: null, graphical: null, grErr: null };
    if (method === 'twoPoint') {
      state.solved[rxnId].twoPoint = val;
      state.solved[rxnId].tpErr = errPct;
    } else {
      state.solved[rxnId].graphical = val;
      state.solved[rxnId].grErr = errPct;
    }
    saveState();
  }

  function badgeForError(errPct) {
    if (errPct == null) return { label: t('notDone'), cls: '' };
    if (errPct <= 5) return { label: `🥇 ${t('badgeGold')}`, cls: 'chip-sage' };
    if (errPct <= 12) return { label: `🥈 ${t('badgeSilver')}`, cls: 'chip-amber' };
    if (errPct <= 20) return { label: `🥉 ${t('badgeBronze')}`, cls: 'chip-coral' };
    return { label: `🔁 ${t('badgeRetry')}`, cls: 'chip-coral' };
  }

  function updateStageDots() {
    document.getElementById('dot-explore')?.classList.toggle('done', Explorer.allQuestsDone());
    const anyTwo = REACTIONS.some(r => getTrials(r.id).length >= 2);
    document.getElementById('dot-lab')?.classList.toggle('done', anyTwo);
    const anySolved = REACTIONS.some(r => {
      const s = getSolved(r.id);
      return s.twoPoint != null || s.graphical != null;
    });
    document.getElementById('dot-calculate')?.classList.toggle('done', anySolved);
    const allQuiz = QUIZ_QUESTIONS.every(q => state.quiz[q.id] === q.correct);
    document.getElementById('dot-report')?.classList.toggle('done', allQuiz);
  }

  function switchStage(stageName) {
    document.querySelectorAll('.stage-tab').forEach(tab => {
      tab.classList.toggle('active', tab.dataset.stage === stageName);
    });
    document.querySelectorAll('.stage-panel').forEach(p => {
      p.classList.toggle('active', p.id === `stage-${stageName}`);
    });
    if (stageName === 'calculate') {
      CalculatorStage.setRxn(VirtualLab.getActiveRxnId());
    } else if (stageName === 'lab') {
      VirtualLab.renderAll();
    } else if (stageName === 'report') {
      renderReport();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    playTone('tap');
  }

  // ===================== STAGE 4: REPORT & QUIZ =====================
  function renderReport() {
    const tbody = document.getElementById('report-table-body');
    const banner = document.getElementById('all-mastered-banner');
    if (!tbody) return;

    let masteredCount = 0;
    tbody.innerHTML = REACTIONS.map(r => {
      const runs = getTrials(r.id).length;
      const s = getSolved(r.id);
      const bestErr = [s.tpErr, s.grErr].filter(v => v != null);
      const minErr = bestErr.length ? Math.min(...bestErr) : null;
      const badge = badgeForError(minErr);
      if (s.twoPoint != null || s.graphical != null) masteredCount++;
      return `
        <tr>
          <td>${r.title[state.lang]}</td>
          <td>${runs}</td>
          <td>${s.twoPoint != null ? `${s.twoPoint.toFixed(1)} kJ` : t('notDone')}</td>
          <td>${s.graphical != null ? `${s.graphical.toFixed(1)} kJ` : t('notDone')}</td>
          <td>${s.twoPoint != null || s.graphical != null ? `${r.trueEaKJ.toFixed(1)} kJ` : '—'}</td>
          <td><span class="chip ${badge.cls}">${badge.label}</span></td>
        </tr>
      `;
    }).join('');

    banner.classList.toggle('hidden', masteredCount < REACTIONS.length);

    // Render quiz
    const list = document.getElementById('quiz-list');
    let score = 0;
    list.innerHTML = '';

    QUIZ_QUESTIONS.forEach((q, qi) => {
      const chosen = state.quiz[q.id];
      const isRight = chosen === q.correct;
      if (isRight) score++;

      const box = document.createElement('div');
      box.className = 'quiz-item';
      box.innerHTML = `
        <h4>${qi + 1}. ${q.prompt[state.lang]}</h4>
        <div class="quiz-options"></div>
        ${chosen !== undefined ? `<div class="quiz-exp">${isRight ? '✅ ' : '💡 '}${q.explanation[state.lang]}</div>` : ''}
      `;
      const optsWrap = box.querySelector('.quiz-options');
      q.options.forEach((opt, oi) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'quiz-opt';
        if (chosen !== undefined) {
          if (oi === q.correct) btn.classList.add('correct');
          else if (oi === chosen) btn.classList.add('wrong');
        }
        btn.textContent = opt[state.lang];
        btn.addEventListener('click', () => {
          const alreadyCorrect = state.quiz[q.id] === q.correct;
          state.quiz[q.id] = oi;
          saveState();
          if (oi === q.correct && !alreadyCorrect) {
            addStar(1);
            playTone('chime');
          } else {
            playTone('tap');
          }
          renderReport();
          updateStageDots();
        });
        optsWrap.appendChild(btn);
      });
      list.appendChild(box);
    });

    document.getElementById('quiz-score').textContent = `${score} / ${QUIZ_QUESTIONS.length}`;
  }

  // ===================== MINI SCIENTIFIC CALCULATOR =====================
  function initMiniCalc() {
    const panel = document.getElementById('floating-calc');
    const exprEl = document.getElementById('fcalc-expr');
    const valEl = document.getElementById('fcalc-val');
    let cur = '0';
    let acc = null;
    let pendingOp = null;
    let resetNext = false;

    function fmt(n) {
      if (!Number.isFinite(n)) return t('calcErr');
      if (Math.abs(n) !== 0 && (Math.abs(n) < 0.001 || Math.abs(n) >= 1e7)) {
        return n.toExponential(4);
      }
      return String(Number(n.toPrecision(7)));
    }

    function compute(a, b, op) {
      if (op === '+') return a + b;
      if (op === '-') return a - b;
      if (op === '*') return a * b;
      if (op === '/') return b === 0 ? NaN : a / b;
      return b;
    }

    function update() {
      valEl.textContent = cur;
      exprEl.textContent = acc != null && pendingOp ? `${fmt(acc)} ${pendingOp}` : '\u00a0';
    }

    document.getElementById('btn-open-calc').addEventListener('click', () => {
      panel.classList.toggle('hidden');
      playTone('tap');
    });
    document.getElementById('btn-close-calc').addEventListener('click', () => {
      panel.classList.add('hidden');
    });

    document.getElementById('fcalc-keys').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-k]');
      if (!btn) return;
      const k = btn.dataset.k;
      playTone('tap');

      if (k === 'C') { cur = '0'; acc = null; pendingOp = null; resetNext = false; }
      else if (k === 'back') { cur = cur.length > 1 ? cur.slice(0, -1) : '0'; }
      else if (k === 'R') { cur = '8.31'; resetNext = true; }
      else if (k === 'neg') { cur = cur.startsWith('-') ? cur.slice(1) : (cur === '0' ? '0' : '-' + cur); }
      else if (k === 'ln') { cur = fmt(Math.log(Number(cur))); resetNext = true; }
      else if (k === 'log') { cur = fmt(Math.log10(Number(cur))); resetNext = true; }
      else if (k === 'inv') { cur = fmt(1 / Number(cur)); resetNext = true; }
      else if (['+', '-', '*', '/'].includes(k)) {
        const num = Number(cur);
        if (acc == null) acc = num;
        else if (!resetNext && pendingOp) acc = compute(acc, num, pendingOp);
        pendingOp = k;
        cur = fmt(acc);
        resetNext = true;
      } else if (k === '=') {
        if (acc != null && pendingOp) {
          cur = fmt(compute(acc, Number(cur), pendingOp));
          acc = null; pendingOp = null; resetNext = true;
        }
      } else if (k === '.') {
        if (resetNext) { cur = '0.'; resetNext = false; }
        else if (!cur.includes('.')) cur += '.';
      } else {
        if (resetNext || cur === '0') { cur = k; resetNext = false; }
        else cur += k;
      }
      update();
    });

    // Make calculator draggable on iPad & desktop
    const handle = document.getElementById('fcalc-drag-handle');
    let dragOff = null;
    handle.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      const r = panel.getBoundingClientRect();
      dragOff = { x: e.clientX - r.left, y: e.clientY - r.top };
      handle.setPointerCapture(e.pointerId);
    });
    handle.addEventListener('pointermove', (e) => {
      if (!dragOff) return;
      const nx = Math.max(8, Math.min(window.innerWidth - panel.offsetWidth - 8, e.clientX - dragOff.x));
      const ny = Math.max(8, Math.min(window.innerHeight - panel.offsetHeight - 8, e.clientY - dragOff.y));
      panel.style.left = `${nx}px`;
      panel.style.top = `${ny}px`;
      panel.style.right = 'auto';
      panel.style.bottom = 'auto';
    });
    ['pointerup', 'pointercancel'].forEach(ev => handle.addEventListener(ev, () => { dragOff = null; }));
  }

  function resetAll() {
    if (!window.confirm(t('guideResetConfirm'))) return;
    localStorage.removeItem(STORAGE_KEY);
    state = {
      lang: state.lang,
      sound: state.sound,
      stars: 0,
      trials: { thiosulfate: [], peroxide: [], iodine_propanone: [] },
      solved: {
        thiosulfate: { twoPoint: null, tpErr: null, graphical: null, grErr: null },
        peroxide: { twoPoint: null, tpErr: null, graphical: null, grErr: null },
        iodine_propanone: { twoPoint: null, tpErr: null, graphical: null, grErr: null }
      },
      quiz: {}
    };
    updateStarDisplay(false);
    VirtualLab.renderAll();
    CalculatorStage.refreshView();
    renderReport();
    updateStageDots();
    showToast(t('freshNotebook'));
  }

  function init() {
    loadState();
    updateStarDisplay(false);

    // Language toggle
    document.querySelectorAll('.lang-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        state.lang = btn.dataset.lang;
        saveState();
        applyLanguage();
        playTone('tap');
      });
    });

    // Sound toggle
    const soundBtn = document.getElementById('btn-sound');
    const soundIcon = document.getElementById('sound-icon');
    soundIcon.textContent = state.sound ? '🔊' : '🔇';
    soundBtn.addEventListener('click', () => {
      state.sound = !state.sound;
      soundIcon.textContent = state.sound ? '🔊' : '🔇';
      soundBtn.setAttribute('aria-pressed', String(state.sound));
      saveState();
      if (state.sound) playTone('tap');
    });

    // Stage nav tabs
    document.querySelectorAll('.stage-tab').forEach(tab => {
      tab.addEventListener('click', () => switchStage(tab.dataset.stage));
    });
    document.querySelectorAll('[data-go-stage]').forEach(btn => {
      btn.addEventListener('click', () => switchStage(btn.dataset.goStage));
    });

    // Formula modal
    const modal = document.getElementById('formula-modal');
    document.getElementById('btn-formula').addEventListener('click', () => {
      modal.classList.remove('hidden'); playTone('tap');
    });
    document.getElementById('btn-close-modal').addEventListener('click', () => modal.classList.add('hidden'));
    document.getElementById('btn-got-it').addEventListener('click', () => modal.classList.add('hidden'));
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.add('hidden'); });

    document.getElementById('btn-reset-all').addEventListener('click', resetAll);

    // Init stages
    Explorer.init();
    VirtualLab.init();
    CalculatorStage.init();
    initMiniCalc();
    applyLanguage();
    updateStageDots();
  }

  return {
    init,
    t,
    getLang,
    playTone,
    showToast,
    launchConfetti,
    addStar,
    getTrials,
    saveTrial,
    deleteTrial,
    clearTrials,
    getSolved,
    recordSolved,
    updateStageDots,
    switchStage
  };
})();

document.addEventListener('DOMContentLoaded', () => App.init());
