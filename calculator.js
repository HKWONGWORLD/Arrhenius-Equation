/* ============================================================================
   Arrhenius Lab — Stage 3: Activation Energy Calculators
   Method (i):  Two-Point Method (ln or log₁₀, smart unit/sign hints)
   Method (ii): Graphical Method (interactive touch-friendly Arrhenius plot
                with draggable best-fit line handles, residuals, slope triangle)
   ============================================================================ */

const CalculatorStage = (() => {
  let activeRxnId = 'thiosulfate';
  let activeMethod = 'twopoint'; // 'twopoint' | 'graphical'
  let logBase = 'ln';            // 'ln' | 'log10' (for Two-Point)
  let grLogBase = 'ln';          // 'ln' | 'log10' (for Graphical)
  let selectedTemps = [];        // up to 2 temps for two-point
  let tpHintLevel = 0;
  let grHintLevel = 0;

  // Graphical canvas state
  let canvas, ctx;
  let plotBounds = { xMin: 2.9, xMax: 3.5, yMin: -5, yMax: -1 };
  const PAD = { l: 64, r: 28, t: 28, b: 50 };
  let showResiduals = true;
  let showTriangle = true;
  let showAutoFit = false;
  // User draggable best-fit endpoints (in data coordinates: x in 10^-3 K^-1, y in ln k)
  let userLine = null; // { x1, y1, x2, y2 }
  // Triangle t-positions along the active line (0..1)
  let triFrac = { a: 0.18, b: 0.82 };
  let dragging = null; // 'u1' | 'u2' | 't1' | 't2'
  let hoveredPoint = null;

  function currentRxn() {
    return getReactionById(activeRxnId);
  }

  function getDataPoints(rxn = currentRxn(), useBase = 'ln') {
    const trials = App.getTrials(rxn.id).slice().sort((a, b) => a.tempC - b.tempC);
    return trials.map(tr => {
      const T = tr.tempC + CHEM_CONST.KELVIN_OFFSET;
      const rate = computeProxyRate(rxn, tr.timeSec);
      return {
        tempC: tr.tempC,
        T,
        timeSec: tr.timeSec,
        rate,
        x: (1 / T) * 1000, // ×10⁻³ K⁻¹
        y: useBase === 'log10' ? Math.log10(rate) : Math.log(rate)
      };
    });
  }

  function parseFlexNumber(str) {
    if (!str) return NaN;
    let s = String(str).trim()
      .replace(/−/g, '-')
      .replace(/×/g, '*')
      .replace(/x/gi, '*')
      .replace(/\s+/g, '');
    // Support forms like "3.1*10^-4" or "3.1*10-4"
    s = s.replace(/\*10\^?\(?([+-]?\d+)\)?/i, 'e$1');
    const n = Number(s);
    return Number.isFinite(n) ? n : NaN;
  }

  function renderRxnSelect() {
    const sel = document.getElementById('calc-rxn-select');
    if (!sel) return;
    const lang = App.getLang();
    sel.innerHTML = REACTIONS.map(r => {
      const count = App.getTrials(r.id).length;
      return `<option value="${r.id}" ${r.id === activeRxnId ? 'selected' : ''}>${r.title[lang]} (${count})</option>`;
    }).join('');
  }

  function updateMethodChecks() {
    const solved = App.getSolved(activeRxnId);
    const mcTp = document.getElementById('mc-twopoint');
    const mcGr = document.getElementById('mc-graphical');
    if (mcTp) mcTp.textContent = solved.twoPoint != null ? '✓' : '';
    if (mcGr) mcGr.textContent = solved.graphical != null ? '✓' : '';
  }

  function refreshView() {
    renderRxnSelect();
    updateMethodChecks();
    const pts = getDataPoints();
    const minNeeded = activeMethod === 'twopoint' ? 2 : 3;
    const lockedCard = document.getElementById('calc-locked-card');
    const tpPanel = document.getElementById('panel-twopoint');
    const grPanel = document.getElementById('panel-graphical');

    if (pts.length < minNeeded) {
      lockedCard.classList.remove('hidden');
      tpPanel.classList.remove('active');
      grPanel.classList.remove('active');
      document.getElementById('calc-locked-msg').textContent =
        activeMethod === 'twopoint' ? App.t('lockedTwoPointMsg') : App.t('lockedGraphMsg');
      return;
    }

    lockedCard.classList.add('hidden');
    tpPanel.classList.toggle('active', activeMethod === 'twopoint');
    grPanel.classList.toggle('active', activeMethod === 'graphical');

    if (activeMethod === 'twopoint') {
      renderTwoPoint(pts);
    } else {
      const grPts = getDataPoints(currentRxn(), grLogBase);
      updateGraphicalFormulaUI();
      const autoBtn = document.getElementById('btn-toggle-autofit');
      if (autoBtn) autoBtn.textContent = showAutoFit ? App.t('grHideBestFit') : App.t('grShowBestFit');
      setupPlotBounds(grPts);
      drawPlot();
      renderComparison();
    }
  }

  // ===================== METHOD (i): TWO-POINT =====================
  function updateTwoPointFormula() {
    const el = document.getElementById('tp-formula-display');
    const lblA = document.getElementById('tp-label-a');
    if (logBase === 'ln') {
      el.innerHTML = `ln<span class="frac-inline"><span>k<sub>2</sub></span><span>k<sub>1</sub></span></span> = <span class="frac-inline"><span>E<sub>a</sub></span><span>R</span></span> <span class="paren-block">( <span class="frac-inline"><span>1</span><span>T<sub>1</sub></span></span> − <span class="frac-inline"><span>1</span><span>T<sub>2</sub></span></span> )</span>`;
      lblA.textContent = '1. ln(k₂ / k₁) =';
      document.getElementById('tp-in-log').placeholder = App.t('tpPlaceLn');
    } else {
      el.innerHTML = `log<sub>10</sub><span class="frac-inline"><span>k<sub>2</sub></span><span>k<sub>1</sub></span></span> = <span class="frac-inline"><span>E<sub>a</sub></span><span>2.303 R</span></span> <span class="paren-block">( <span class="frac-inline"><span>1</span><span>T<sub>1</sub></span></span> − <span class="frac-inline"><span>1</span><span>T<sub>2</sub></span></span> )</span>`;
      lblA.textContent = '1. log₁₀(k₂ / k₁) =';
      document.getElementById('tp-in-log').placeholder = App.t('tpPlaceLog');
    }
  }

  function renderTwoPoint(pts) {
    const rxn = currentRxn();
    document.getElementById('tp-th-proxy').textContent = `${rxn.proxySymbol}`;
    updateTwoPointFormula();

    // Auto-select widest pair if none selected yet or invalid
    selectedTemps = selectedTemps.filter(t => pts.some(p => p.tempC === t));
    if (selectedTemps.length === 0 && pts.length >= 2) {
      selectedTemps = [pts[0].tempC, pts[pts.length - 1].tempC];
    }

    const tbody = document.getElementById('tp-table-body');
    tbody.innerHTML = '';

    // Order selected pair so T1 < T2
    const ordered = getOrderedPair(pts);

    pts.forEach(p => {
      const idx = ordered.findIndex(o => o.tempC === p.tempC);
      const tr = document.createElement('tr');
      if (idx === 0) tr.className = 'sel-1';
      if (idx === 1) tr.className = 'sel-2';
      tr.innerHTML = `
        <td>${idx === 0 ? '①' : idx === 1 ? '②' : '○'}</td>
        <td>${p.tempC}</td>
        <td>${p.T}</td>
        <td>${p.timeSec.toFixed(1)}</td>
        <td>${p.rate < 0.1 ? p.rate.toFixed(4) : p.rate.toFixed(3)}</td>
      `;
      tr.addEventListener('click', () => {
        if (selectedTemps.includes(p.tempC)) {
          selectedTemps = selectedTemps.filter(t => t !== p.tempC);
        } else {
          if (selectedTemps.length >= 2) selectedTemps.shift();
          selectedTemps.push(p.tempC);
        }
        clearTPFeedback();
        renderTwoPoint(pts);
        App.playTone('tap');
      });
      tbody.appendChild(tr);
    });

    const p1Text = document.getElementById('tp-p1-text');
    const p2Text = document.getElementById('tp-p2-text');
    const warn = document.getElementById('tp-close-warn');
    const swap = document.getElementById('tp-swap-note');

    if (ordered.length === 2) {
      const [p1, p2] = ordered;
      p1Text.textContent = `T₁=${p1.T} K, k₁=${fmtK(p1.rate)}`;
      p2Text.textContent = `T₂=${p2.T} K, k₂=${fmtK(p2.rate)}`;
      warn.classList.toggle('hidden', Math.abs(p2.T - p1.T) >= 15);
      swap.textContent = App.t('tpSwapHint');
    } else {
      p1Text.textContent = ordered[0] ? `T₁=${ordered[0].T} K, k₁=${fmtK(ordered[0].rate)}` : '—';
      p2Text.textContent = '—';
      warn.classList.add('hidden');
      swap.textContent = App.t('tpWaitTwo');
    }
  }

  function getOrderedPair(pts) {
    const picked = pts.filter(p => selectedTemps.includes(p.tempC));
    return picked.sort((a, b) => a.T - b.T);
  }

  function fmtK(v) {
    return v < 0.1 ? v.toFixed(4) : v.toFixed(3);
  }

  function clearTPFeedback() {
    ['a', 'b', 'c'].forEach(id => {
      document.getElementById(`tp-st-${id}`).textContent = '';
      document.getElementById(`tp-hint-${id}`).textContent = '';
      document.getElementById(`tp-hint-${id}`).className = 'step-hint';
    });
    ['tp-in-log', 'tp-in-inv', 'tp-in-ea'].forEach(id => {
      document.getElementById(id).classList.remove('ok', 'bad');
    });
    document.getElementById('tp-feedback').classList.add('hidden');
  }

  function checkTwoPoint() {
    const pts = getDataPoints();
    const pair = getOrderedPair(pts);
    if (pair.length < 2) {
      App.showToast(App.t('tpWaitTwo'));
      return;
    }
    const [p1, p2] = pair;
    const expectedLog = logBase === 'ln'
      ? Math.log(p2.rate / p1.rate)
      : Math.log10(p2.rate / p1.rate);
    const expectedInv = (1 / p1.T) - (1 / p2.T);
    const factor = logBase === 'ln' ? CHEM_CONST.R_J : 2.303 * CHEM_CONST.R_J;
    const expectedEaKJ = (expectedLog * factor) / expectedInv / 1000;

    const inA = parseFlexNumber(document.getElementById('tp-in-log').value);
    const inB = parseFlexNumber(document.getElementById('tp-in-inv').value);
    const inC = parseFlexNumber(document.getElementById('tp-in-ea').value);

    const okA = checkStep('tp-in-log', 'tp-st-a', 'tp-hint-a', inA, expectedLog, 0.06, 'log');
    const okB = checkStep('tp-in-inv', 'tp-st-b', 'tp-hint-b', inB, expectedInv, 0.07, 'inv');
    const okC = checkStep('tp-in-ea', 'tp-st-c', 'tp-hint-c', inC, expectedEaKJ, 0.06, 'ea');

    const fb = document.getElementById('tp-feedback');
    fb.classList.remove('hidden', 'success', 'info');

    if (okC) {
      const rxn = currentRxn();
      const errPct = Math.abs((inC - rxn.trueEaKJ) / rxn.trueEaKJ) * 100;
      const firstSolve = App.getSolved(rxn.id).twoPoint == null;
      App.recordSolved(rxn.id, 'twoPoint', Number(inC.toFixed(1)), errPct);
      updateMethodChecks();
      App.updateStageDots();

      fb.classList.add('success');
      fb.innerHTML = `
        🎉 <strong>${App.t('tpSuccessTitle')}</strong><br/>
        ${App.t('yourTwoPoint')}: <strong>${inC.toFixed(1)} kJ mol⁻¹</strong> &nbsp;|&nbsp;
        ${App.t('trueValue')}: <strong>${rxn.trueEaKJ.toFixed(1)} kJ mol⁻¹</strong> (${App.t('errorLabel')}: ${errPct.toFixed(1)}%)<br/>
        <em>${App.t('tpTryGraphNext')}</em>
      `;
      if (firstSolve) {
        App.addStar(2);
        App.launchConfetti();
      }
      App.playTone('success');
    } else if (okA && okB) {
      fb.classList.add('info');
      fb.textContent = App.t('hintClose');
      App.playTone('tap');
    } else {
      fb.classList.add('info');
      fb.textContent = App.t('hintOff');
      App.playTone('tap');
    }
  }

  function checkStep(inputId, statusId, hintId, val, expected, relTol, kind) {
    const inp = document.getElementById(inputId);
    const st = document.getElementById(statusId);
    const hint = document.getElementById(hintId);
    inp.classList.remove('ok', 'bad');
    hint.className = 'step-hint';

    if (!Number.isFinite(val)) {
      st.textContent = '❓';
      hint.textContent = App.t('hintCheckNumber');
      return false;
    }

    const tol = Math.max(Math.abs(expected) * relTol, kind === 'inv' ? 1.5e-5 : 0.08);
    if (Math.abs(val - expected) <= tol) {
      inp.classList.add('ok');
      st.textContent = '✅';
      hint.className = 'step-hint ok';
      hint.textContent = App.t('hintCorrect');
      return true;
    }

    inp.classList.add('bad');
    st.textContent = '💡';
    if ((kind === 'ea' && val < 0) || (kind === 'slope' && val > 0)) {
      hint.textContent = App.t('hintSign');
    } else if (kind === 'ea' && Math.abs(val / 1000 - expected) / Math.max(1, expected) < 0.15) {
      hint.textContent = App.t('hintThousandBig');
    } else if ((kind === 'slope' || kind === 'inv') && Math.abs(val * 1000 - expected) / Math.max(1e-9, Math.abs(expected)) < 0.15) {
      hint.textContent = App.t('hintThousandSmall');
    } else if (Math.abs(val - expected) / Math.max(1e-9, Math.abs(expected)) < 0.25) {
      hint.textContent = App.t('hintClose');
    } else {
      hint.textContent = '';
    }
    return false;
  }

  function showTPHint() {
    const pts = getDataPoints();
    const pair = getOrderedPair(pts);
    if (pair.length < 2) return;
    const [p1, p2] = pair;
    tpHintLevel = (tpHintLevel % 3) + 1;
    const logVal = logBase === 'ln' ? Math.log(p2.rate / p1.rate) : Math.log10(p2.rate / p1.rate);
    const invVal = (1 / p1.T) - (1 / p2.T);
    const factor = logBase === 'ln' ? CHEM_CONST.R_J : 2.303 * CHEM_CONST.R_J;
    const fb = document.getElementById('tp-feedback');
    fb.classList.remove('hidden', 'success');
    fb.classList.add('info');

    if (tpHintLevel === 1) {
      fb.innerHTML = `💡 ${App.t('tpHintStep1')} ${logBase}(${fmtK(p2.rate)} / ${fmtK(p1.rate)}) ≈ <strong>${logVal.toFixed(3)}</strong>`;
    } else if (tpHintLevel === 2) {
      fb.innerHTML = `💡 ${App.t('tpHintStep2')} 1/${p1.T} − 1/${p2.T} = ${((1 / p1.T) * 1000).toFixed(4)}×10⁻³ − ${((1 / p2.T) * 1000).toFixed(4)}×10⁻³ ≈ <strong>${invVal.toExponential(2)} K⁻¹</strong>`;
    } else {
      fb.innerHTML = `💡 ${App.t('tpHintStep3')} Eₐ = (${logVal.toFixed(3)} × ${factor.toFixed(1)}) ÷ ${invVal.toExponential(2)} ÷ 1000`;
    }
  }

  function showTPWorked() {
    const pts = getDataPoints();
    const pair = getOrderedPair(pts);
    if (pair.length < 2) return;
    const [p1, p2] = pair;
    const logVal = logBase === 'ln' ? Math.log(p2.rate / p1.rate) : Math.log10(p2.rate / p1.rate);
    const invVal = (1 / p1.T) - (1 / p2.T);
    const factor = logBase === 'ln' ? CHEM_CONST.R_J : 2.303 * CHEM_CONST.R_J;
    const eaJ = (logVal * factor) / invVal;
    const eaKJ = eaJ / 1000;

    const w = document.getElementById('tp-worked');
    w.classList.remove('hidden');
    w.innerHTML = `
      <div>${logBase}(k₂/k₁) = ${logBase}(${fmtK(p2.rate)} / ${fmtK(p1.rate)}) = <strong>${logVal.toFixed(4)}</strong></div>
      <div>1/T₁ − 1/T₂ = 1/${p1.T} − 1/${p2.T} = <strong>${invVal.toExponential(3)} K⁻¹</strong></div>
      <div>Eₐ = (${logVal.toFixed(4)} × ${factor.toFixed(2)}) / ${invVal.toExponential(3)} = ${eaJ.toFixed(0)} J mol⁻¹ = <strong>${eaKJ.toFixed(2)} kJ mol⁻¹</strong></div>
    `;
    document.getElementById('tp-in-log').value = logVal.toFixed(3);
    document.getElementById('tp-in-inv').value = invVal.toExponential(3);
    document.getElementById('tp-in-ea').value = eaKJ.toFixed(1);
    App.playTone('tap');
  }

  // ===================== METHOD (ii): GRAPHICAL =====================
  function updateGraphicalFormulaUI() {
    const isLog = grLogBase === 'log10';
    const eqEl = document.getElementById('gr-formula-display');
    if (eqEl) {
      if (isLog) {
        eqEl.innerHTML = `
          <span class="eq-term eq-k">log<sub>10</sub> k</span>
          = <span class="eq-term eq-exp">(−E<sub>a</sub> / 2.303R)</span> · <span class="eq-term eq-t">(1/T)</span>
          + <span class="eq-term eq-a">log<sub>10</sub> A</span>
        `;
      } else {
        eqEl.innerHTML = `
          <span class="eq-term eq-k">ln k</span>
          = <span class="eq-term eq-exp">(−E<sub>a</sub> / R)</span> · <span class="eq-term eq-t">(1/T)</span>
          + <span class="eq-term eq-a">ln A</span>
        `;
      }
    }
    const eaLbl = document.getElementById('gr-ea-label');
    if (eaLbl) eaLbl.textContent = App.t(isLog ? 'grEaInputLabelLog10' : 'grEaInputLabel');
    const rNote = document.getElementById('gr-r-inline-note');
    if (rNote) rNote.textContent = App.t(isLog ? 'rConstInlineLog10' : 'rConstInline');
    const lnaLbl = document.getElementById('gr-lna-label');
    if (lnaLbl) lnaLbl.textContent = App.t(isLog ? 'grBonusInterceptLog10' : 'grBonusIntercept');
    const slopeIn = document.getElementById('gr-in-slope');
    if (slopeIn) slopeIn.placeholder = App.t(isLog ? 'grSlopePlaceLog10' : 'grSlopePlace');
  }

  function clearGRFeedback() {
    ['a', 'b', 'c'].forEach(id => {
      const st = document.getElementById(`gr-st-${id}`);
      if (st) st.textContent = '';
    });
    ['a', 'b'].forEach(id => {
      const h = document.getElementById(`gr-hint-${id}`);
      if (h) { h.textContent = ''; h.className = 'step-hint'; }
    });
    ['gr-in-slope', 'gr-in-ea', 'gr-in-lna'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.classList.remove('ok', 'bad');
    });
    document.getElementById('gr-feedback')?.classList.add('hidden');
    document.getElementById('gr-worked')?.classList.add('hidden');
  }

  function setupPlotBounds(pts) {
    const xs = pts.map(p => p.x);
    const ys = pts.map(p => p.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const padX = Math.max(0.08, (maxX - minX) * 0.22);
    const padY = Math.max(grLogBase === 'log10' ? 0.25 : 0.45, (maxY - minY) * 0.22);

    plotBounds = {
      xMin: Math.floor((minX - padX) * 20) / 20,
      xMax: Math.ceil((maxX + padX) * 20) / 20,
      yMin: Math.floor((minY - padY) * 4) / 4,
      yMax: Math.ceil((maxY + padY) * 4) / 4
    };

    // Initialize userLine slightly offset from regression so dragging is fun!
    const reg = linearRegression(pts);
    if (!userLine || userLine.rxnId !== activeRxnId || userLine.n !== pts.length || userLine.base !== grLogBase) {
      const spanX = plotBounds.xMax - plotBounds.xMin;
      const lx1 = plotBounds.xMin + spanX * 0.08;
      const lx2 = plotBounds.xMax - spanX * 0.08;
      const midY = (minY + maxY) / 2;
      const gentleOffset = (maxY - minY) * 0.14;
      const clampY = (y) => Math.max(plotBounds.yMin + 0.12, Math.min(plotBounds.yMax - 0.12, y));
      userLine = {
        rxnId: activeRxnId,
        n: pts.length,
        base: grLogBase,
        x1: lx1,
        y1: clampY(reg ? (reg.slope * lx1 + reg.intercept + gentleOffset) : midY + 0.5),
        x2: lx2,
        y2: clampY(reg ? (reg.slope * lx2 + reg.intercept - gentleOffset) : midY - 0.5)
      };
    }
  }

  function toCanvasX(x) {
    return PAD.l + ((x - plotBounds.xMin) / (plotBounds.xMax - plotBounds.xMin)) * (600 - PAD.l - PAD.r);
  }
  function toCanvasY(y) {
    return 400 - PAD.b - ((y - plotBounds.yMin) / (plotBounds.yMax - plotBounds.yMin)) * (400 - PAD.t - PAD.b);
  }
  function toDataX(cx) {
    return plotBounds.xMin + ((cx - PAD.l) / (600 - PAD.l - PAD.r)) * (plotBounds.xMax - plotBounds.xMin);
  }
  function toDataY(cy) {
    return plotBounds.yMin + ((400 - PAD.b - cy) / (400 - PAD.t - PAD.b)) * (plotBounds.yMax - plotBounds.yMin);
  }

  function getActiveLine(pts) {
    const reg = linearRegression(pts);
    if (showAutoFit && reg) {
      return {
        x1: plotBounds.xMin + 0.02,
        y1: reg.slope * (plotBounds.xMin + 0.02) + reg.intercept,
        x2: plotBounds.xMax - 0.02,
        y2: reg.slope * (plotBounds.xMax - 0.02) + reg.intercept,
        slopePerScaledX: reg.slope, // per 10^-3 K^-1
        slopeK: reg.slope * 1000,   // true K
        intercept: reg.intercept,
        isAuto: true
      };
    }
    const dx = userLine.x2 - userLine.x1;
    const dy = userLine.y2 - userLine.y1;
    const s = Math.abs(dx) > 1e-6 ? dy / dx : 0;
    const c = userLine.y1 - s * userLine.x1;
    return {
      x1: userLine.x1, y1: userLine.y1,
      x2: userLine.x2, y2: userLine.y2,
      slopePerScaledX: s,
      slopeK: s * 1000,
      intercept: c,
      isAuto: false
    };
  }

  function drawPlot() {
    if (!ctx) return;
    const pts = getDataPoints(currentRxn(), grLogBase);
    if (pts.length < 2) return;
    const reg = linearRegression(pts);
    const activeLine = getActiveLine(pts);
    const yFnLabel = grLogBase === 'log10' ? 'log₁₀' : 'ln';

    const W = 600, H = 400;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#FFFDF8';
    ctx.fillRect(0, 0, W, H);

    // Subtle warm gridlines
    ctx.strokeStyle = 'rgba(155, 110, 68, 0.13)';
    ctx.lineWidth = 1;
    ctx.font = 'bold 11px monospace';
    ctx.fillStyle = '#7A5E4B';

    const xTicks = 6;
    for (let i = 0; i <= xTicks; i++) {
      const xv = plotBounds.xMin + (i / xTicks) * (plotBounds.xMax - plotBounds.xMin);
      const cx = toCanvasX(xv);
      ctx.beginPath(); ctx.moveTo(cx, PAD.t); ctx.lineTo(cx, H - PAD.b); ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillText(xv.toFixed(2), cx, H - PAD.b + 18);
    }

    const yTicks = 6;
    for (let i = 0; i <= yTicks; i++) {
      const yv = plotBounds.yMin + (i / yTicks) * (plotBounds.yMax - plotBounds.yMin);
      const cy = toCanvasY(yv);
      ctx.beginPath(); ctx.moveTo(PAD.l, cy); ctx.lineTo(W - PAD.r, cy); ctx.stroke();
      ctx.textAlign = 'right';
      ctx.fillText(yv.toFixed(1), PAD.l - 8, cy + 4);
    }

    // Axes
    ctx.strokeStyle = '#6C5343';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(PAD.l, PAD.t);
    ctx.lineTo(PAD.l, H - PAD.b);
    ctx.lineTo(W - PAD.r, H - PAD.b);
    ctx.stroke();

    // Axis titles
    const rxn = currentRxn();
    ctx.fillStyle = '#3B291E';
    ctx.font = 'bold 12.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('1/T  (× 10⁻³ K⁻¹)', PAD.l + (W - PAD.l - PAD.r) / 2, H - 12);
    ctx.save();
    ctx.translate(18, PAD.t + (H - PAD.t - PAD.b) / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(`${yFnLabel}(${rxn.proxySymbol})`, 0, 0);
    ctx.restore();

    // Clip to plot area for lines
    ctx.save();
    ctx.beginPath();
    ctx.rect(PAD.l, PAD.t, W - PAD.l - PAD.r, H - PAD.t - PAD.b);
    ctx.clip();

    // Residuals (dashed vertical error lines from each point to active line)
    if (showResiduals) {
      ctx.strokeStyle = 'rgba(217, 101, 67, 0.48)';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.8;
      for (const p of pts) {
        const yLine = activeLine.slopePerScaledX * p.x + activeLine.intercept;
        ctx.beginPath();
        ctx.moveTo(toCanvasX(p.x), toCanvasY(p.y));
        ctx.lineTo(toCanvasX(p.x), toCanvasY(yLine));
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    // Slope triangle on the active line!
    if (showTriangle) {
      const fx1 = Math.min(triFrac.a, triFrac.b);
      const fx2 = Math.max(triFrac.a, triFrac.b);
      const tx1 = activeLine.x1 + fx1 * (activeLine.x2 - activeLine.x1);
      const ty1 = activeLine.slopePerScaledX * tx1 + activeLine.intercept;
      const tx2 = activeLine.x1 + fx2 * (activeLine.x2 - activeLine.x1);
      const ty2 = activeLine.slopePerScaledX * tx2 + activeLine.intercept;

      const cx1 = toCanvasX(tx1), cy1 = toCanvasY(ty1);
      const cx2 = toCanvasX(tx2), cy2 = toCanvasY(ty2);

      // Soft triangle fill
      ctx.fillStyle = 'rgba(61, 135, 112, 0.12)';
      ctx.beginPath();
      ctx.moveTo(cx1, cy1);
      ctx.lineTo(cx1, cy2);
      ctx.lineTo(cx2, cy2);
      ctx.closePath();
      ctx.fill();

      // Vertical leg (Δy)
      ctx.strokeStyle = '#D96543';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(cx1, cy1); ctx.lineTo(cx1, cy2); ctx.stroke();

      // Horizontal leg (Δx)
      ctx.strokeStyle = '#2F8A7E';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(cx1, cy2); ctx.lineTo(cx2, cy2); ctx.stroke();

      // Labels on legs
      const dy = ty2 - ty1;
      const dx = tx2 - tx1; // in 10^-3 K^-1
      ctx.fillStyle = '#B84422';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`Δy=${dy.toFixed(2)}`, cx1 - 6, (cy1 + cy2) / 2 + 4);
      ctx.fillStyle = '#1F6F65';
      ctx.textAlign = 'center';
      ctx.fillText(`Δx=${dx.toFixed(3)}×10⁻³`, (cx1 + cx2) / 2, cy2 + 16);

      // Update triangle readout box
      document.getElementById('tri-p1').textContent = `(${tx1.toFixed(3)}, ${ty1.toFixed(2)})`;
      document.getElementById('tri-p2').textContent = `(${tx2.toFixed(3)}, ${ty2.toFixed(2)})`;
      document.getElementById('tri-dy').textContent = `${dy.toFixed(3)}`;
      document.getElementById('tri-dx').textContent = `${dx.toFixed(3)}×10⁻³ K⁻¹`;
    }

    // Active line extended nicely
    const exY1 = activeLine.slopePerScaledX * plotBounds.xMin + activeLine.intercept;
    const exY2 = activeLine.slopePerScaledX * plotBounds.xMax + activeLine.intercept;
    ctx.strokeStyle = activeLine.isAuto ? '#2F8A7E' : '#E58C24';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(toCanvasX(plotBounds.xMin), toCanvasY(exY1));
    ctx.lineTo(toCanvasX(plotBounds.xMax), toCanvasY(exY2));
    ctx.stroke();

    ctx.restore();

    // Data points
    for (const p of pts) {
      const cx = toCanvasX(p.x), cy = toCanvasY(p.y);
      ctx.beginPath();
      ctx.arc(cx, cy, hoveredPoint === p ? 9 : 7, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = '#D96543';
      ctx.lineWidth = 3;
      ctx.stroke();

      if (hoveredPoint === p) {
        ctx.fillStyle = '#3B291E';
        const tip = `${p.tempC}°C (${p.x.toFixed(3)}, ${p.y.toFixed(2)})`;
        ctx.font = 'bold 10.5px monospace';
        const tw = ctx.measureText(tip).width + 14;
        const bx = Math.min(W - tw - 10, Math.max(PAD.l + 4, cx - tw / 2));
        const by = Math.max(8, cy - 34);
        roundRect(ctx, bx, by, tw, 22, 8);
        ctx.fill();
        ctx.fillStyle = '#FFF8EE';
        ctx.textAlign = 'center';
        ctx.fillText(tip, bx + tw / 2, by + 14.5);
      }
    }

    // Draggable handles for user line (only when not auto-fit)
    if (!showAutoFit) {
      [
        { x: userLine.x1, y: userLine.y1 },
        { x: userLine.x2, y: userLine.y2 }
      ].forEach(h => {
        const cx = toCanvasX(h.x), cy = toCanvasY(h.y);
        ctx.beginPath();
        ctx.arc(cx, cy, 13, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(229, 140, 36, 0.28)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx, cy, 8.5, 0, Math.PI * 2);
        ctx.fillStyle = '#F59E0B';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.5;
        ctx.fill();
        ctx.stroke();
      });
    }

    // Triangle marker dots on line
    if (showTriangle) {
      [triFrac.a, triFrac.b].forEach(f => {
        const tx = activeLine.x1 + f * (activeLine.x2 - activeLine.x1);
        const ty = activeLine.slopePerScaledX * tx + activeLine.intercept;
        const cx = toCanvasX(tx), cy = toCanvasY(ty);
        ctx.beginPath();
        ctx.arc(cx, cy, 6.5, 0, Math.PI * 2);
        ctx.fillStyle = '#2F8A7E';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.fill();
        ctx.stroke();
      });
    }

    // Update live stats pills
    document.getElementById('gr-live-slope').textContent = `${activeLine.slopeK.toFixed(0)} K`;
    document.getElementById('gr-r2-val').textContent = reg ? reg.r2.toFixed(4) : '—';
    const fitPill = document.getElementById('gr-fit-quality');
    if (reg) {
      const slopeDiffPct = Math.abs((activeLine.slopeK - reg.slope * 1000) / (reg.slope * 1000)) * 100;
      if (showAutoFit || slopeDiffPct <= 5) {
        fitPill.textContent = `🌟 ${App.t('grFitGreat')}`;
        fitPill.style.color = '#2B6956';
      } else if (slopeDiffPct <= 14) {
        fitPill.textContent = `👍 ${App.t('grFitGood')}`;
        fitPill.style.color = '#C46F10';
      } else {
        fitPill.textContent = `↕ ${App.t('grFitAdjust')}`;
        fitPill.style.color = '#B84422';
      }
    }
    const modePill = document.getElementById('gr-line-mode-pill');
    modePill.textContent = showAutoFit ? App.t('grUsingAutoLine') : App.t('grUsingUserLine');
    modePill.className = 'chip ' + (showAutoFit ? 'chip-teal' : 'chip-amber');
  }

  function checkGraphical() {
    const pts = getDataPoints(currentRxn(), grLogBase);
    if (pts.length < 2) return;
    const isLog = grLogBase === 'log10';
    const rFactor = isLog ? 2.303 * CHEM_CONST.R_J : CHEM_CONST.R_J;
    const activeLine = getActiveLine(pts);
    const expectedSlope = activeLine.slopeK;
    const expectedEaKJ = (-expectedSlope * rFactor) / 1000;
    const reg = linearRegression(pts);
    const trueSlope = reg ? reg.slope * 1000 : expectedSlope;

    const inSlope = parseFlexNumber(document.getElementById('gr-in-slope').value);
    const inEa = parseFlexNumber(document.getElementById('gr-in-ea').value);
    const inLnA = parseFlexNumber(document.getElementById('gr-in-lna').value);

    const okA = checkStep('gr-in-slope', 'gr-st-a', 'gr-hint-a', inSlope, expectedSlope, 0.1, 'slope');
    const okB = checkStep('gr-in-ea', 'gr-st-b', 'gr-hint-b', inEa, expectedEaKJ, 0.1, 'ea');

    // Helpful 2.303 misconception check!
    if (!okB && Number.isFinite(inEa)) {
      const hintB = document.getElementById('gr-hint-b');
      if (isLog && Math.abs(inEa * 2.303 - expectedEaKJ) / expectedEaKJ < 0.14) {
        hintB.textContent = App.t('hintForgot2303');
      } else if (!isLog && Math.abs(inEa / 2.303 - expectedEaKJ) / expectedEaKJ < 0.14) {
        hintB.textContent = App.t('hintExtra2303');
      }
    }

    if (Number.isFinite(inLnA)) {
      const okC = Math.abs(inLnA - activeLine.intercept) <= Math.max(isLog ? 0.6 : 1.2, Math.abs(activeLine.intercept) * 0.15);
      document.getElementById('gr-st-c').textContent = okC ? '⭐' : '💡';
    }

    const fb = document.getElementById('gr-feedback');
    fb.classList.remove('hidden', 'success', 'info');

    if (okB) {
      const rxn = currentRxn();
      const errPct = Math.abs((inEa - rxn.trueEaKJ) / rxn.trueEaKJ) * 100;
      const firstSolve = App.getSolved(rxn.id).graphical == null;
      App.recordSolved(rxn.id, 'graphical', Number(inEa.toFixed(1)), errPct);
      updateMethodChecks();
      App.updateStageDots();
      renderComparison();

      fb.classList.add('success');
      fb.innerHTML = `
        🎉 <strong>${App.t('grSuccessTitle')}</strong><br/>
        ${App.t('yourGraphical')}: <strong>${inEa.toFixed(1)} kJ mol⁻¹</strong> &nbsp;|&nbsp;
        ${App.t('trueValue')}: <strong>${rxn.trueEaKJ.toFixed(1)} kJ mol⁻¹</strong> (${App.t('errorLabel')}: ${errPct.toFixed(1)}%)
      `;
      if (firstSolve) {
        App.addStar(3);
        App.launchConfetti();
      }
      App.playTone('success');
    } else if (okA) {
      fb.classList.add('info');
      fb.textContent = isLog
        ? `${App.t('grSlopeHintGreat')} Eₐ = −(${inSlope.toFixed(0)}) × 2.303 × 8.31 ÷ 1000.`
        : `${App.t('grSlopeHintGreat')} Eₐ = −(${inSlope.toFixed(0)}) × 8.31 ÷ 1000.`;
      App.playTone('tap');
    } else {
      const hintLine = Math.abs((expectedSlope - trueSlope) / trueSlope) > 0.18
        ? App.t('grAdjustFirstHint')
        : App.t('hintOff');
      fb.classList.add('info');
      fb.textContent = hintLine;
      App.playTone('tap');
    }
  }

  function showGRHint() {
    const pts = getDataPoints(currentRxn(), grLogBase);
    if (pts.length < 2) return;
    const isLog = grLogBase === 'log10';
    const activeLine = getActiveLine(pts);
    grHintLevel = (grHintLevel % 2) + 1;
    const fb = document.getElementById('gr-feedback');
    fb.classList.remove('hidden', 'success');
    fb.classList.add('info');
    if (grHintLevel === 1) {
      fb.innerHTML = `💡 ${App.t('tpHintStep1')} m = Δy / Δx ≈ <strong>${activeLine.slopeK.toFixed(0)} K</strong>`;
    } else {
      fb.innerHTML = isLog
        ? `💡 ${App.t('tpHintStep2')} Eₐ = −m × 2.303 × 8.31 ÷ 1000 = −(${activeLine.slopeK.toFixed(0)}) × 2.303 × 8.31 ÷ 1000`
        : `💡 ${App.t('tpHintStep2')} Eₐ = −m × 8.31 ÷ 1000 = −(${activeLine.slopeK.toFixed(0)}) × 8.31 ÷ 1000`;
    }
  }

  function showGRWorked() {
    const pts = getDataPoints(currentRxn(), grLogBase);
    const reg = linearRegression(pts);
    if (!reg) return;
    const isLog = grLogBase === 'log10';
    const rFactor = isLog ? 2.303 * CHEM_CONST.R_J : CHEM_CONST.R_J;
    const yFn = isLog ? 'log₁₀' : 'ln';
    showAutoFit = true;
    document.getElementById('btn-toggle-autofit').textContent = App.t('grHideBestFit');
    drawPlot();
    const slopeK = reg.slope * 1000;
    const eaKJ = (-slopeK * rFactor) / 1000;
    const w = document.getElementById('gr-worked');
    w.classList.remove('hidden');
    w.innerHTML = `
      <div>${App.t('grWorkedRegLabel')} ${yFn}(k) = (${reg.slope.toFixed(3)}) × (1/T × 10³) + (${reg.intercept.toFixed(2)}) &nbsp; [R² = ${reg.r2.toFixed(4)}]</div>
      <div>${App.t('grWorkedSlopeLabel')} <strong>${slopeK.toFixed(0)} K</strong></div>
      <div>Eₐ = −m × ${isLog ? '2.303 × ' : ''}R ÷ 1000 = −(${slopeK.toFixed(0)}) × ${isLog ? '2.303 × ' : ''}8.31 ÷ 1000 = <strong>${eaKJ.toFixed(2)} kJ mol⁻¹</strong></div>
    `;
    document.getElementById('gr-in-slope').value = slopeK.toFixed(0);
    document.getElementById('gr-in-ea').value = eaKJ.toFixed(1);
    document.getElementById('gr-in-lna').value = reg.intercept.toFixed(2);
    App.playTone('tap');
  }

  function renderComparison() {
    const box = document.getElementById('gr-comparison');
    const bars = document.getElementById('comp-bars');
    const rxn = currentRxn();
    const solved = App.getSolved(rxn.id);
    if (solved.twoPoint == null && solved.graphical == null) {
      box.classList.add('hidden');
      return;
    }
    box.classList.remove('hidden');
    const maxV = Math.max(rxn.trueEaKJ, solved.twoPoint || 0, solved.graphical || 0) * 1.15;
    const rows = [
      { label: App.t('trueValue'), val: rxn.trueEaKJ, col: '#3D8770' },
      solved.twoPoint != null ? { label: App.t('yourTwoPoint'), val: solved.twoPoint, col: '#D96543' } : null,
      solved.graphical != null ? { label: App.t('yourGraphical'), val: solved.graphical, col: '#E58C24' } : null
    ].filter(Boolean);

    bars.innerHTML = rows.map(r => `
      <div class="comp-row">
        <div class="comp-row-head">
          <span>${r.label}</span>
          <span>${r.val.toFixed(1)} kJ mol⁻¹</span>
        </div>
        <div class="comp-track">
          <div class="comp-bar" style="width:${(r.val / maxV * 100).toFixed(1)}%; background:${r.col}"></div>
        </div>
      </div>
    `).join('');
  }

  function bindCanvasInteractions() {
    canvas.addEventListener('pointerdown', (e) => {
      const rect = canvas.getBoundingClientRect();
      const cx = (e.clientX - rect.left) * (600 / rect.width);
      const cy = (e.clientY - rect.top) * (400 / rect.height);
      const pts = getDataPoints(currentRxn(), grLogBase);
      if (pts.length < 2) return;
      const activeLine = getActiveLine(pts);

      // Check user line handles first (bigger touch hit radius!)
      if (!showAutoFit) {
        const d1 = Math.hypot(cx - toCanvasX(userLine.x1), cy - toCanvasY(userLine.y1));
        const d2 = Math.hypot(cx - toCanvasX(userLine.x2), cy - toCanvasY(userLine.y2));
        if (d1 < 28) { dragging = 'u1'; canvas.setPointerCapture(e.pointerId); return; }
        if (d2 < 28) { dragging = 'u2'; canvas.setPointerCapture(e.pointerId); return; }
      }

      // Check slope triangle handles
      if (showTriangle) {
        const tx1 = activeLine.x1 + triFrac.a * (activeLine.x2 - activeLine.x1);
        const ty1 = activeLine.slopePerScaledX * tx1 + activeLine.intercept;
        const tx2 = activeLine.x1 + triFrac.b * (activeLine.x2 - activeLine.x1);
        const ty2 = activeLine.slopePerScaledX * tx2 + activeLine.intercept;
        if (Math.hypot(cx - toCanvasX(tx1), cy - toCanvasY(ty1)) < 24) {
          dragging = 't1'; canvas.setPointerCapture(e.pointerId); return;
        }
        if (Math.hypot(cx - toCanvasX(tx2), cy - toCanvasY(ty2)) < 24) {
          dragging = 't2'; canvas.setPointerCapture(e.pointerId); return;
        }
      }

      // Tap near a data point to inspect coordinates
      hoveredPoint = null;
      for (const p of pts) {
        if (Math.hypot(cx - toCanvasX(p.x), cy - toCanvasY(p.y)) < 20) {
          hoveredPoint = p;
          break;
        }
      }
      drawPlot();
    });

    canvas.addEventListener('pointermove', (e) => {
      const rect = canvas.getBoundingClientRect();
      const cx = (e.clientX - rect.left) * (600 / rect.width);
      const cy = (e.clientY - rect.top) * (400 / rect.height);
      const pts = getDataPoints(currentRxn(), grLogBase);
      if (pts.length < 2) return;

      if (!dragging) {
        let found = null;
        for (const p of pts) {
          if (Math.hypot(cx - toCanvasX(p.x), cy - toCanvasY(p.y)) < 18) { found = p; break; }
        }
        if (found !== hoveredPoint) {
          hoveredPoint = found;
          drawPlot();
        }
        return;
      }

      const dx = Math.min(plotBounds.xMax, Math.max(plotBounds.xMin, toDataX(cx)));
      const dy = Math.min(plotBounds.yMax, Math.max(plotBounds.yMin, toDataY(cy)));

      if (dragging === 'u1') {
        userLine.x1 = Math.min(userLine.x2 - 0.08, dx);
        userLine.y1 = dy;
      } else if (dragging === 'u2') {
        userLine.x2 = Math.max(userLine.x1 + 0.08, dx);
        userLine.y2 = dy;
      } else if (dragging === 't1' || dragging === 't2') {
        const activeLine = getActiveLine(pts);
        const f = Math.min(0.95, Math.max(0.05, (dx - activeLine.x1) / Math.max(1e-4, activeLine.x2 - activeLine.x1)));
        if (dragging === 't1') triFrac.a = f;
        else triFrac.b = f;
      }
      drawPlot();
    });

    ['pointerup', 'pointercancel'].forEach(evt => {
      canvas.addEventListener(evt, () => { dragging = null; });
    });
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function init() {
    canvas = document.getElementById('arrhenius-canvas');
    if (canvas) {
      ctx = canvas.getContext('2d');
      bindCanvasInteractions();
    }

    document.getElementById('calc-rxn-select').addEventListener('change', (e) => {
      activeRxnId = e.target.value;
      selectedTemps = [];
      userLine = null;
      showAutoFit = false;
      document.getElementById('btn-toggle-autofit').textContent = App.t('grShowBestFit');
      document.getElementById('tp-worked').classList.add('hidden');
      document.getElementById('gr-worked').classList.add('hidden');
      document.getElementById('gr-feedback').classList.add('hidden');
      clearTPFeedback();
      refreshView();
      App.playTone('tap');
    });

    document.querySelectorAll('[data-method]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeMethod = btn.dataset.method;
        document.querySelectorAll('[data-method]').forEach(b => b.classList.toggle('active', b === btn));
        refreshView();
        App.playTone('tap');
      });
    });

    document.querySelectorAll('[data-logbase]').forEach(btn => {
      btn.addEventListener('click', () => {
        logBase = btn.dataset.logbase;
        document.querySelectorAll('[data-logbase]').forEach(b => b.classList.toggle('active', b === btn));
        clearTPFeedback();
        updateTwoPointFormula();
        App.playTone('tap');
      });
    });

    document.querySelectorAll('[data-grlogbase]').forEach(btn => {
      btn.addEventListener('click', () => {
        grLogBase = btn.dataset.grlogbase;
        document.querySelectorAll('[data-grlogbase]').forEach(b => b.classList.toggle('active', b === btn));
        userLine = null;
        clearGRFeedback();
        document.getElementById('gr-in-slope').value = '';
        document.getElementById('gr-in-ea').value = '';
        document.getElementById('gr-in-lna').value = '';
        refreshView();
        App.playTone('tap');
      });
    });

    document.getElementById('btn-load-sample').addEventListener('click', () => {
      VirtualLab.quickFillDemo(activeRxnId);
      VirtualLab.setActiveRxnId(activeRxnId);
      refreshView();
    });

    document.getElementById('btn-tp-check').addEventListener('click', checkTwoPoint);
    document.getElementById('btn-tp-hint').addEventListener('click', showTPHint);
    document.getElementById('btn-tp-solve').addEventListener('click', showTPWorked);

    document.getElementById('chk-residuals').addEventListener('change', (e) => {
      showResiduals = e.target.checked; drawPlot();
    });
    document.getElementById('chk-triangle').addEventListener('change', (e) => {
      showTriangle = e.target.checked; drawPlot();
    });
    document.getElementById('btn-toggle-autofit').addEventListener('click', () => {
      showAutoFit = !showAutoFit;
      document.getElementById('btn-toggle-autofit').textContent = showAutoFit
        ? App.t('grHideBestFit')
        : App.t('grShowBestFit');
      drawPlot();
      App.playTone('tap');
    });

    document.getElementById('btn-gr-check').addEventListener('click', checkGraphical);
    document.getElementById('btn-gr-hint').addEventListener('click', showGRHint);
    document.getElementById('btn-gr-worked').addEventListener('click', showGRWorked);
  }

  function setRxn(id) {
    activeRxnId = id;
    selectedTemps = [];
    userLine = null;
    refreshView();
  }

  return { init, refreshView, setRxn };
})();
