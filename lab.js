/* ============================================================================
   Arrhenius Lab — Stage 2: Interactive Virtual Kinetics Lab
   Three authentic reactions:
   1. Disappearing Cross (Na₂S₂O₃ + 2HCl → S(s)↓)
   2. O₂ Gas Syringe (2H₂O₂ → 2H₂O + O₂(g), KI catalyst)
   3. Iodine Amber Fade (CH₃COCH₃ + I₂ → CH₃COCH₂I + HI)
   ============================================================================ */

const VirtualLab = (() => {
  let activeRxnId = 'thiosulfate';
  let tempC = 30;
  let speedMult = 4;
  let mode = 'manual'; // 'manual' | 'auto'
  let running = false;
  let pouring = 0;     // 0..1 pour animation progress
  let elapsedVirtual = 0;
  let targetTimeSec = 18;
  let noisyTargetSec = 18;
  let lastFrame = 0;
  let bubbles = [];
  let canvas, ctx;
  let showCalcCols = true;

  function currentRxn() {
    return getReactionById(activeRxnId);
  }

  function initBubbles() {
    bubbles = [];
    for (let i = 0; i < 24; i++) {
      bubbles.push({
        x: (Math.random() - 0.5) * 90,
        y: Math.random() * 80,
        r: 2 + Math.random() * 3.5,
        v: 0.5 + Math.random() * 1.1
      });
    }
  }

  function renderReactionPicker() {
    const host = document.getElementById('reaction-picker');
    if (!host) return;
    const lang = App.getLang();
    host.innerHTML = '';

    REACTIONS.forEach(rxn => {
      const trials = App.getTrials(rxn.id);
      const solved = App.getSolved(rxn.id);
      const hasAny = solved.twoPoint != null || solved.graphical != null;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rxn-card' + (rxn.id === activeRxnId ? ' active' : '');
      const stars = '★'.repeat(rxn.difficulty) + '☆'.repeat(3 - rxn.difficulty);
      btn.innerHTML = `
        <div class="rxn-card-top">
          <strong>${rxn.icon === 'cross' ? '❌' : rxn.icon === 'syringe' ? '💉' : '🧪'} ${rxn.title[lang]}</strong>
          <span class="chip ${hasAny ? 'chip-sage' : 'chip-amber'}">${stars}</span>
        </div>
        <small>${rxn.subtitle[lang]}</small>
        <div class="rxn-badge-row">
          <span style="color:${rxn.accent}">${trials.length} ${App.t('pointsCount')}</span>
          <span>${hasAny ? `${App.t('trueEaSolved')} ${rxn.trueEaKJ.toFixed(1)}` : App.t('trueEaHidden')}</span>
        </div>
      `;
      btn.addEventListener('click', () => {
        if (running) stopRun(true);
        activeRxnId = rxn.id;
        tempC = rxn.defaultC;
        syncTempControls();
        renderAll();
        App.playTone('tap');
      });
      host.appendChild(btn);
    });
  }

  function syncTempControls() {
    const rxn = currentRxn();
    const slider = document.getElementById('lab-temp-slider');
    if (slider) {
      slider.min = rxn.minC;
      slider.max = rxn.maxC;
      slider.step = rxn.stepC;
      slider.value = tempC;
    }
    const disp = document.getElementById('lab-temp-display');
    if (disp) disp.textContent = `${tempC} °C (${tempC + CHEM_CONST.KELVIN_OFFSET} K)`;
  }

  function renderBenchInfo() {
    const rxn = currentRxn();
    const lang = App.getLang();
    document.getElementById('lab-rxn-title').textContent = rxn.title[lang];
    document.getElementById('lab-rxn-eq').innerHTML = rxn.equationHTML;
    document.getElementById('lab-proxy-chip').textContent = `${rxn.proxySymbol} (${rxn.proxyUnit})`;
    document.getElementById('lab-proxy-note').textContent = rxn.whyProxy[lang];

    const hintKey = rxn.icon === 'cross' ? 'crossHint' : rxn.icon === 'syringe' ? 'syringeHint' : 'fadeHint';
    document.getElementById('lab-rxn-hint').textContent = App.t(hintKey);

    const actionBtn = document.getElementById('btn-lab-action');
    const actionTxt = document.getElementById('lab-action-text');
    const actionIcon = document.getElementById('lab-action-icon');
    if (running) {
      actionBtn.classList.add('stop-mode');
      actionIcon.textContent = '⏹️';
      actionTxt.textContent = rxn.stopBtn[lang];
    } else {
      actionBtn.classList.remove('stop-mode');
      actionIcon.textContent = rxn.icon === 'syringe' ? '💨' : '🧪';
      actionTxt.textContent = rxn.actionBtn[lang];
    }
  }

  function renderNotebook() {
    const rxn = currentRxn();
    const trials = App.getTrials(rxn.id).slice().sort((a, b) => a.tempC - b.tempC);
    const tbody = document.getElementById('lab-table-body');
    const empty = document.getElementById('lab-empty-state');
    const table = document.getElementById('lab-table');
    const thProxy = document.getElementById('th-proxy');
    const nbCount = document.getElementById('nb-count');

    nbCount.textContent = trials.length;
    thProxy.textContent = `${rxn.proxySymbol} (${rxn.proxyUnit})`;
    table.classList.toggle('hide-calc', !showCalcCols);

    // Progress bar
    const fill = document.getElementById('lab-progress-fill');
    const txt = document.getElementById('lab-progress-text');
    const pct = Math.min(100, (trials.length / 5) * 100);
    fill.style.width = `${pct}%`;
    if (trials.length < 2) txt.textContent = App.t('unlockTwoPoint');
    else if (trials.length < 5) txt.textContent = App.t('unlockGraph');
    else txt.textContent = App.t('unlockReady');

    tbody.innerHTML = '';
    empty.style.display = trials.length === 0 ? 'block' : 'none';

    trials.forEach((tr) => {
      const T = tr.tempC + CHEM_CONST.KELVIN_OFFSET;
      const rate = computeProxyRate(rxn, tr.timeSec);
      const invT = (1 / T) * 1000;
      const lnK = Math.log(rate);
      const row = document.createElement('tr');
      row.innerHTML = `
        <td>${tr.tempC}</td>
        <td>${T}</td>
        <td>${tr.timeSec.toFixed(1)}</td>
        <td>${rate < 0.1 ? rate.toFixed(4) : rate.toFixed(3)}</td>
        <td class="col-calc">${invT.toFixed(3)}</td>
        <td class="col-calc">${lnK.toFixed(2)}</td>
        <td><button type="button" class="row-del-btn" title="Delete" data-temp="${tr.tempC}">✕</button></td>
      `;
      row.querySelector('.row-del-btn').addEventListener('click', () => {
        App.deleteTrial(rxn.id, tr.tempC);
        renderReactionPicker();
        renderNotebook();
        App.updateStageDots();
        App.playTone('tap');
      });
      tbody.appendChild(row);
    });
  }

  function showBenchToast(msg, isWarn = false) {
    const el = document.getElementById('bench-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.toggle('warn', isWarn);
    el.classList.add('show');
    clearTimeout(el._timer);
    el._timer = setTimeout(() => el.classList.remove('show'), 2900);
  }

  function startRun() {
    const rxn = currentRxn();
    running = true;
    pouring = 1.0;
    elapsedVirtual = 0;
    targetTimeSec = computeTrueTime(rxn, tempC);
    // Natural tiny experimental noise (±2.2%) so graphs look authentic!
    const scatter = 1 + (Math.random() - 0.5) * 0.044;
    noisyTargetSec = targetTimeSec * scatter;
    App.playTone('pour');
    renderBenchInfo();
  }

  function stopRun(cancelled = false) {
    if (!running) return;
    running = false;
    pouring = 0;
    const rxn = currentRxn();

    if (cancelled) {
      elapsedVirtual = 0;
      document.getElementById('lab-stopwatch').textContent = '0.0';
      renderBenchInfo();
      return;
    }

    const measuredTime = Math.max(0.8, elapsedVirtual);
    const errPct = ((measuredTime - noisyTargetSec) / noisyTargetSec) * 100;
    const absErr = Math.abs(errPct);

    // Record trial
    const replaced = App.saveTrial(rxn.id, tempC, Number(measuredTime.toFixed(1)));
    App.playTone(absErr <= 10 ? 'ding' : 'tap');

    if (mode === 'auto') {
      showBenchToast(`${App.t('trialRecorded')} ${measuredTime.toFixed(1)} s · ${App.t('autoNote')}`);
    } else if (absErr <= 4.5) {
      showBenchToast(`🌟 ${App.t('accuracySharp')} ${measuredTime.toFixed(1)} s (${App.t('offBy')} ${absErr.toFixed(1)}%)`);
    } else if (absErr <= 12) {
      showBenchToast(`👍 ${App.t('accuracyGood')} ${measuredTime.toFixed(1)} s (${App.t('offBy')} ${absErr.toFixed(1)}%)`);
    } else if (errPct < 0) {
      showBenchToast(`${App.t('accuracyEarly')} ${measuredTime.toFixed(1)} s (${App.t('offBy')} ${absErr.toFixed(0)}%)`, true);
    } else {
      showBenchToast(`${App.t('accuracyLate')} ${measuredTime.toFixed(1)} s (${App.t('offBy')} ${absErr.toFixed(0)}%)`, true);
    }

    if (replaced) {
      App.showToast(`${App.t('replacedTrial')} ${tempC} °C`);
    }

    renderBenchInfo();
    renderReactionPicker();
    renderNotebook();
    App.updateStageDots();
  }

  function quickFillDemo(rxnId = activeRxnId) {
    const rxn = getReactionById(rxnId);
    const span = rxn.maxC - rxn.minC;
    const temps = [
      rxn.minC,
      Math.round((rxn.minC + span * 0.25) / 5) * 5,
      Math.round((rxn.minC + span * 0.5) / 5) * 5,
      Math.round((rxn.minC + span * 0.75) / 5) * 5,
      rxn.maxC
    ];
    temps.forEach(t => {
      const trueT = computeTrueTime(rxn, t);
      const noisy = trueT * (1 + (Math.random() - 0.5) * 0.055);
      App.saveTrial(rxn.id, t, Number(Math.max(1.2, noisy).toFixed(1)));
    });
    renderReactionPicker();
    renderNotebook();
    App.updateStageDots();
    App.playTone('chime');
  }

  function drawLabCanvas(dt) {
    if (!ctx) return;
    const rxn = currentRxn();
    const W = 560, H = 320;
    ctx.clearRect(0, 0, W, H);

    // Warm sunlit lab bench background
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#FFF8EE');
    bg.addColorStop(0.68, '#FDEBD6');
    bg.addColorStop(1, '#E7C8A4');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle tile backsplash
    ctx.strokeStyle = 'rgba(155, 110, 68, 0.07)';
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 46) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 224); ctx.stroke();
    }
    for (let y = 0; y < 224; y += 38) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    // Wooden lab benchtop
    ctx.fillStyle = '#D9B68E';
    ctx.fillRect(0, 224, W, 96);
    ctx.fillStyle = '#BE9468';
    ctx.fillRect(0, 224, W, 4);

    // Calculate progress 0..1+ (based on noisyTargetSec)
    const prog = running ? (elapsedVirtual / Math.max(0.5, noisyTargetSec)) : 0;
    const clampedProg = Math.min(1.25, prog);
    const tNorm = (tempC - rxn.minC) / Math.max(1, rxn.maxC - rxn.minC);

    // Draw warm water bath heater base
    const drawWaterBath = (cx) => {
      ctx.fillStyle = '#5B4639';
      roundRect(ctx, cx - 96, 212, 192, 22, 7);
      ctx.fill();
      // Glow bar
      const r = Math.round(120 + tNorm * 130);
      const g = Math.round(165 - tNorm * 70);
      const b = Math.round(190 - tNorm * 140);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      roundRect(ctx, cx - 70, 216, 140, 6, 3);
      ctx.fill();
      // Bath temp digital chip
      ctx.fillStyle = '#3B291E';
      roundRect(ctx, cx - 32, 223, 64, 10, 4);
      ctx.fill();
      ctx.fillStyle = '#FFD58C';
      ctx.font = 'bold 8.5px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${tempC} °C`, cx, 231);
    };

    // Side thermometer helper
    const drawThermometer = (tx, ty) => {
      ctx.fillStyle = '#FFFDF9';
      ctx.strokeStyle = '#9C7C62';
      ctx.lineWidth = 2;
      roundRect(ctx, tx - 7, ty, 14, 108, 7);
      ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(tx, ty + 112, 12, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      const mh = 18 + tNorm * 76;
      ctx.fillStyle = '#E05B45';
      roundRect(ctx, tx - 3.5, ty + 108 - mh, 7, mh + 6, 3.5);
      ctx.fill();
      ctx.beginPath(); ctx.arc(tx, ty + 112, 8.5, 0, Math.PI * 2);
      ctx.fill();
    };

    if (rxn.icon === 'cross') {
      // === REACTION 1: DISAPPEARING CROSS ===
      drawWaterBath(230);
      drawThermometer(96, 86);

      // Paper mat with big bold black X
      ctx.fillStyle = '#FFFFFF';
      roundRect(ctx, 152, 198, 156, 16, 4);
      ctx.fill();
      ctx.strokeStyle = '#D5C3AE';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Main conical flask
      function flask() {
        ctx.beginPath();
        ctx.moveTo(206, 76);
        ctx.lineTo(206, 118);
        ctx.lineTo(156, 202);
        ctx.quadraticCurveTo(152, 212, 164, 212);
        ctx.lineTo(296, 212);
        ctx.quadraticCurveTo(308, 212, 304, 202);
        ctx.lineTo(254, 118);
        ctx.lineTo(254, 76);
        ctx.closePath();
      }

      // Draw liquid inside flask with turbidity hiding the X!
      ctx.save();
      flask();
      ctx.clip();

      // Base slightly clear liquid
      ctx.fillStyle = 'rgba(232, 244, 248, 0.72)';
      ctx.fillRect(148, 140, 164, 76);

      // The black cross seen through the liquid!
      ctx.strokeStyle = '#2B2118';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(204, 168); ctx.lineTo(256, 198);
      ctx.moveTo(256, 168); ctx.lineTo(204, 198);
      ctx.stroke();

      // Colloidal yellow sulfur opacity layer grows smoothly as prog -> 1
      const sulfurAlpha = running ? Math.min(0.99, Math.pow(clampedProg, 1.45) * 0.96) : 0.04;
      ctx.fillStyle = `rgba(244, 224, 152, ${sulfurAlpha})`;
      ctx.fillRect(148, 140, 164, 76);

      ctx.restore();

      // Glass outline
      flask();
      ctx.strokeStyle = 'rgba(110, 82, 58, 0.55)';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Top-down inspection loupe on the RIGHT!
      const lx = 418, ly = 158, lr = 58;
      ctx.fillStyle = '#FFFDF9';
      ctx.beginPath(); ctx.arc(lx, ly, lr + 8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#C99B69';
      ctx.lineWidth = 4;
      ctx.stroke();

      // Cross inside loupe (clear → obscured!)
      ctx.save();
      ctx.beginPath(); ctx.arc(lx, ly, lr - 2, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = '#F9F6EE';
      ctx.fillRect(lx - lr, ly - lr, lr * 2, lr * 2);
      ctx.strokeStyle = '#241B14';
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(lx - 26, ly - 26); ctx.lineTo(lx + 26, ly + 26);
      ctx.moveTo(lx + 26, ly - 26); ctx.lineTo(lx - 26, ly + 26);
      ctx.stroke();
      const topSulfur = running ? Math.min(0.995, Math.pow(clampedProg, 1.55) * 0.985) : 0;
      ctx.fillStyle = `rgba(241, 218, 134, ${topSulfur})`;
      ctx.fillRect(lx - lr, ly - lr, lr * 2, lr * 2);
      ctx.restore();

      ctx.fillStyle = '#6C5343';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(App.t('topViewLabel'), lx, ly + lr + 24);

      // Cloudiness bar
      ctx.fillStyle = '#6C5343';
      ctx.font = 'bold 10px monospace';
      ctx.fillText(`${App.t('turbidityLabel')}: ${Math.round(Math.min(100, clampedProg * 100))}%`, lx, ly - lr - 16);

    } else if (rxn.icon === 'syringe') {
      // === REACTION 2: O₂ GAS SYRINGE ===
      drawWaterBath(172);
      drawThermometer(60, 86);

      // Delivery tube from flask bung to gas syringe
      ctx.strokeStyle = 'rgba(130, 108, 92, 0.7)';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(172, 74);
      ctx.lineTo(172, 48);
      ctx.lineTo(298, 48);
      ctx.lineTo(298, 128);
      ctx.lineTo(318, 128);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 3.5;
      ctx.stroke();

      // Conical flask
      function sFlask() {
        ctx.beginPath();
        ctx.moveTo(148, 86);
        ctx.lineTo(148, 126);
        ctx.lineTo(106, 202);
        ctx.quadraticCurveTo(102, 212, 114, 212);
        ctx.lineTo(230, 212);
        ctx.quadraticCurveTo(242, 212, 238, 202);
        ctx.lineTo(196, 126);
        ctx.lineTo(196, 86);
        ctx.closePath();
      }
      ctx.save();
      sFlask();
      ctx.clip();
      ctx.fillStyle = 'rgba(182, 232, 224, 0.78)';
      ctx.fillRect(100, 146, 144, 68);
      // Fizzing O₂ bubbles
      const bRate = running ? (1.2 + tNorm * 2.5) : 0.35;
      for (const b of bubbles) {
        b.y -= b.v * 52 * bRate * dt;
        if (b.y < 0) { b.y = 62; b.x = (Math.random() - 0.5) * 90; }
        ctx.beginPath();
        ctx.arc(172 + b.x, 150 + b.y, running ? b.r : b.r * 0.65, 0, Math.PI * 2);
        ctx.fillStyle = running ? 'rgba(255,255,255,0.86)' : 'rgba(255,255,255,0.4)';
        ctx.fill();
      }
      ctx.restore();
      sFlask();
      ctx.strokeStyle = 'rgba(110, 82, 58, 0.55)';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Rubber bung
      ctx.fillStyle = '#5E493C';
      roundRect(ctx, 144, 72, 56, 18, 5);
      ctx.fill();

      // Gas Syringe barrel (horizontal, graduated 0..50 cm³!)
      const syX = 318, syY = 104, syW = 190, syH = 48;
      ctx.fillStyle = 'rgba(255,255,255,0.86)';
      ctx.strokeStyle = 'rgba(105, 82, 66, 0.65)';
      ctx.lineWidth = 3;
      roundRect(ctx, syX, syY, syW, syH, 6);
      ctx.fill(); ctx.stroke();

      // Collected volume (target = 40.0 cm³)
      const vol = running ? Math.min(50, clampedProg * 40.0) : 0;
      const fillW = (vol / 50) * (syW - 16);

      // Soft gas tint
      ctx.fillStyle = 'rgba(165, 224, 214, 0.42)';
      ctx.fillRect(syX + 3, syY + 3, fillW, syH - 6);

      // Target 40 cm³ marker line!
      const targetX = syX + (40 / 50) * (syW - 16);
      ctx.strokeStyle = '#D96543';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(targetX, syY - 12);
      ctx.lineTo(targetX, syY + syH + 12);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#C44527';
      ctx.font = 'bold 10.5px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('40.0 cm³', targetX, syY - 16);

      // Graduations
      ctx.strokeStyle = '#6C5343';
      ctx.lineWidth = 1.5;
      ctx.fillStyle = '#6C5343';
      ctx.font = 'bold 9px monospace';
      for (let v = 0; v <= 50; v += 10) {
        const gx = syX + (v / 50) * (syW - 16);
        ctx.beginPath();
        ctx.moveTo(gx, syY + syH);
        ctx.lineTo(gx, syY + syH - 10);
        ctx.stroke();
        ctx.fillText(`${v}`, gx, syY + syH + 14);
      }

      // Syringe plunger
      const px = syX + fillW;
      ctx.fillStyle = '#4B3A2F';
      roundRect(ctx, px, syY + 5, 14, syH - 10, 4);
      ctx.fill();
      // Plunger rod
      ctx.fillStyle = '#C7B8A8';
      roundRect(ctx, px + 14, syY + 18, 42, 12, 3);
      ctx.fill();
      ctx.fillStyle = '#8F7763';
      roundRect(ctx, px + 54, syY + 6, 8, syH - 12, 3);
      ctx.fill();

      // Stand supporting syringe
      ctx.fillStyle = '#756254';
      ctx.fillRect(390, 152, 8, 72);
      ctx.fillRect(365, 218, 58, 10);

      // Volume badge pill (clean background over stand)
      ctx.fillStyle = 'rgba(255, 253, 248, 0.94)';
      roundRect(ctx, 314, 180, 194, 28, 14);
      ctx.fill();
      ctx.strokeStyle = 'rgba(43, 105, 86, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#2B6956';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${App.t('collectedVolLabel')}: ${vol.toFixed(1)} cm³`, 411, 198);

    } else {
      // === REACTION 3: IODINE AMBER FADE ===
      drawWaterBath(236);
      drawThermometer(94, 86);

      // Glowing amber optical ring around flask
      ctx.strokeStyle = 'rgba(217, 130, 43, 0.25)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.ellipse(236, 174, 96, 18, 0, 0, Math.PI * 2);
      ctx.stroke();

      function iFlask() {
        ctx.beginPath();
        ctx.moveTo(212, 76);
        ctx.lineTo(212, 118);
        ctx.lineTo(164, 202);
        ctx.quadraticCurveTo(160, 212, 172, 212);
        ctx.lineTo(300, 212);
        ctx.quadraticCurveTo(312, 212, 308, 202);
        ctx.lineTo(260, 118);
        ctx.lineTo(260, 76);
        ctx.closePath();
      }
      ctx.save();
      iFlask();
      ctx.clip();
      // Amber iodine fades to crystal clear!
      const rem = running ? Math.max(0, 1 - clampedProg) : 1;
      const alpha = 0.08 + Math.pow(rem, 1.15) * 0.88;
      const col = ctx.createLinearGradient(0, 138, 0, 212);
      col.addColorStop(0, `rgba(182, 86, 22, ${alpha})`);
      col.addColorStop(1, `rgba(128, 48, 12, ${Math.min(0.95, alpha * 1.08)})`);
      ctx.fillStyle = col;
      ctx.fillRect(156, 138, 160, 76);
      ctx.restore();

      iFlask();
      ctx.strokeStyle = 'rgba(110, 82, 58, 0.55)';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Digital absorbance meter on the right
      const mx = 368, my = 104, mw = 126, mh = 106;
      ctx.fillStyle = '#4B3A2F';
      roundRect(ctx, mx, my, mw, mh, 14);
      ctx.fill();
      ctx.fillStyle = '#FFF9EF';
      roundRect(ctx, mx + 12, my + 24, mw - 24, 48, 8);
      ctx.fill();

      const absVal = running ? Math.max(0, 1 - clampedProg) : 1.0;
      ctx.fillStyle = '#C44B27';
      ctx.font = 'bold 26px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(absVal.toFixed(2), mx + mw / 2, my + 57);

      ctx.fillStyle = '#FBD59D';
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText(App.t('absorbanceLabel'), mx + mw / 2, my + 16);

      // Color bar swatch inside meter
      const swAlpha = 0.06 + absVal * 0.9;
      ctx.fillStyle = `rgba(168, 72, 18, ${swAlpha})`;
      roundRect(ctx, mx + 18, my + 82, mw - 36, 12, 6);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Pour animation (small tilting reagent beaker)
    if (pouring > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, pouring * 1.4);
      ctx.translate(160, 56);
      ctx.rotate(-0.65 * Math.sin(pouring * Math.PI));
      ctx.fillStyle = 'rgba(255,253,248,0.9)';
      ctx.strokeStyle = '#9C7C62';
      ctx.lineWidth = 2.5;
      roundRect(ctx, -18, -24, 34, 40, 5);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = rxn.color;
      ctx.fillRect(-15, -4, 28, 17);
      ctx.restore();
    }
  }

  function tick(now) {
    if (!lastFrame) lastFrame = now;
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;

    if (document.getElementById('stage-lab')?.classList.contains('active')) {
      if (pouring > 0) pouring = Math.max(0, pouring - dt * 1.4);

      if (running) {
        // Smart speed capping so ultra-hot runs remain fun & readable!
        const effectiveSpeed = targetTimeSec < 5 ? Math.min(speedMult, 2) : speedMult;
        elapsedVirtual += dt * effectiveSpeed;
        document.getElementById('lab-stopwatch').textContent = elapsedVirtual.toFixed(1);

        if (mode === 'auto' && elapsedVirtual >= noisyTargetSec) {
          elapsedVirtual = noisyTargetSec;
          document.getElementById('lab-stopwatch').textContent = elapsedVirtual.toFixed(1);
          stopRun(false);
        } else if (elapsedVirtual >= noisyTargetSec * 1.65) {
          // Safety auto-stop if user walks away
          stopRun(false);
        }
      }
      drawLabCanvas(dt);
    }

    requestAnimationFrame(tick);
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

  function renderAll() {
    renderReactionPicker();
    renderBenchInfo();
    renderNotebook();
    syncTempControls();
  }

  function init() {
    canvas = document.getElementById('lab-canvas');
    if (!canvas) return;
    ctx = canvas.getContext('2d');
    initBubbles();

    const slider = document.getElementById('lab-temp-slider');
    slider.addEventListener('input', () => {
      if (running) stopRun(true);
      tempC = Number(slider.value);
      syncTempControls();
    });

    document.getElementById('lab-temp-minus').addEventListener('click', () => {
      if (running) stopRun(true);
      const rxn = currentRxn();
      tempC = Math.max(rxn.minC, tempC - rxn.stepC);
      syncTempControls();
      App.playTone('tap');
    });

    document.getElementById('lab-temp-plus').addEventListener('click', () => {
      if (running) stopRun(true);
      const rxn = currentRxn();
      tempC = Math.min(rxn.maxC, tempC + rxn.stepC);
      syncTempControls();
      App.playTone('tap');
    });

    document.querySelectorAll('[data-speed]').forEach(btn => {
      btn.addEventListener('click', () => {
        speedMult = Number(btn.dataset.speed);
        document.querySelectorAll('[data-speed]').forEach(b => b.classList.toggle('active', b === btn));
        App.playTone('tap');
      });
    });

    document.querySelectorAll('[data-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        mode = btn.dataset.mode;
        document.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('active', b === btn));
        App.playTone('tap');
      });
    });

    document.getElementById('btn-lab-action').addEventListener('click', () => {
      if (!running) startRun();
      else stopRun(false);
    });

    document.getElementById('chk-show-cols').addEventListener('change', (e) => {
      showCalcCols = e.target.checked;
      renderNotebook();
    });

    document.getElementById('btn-quick-demo').addEventListener('click', () => {
      if (running) stopRun(true);
      quickFillDemo(activeRxnId);
      App.showToast(App.t('quickDemoAdded'));
    });

    document.getElementById('btn-clear-trials').addEventListener('click', () => {
      if (running) stopRun(true);
      App.clearTrials(activeRxnId);
      renderReactionPicker();
      renderNotebook();
      App.updateStageDots();
      App.playTone('tap');
    });

    renderAll();
    requestAnimationFrame(tick);
  }

  function getActiveRxnId() { return activeRxnId; }
  function setActiveRxnId(id) {
    activeRxnId = id;
    const rxn = currentRxn();
    tempC = rxn.defaultC;
    renderAll();
  }

  return { init, renderAll, quickFillDemo, getActiveRxnId, setActiveRxnId };
})();
