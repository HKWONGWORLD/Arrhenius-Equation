/* ============================================================================
   Arrhenius Lab — Stage 1: Synchronized Macro & Micro Explorer
   Renders:
   1. Macroscopic Flask (hotplate glow, thermometer, bubbling, color progress)
   2. Microscopic Collision Chamber (2D physics, Maxwell–Boltzmann speeds,
      steric factor, energy threshold sparks, tap-to-energize!)
   3. Maxwell–Boltzmann Energy Distribution Curve (shaded E ≥ Ea area)
   4. Energy Profile Diagram (with animated catalysed pathway + bouncing balls)
   ============================================================================ */

const Explorer = (() => {
  let state = {
    tempK: 298,
    baseEaKJ: 55,
    catalyst: false,
    rxnType: 'exo', // 'exo' | 'endo'
    stericP: 0.45,
    counts: { eff: 0, low: 0, angle: 0 },
    batchRunning: false,
    batchProgress: 0,
    batchElapsed: 0,
    batchTargetSec: 12,
    batchDoneSec: null,
    quests: { q1: false, q2: false, q3: false }
  };

  const A_FACTOR = 4.5e9; // Illustrative pre-exponential factor so k is readable around 298 K
  let molecules = [];
  let sparks = [];
  let bubbles = [];
  let epDots = [];
  let lastFrame = 0;
  let rafId = null;

  // Canvases
  let macroCanvas, macroCtx;
  let microCanvas, microCtx;
  let mbCanvas, mbCtx;
  let epCanvas, epCtx;

  function effectiveEaKJ() {
    return state.catalyst ? Math.max(15, state.baseEaKJ - 20) : state.baseEaKJ;
  }

  function calcK(tempK = state.tempK, eaKJ = effectiveEaKJ()) {
    return A_FACTOR * Math.exp(-(eaKJ * 1000) / (CHEM_CONST.R_J * tempK));
  }

  function calcFraction(tempK = state.tempK, eaKJ = effectiveEaKJ()) {
    return Math.exp(-(eaKJ * 1000) / (CHEM_CONST.R_J * tempK));
  }

  function speedScaleForTemp(tempK) {
    // Visual speed proportional to sqrt(T / 298)
    return 108 * Math.sqrt(tempK / 298);
  }

  function initMolecules() {
    molecules = [];
    const total = 24;
    const baseSpeed = speedScaleForTemp(state.tempK);
    for (let i = 0; i < total; i++) {
      const kind = i % 2 === 0 ? 'A' : 'B';
      const angle = Math.random() * Math.PI * 2;
      // Approximate 2D Maxwell-Boltzmann (Rayleigh) speed factor
      const u = Math.max(0.05, Math.random());
      const speedFactor = Math.sqrt(-Math.log(u)) * 0.95;
      const spd = baseSpeed * Math.min(2.3, Math.max(0.32, speedFactor));
      molecules.push({
        x: 34 + Math.random() * (480 - 68),
        y: 34 + Math.random() * (270 - 68),
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        r: kind === 'A' ? 11.5 : 10,
        kind,
        prodTimer: 0,
        flash: 0
      });
    }
  }

  function initBubbles() {
    bubbles = [];
    for (let i = 0; i < 18; i++) {
      bubbles.push({
        x: (Math.random() - 0.5) * 90,
        y: Math.random() * 68,
        r: 2 + Math.random() * 3.5,
        speed: 0.4 + Math.random() * 0.9
      });
    }
  }

  function initEpDots() {
    epDots = [];
    for (let i = 0; i < 9; i++) {
      epDots.push({
        phase: Math.random(),
        energyRatio: 0.3 + Math.random() * 1.1,
        speed: 0.28 + Math.random() * 0.25
      });
    }
  }

  function rescaleMoleculeSpeeds(oldT, newT) {
    const ratio = Math.sqrt(newT / oldT);
    for (const m of molecules) {
      m.vx *= ratio;
      m.vy *= ratio;
    }
  }

  function formatSci(val) {
    if (val >= 0.01 && val < 1000) return val.toFixed(2);
    const exp = Math.floor(Math.log10(Math.max(val, 1e-30)));
    const mant = val / Math.pow(10, exp);
    return `${mant.toFixed(2)}×10<sup>${exp}</sup>`;
  }

  function formatPct(frac) {
    const pct = frac * 100;
    if (pct >= 0.01) return pct.toFixed(3) + '%';
    const exp = Math.floor(Math.log10(Math.max(frac, 1e-30)));
    const mant = frac / Math.pow(10, exp);
    return `${mant.toFixed(1)}×10<sup>${exp}</sup>`;
  }

  function updateReadouts() {
    const ea = effectiveEaKJ();
    const k = calcK(state.tempK, ea);
    const kBase = calcK(298, state.baseEaKJ); // Relative to 298 K uncatalysed
    const rel = k / kBase;
    const frac = calcFraction(state.tempK, ea);
    const tempC = state.tempK - CHEM_CONST.KELVIN_OFFSET;

    const tDisp = document.getElementById('explore-temp-display');
    const eDisp = document.getElementById('explore-ea-display');
    if (tDisp) tDisp.textContent = `${state.tempK} K (${tempC} °C)`;
    if (eDisp) {
      eDisp.textContent = state.catalyst
        ? `${ea} kJ mol⁻¹ (↓20)`
        : `${ea} kJ mol⁻¹`;
    }

    const eqK = document.getElementById('eq-val-k');
    const eqA = document.getElementById('eq-val-a');
    const eqExp = document.getElementById('eq-val-exp');
    if (eqK) eqK.innerHTML = `k = ${formatSci(k)}`;
    if (eqA) eqA.innerHTML = `4.5×10<sup>9</sup>`;
    if (eqExp) eqExp.innerHTML = `${formatPct(frac)}`;

    const mk = document.getElementById('macro-k-val');
    const mr = document.getElementById('macro-rel-val');
    const mf = document.getElementById('macro-frac-val');
    if (mk) mk.innerHTML = formatSci(k);
    if (mr) mr.textContent = rel >= 100 ? `${rel.toFixed(0)}×` : `${rel.toFixed(1)}×`;
    if (mf) mf.innerHTML = formatPct(frac);

    // Check quest 1 (k >= 3x faster than 298 K)
    if (rel >= 3 && !state.quests.q1) {
      completeQuest('q1');
    }

    drawMB();
    drawEP();
  }

  function completeQuest(key) {
    if (state.quests[key]) return;
    state.quests[key] = true;
    App.addStar(1);
    App.playTone('success');
    App.showToast(App.t('toastMission'), 'good');
    renderQuests();
    App.updateStageDots();
  }

  function renderQuests() {
    ['q1', 'q2', 'q3'].forEach((k, idx) => {
      const el = document.getElementById(`quest-${idx + 1}`);
      if (!el) return;
      const done = state.quests[k];
      el.classList.toggle('done', done);
      const chk = el.querySelector('.quest-check');
      if (chk) chk.textContent = done ? '⭐' : '○';
    });
  }

  function drawMacro(dt) {
    const ctx = macroCtx;
    const W = 420, H = 270;
    ctx.clearRect(0, 0, W, H);

    // Cozy warm wall background
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#FFF8EE');
    bgGrad.addColorStop(0.75, '#FCEBD5');
    bgGrad.addColorStop(1, '#EED3B3');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle tabletop line
    ctx.fillStyle = '#DFC09E';
    ctx.fillRect(0, 212, W, 58);
    ctx.fillStyle = '#C9A47D';
    ctx.fillRect(0, 212, W, 3);

    const ea = effectiveEaKJ();
    const kRel = calcK(state.tempK, ea) / calcK(298, 55);
    const tNorm = (state.tempK - 273) / 100; // 0..1

    // Hotplate body
    const plateX = 128, plateY = 196, plateW = 164, plateH = 26;
    ctx.fillStyle = '#594235';
    roundRect(ctx, plateX, plateY, plateW, plateH, 8);
    ctx.fill();

    // Hotplate top heating glow
    const glowGrad = ctx.createLinearGradient(plateX, plateY - 8, plateX, plateY + 4);
    const rCol = Math.round(110 + tNorm * 145);
    const gCol = Math.round(165 - tNorm * 70);
    const bCol = Math.round(190 - tNorm * 140);
    glowGrad.addColorStop(0, `rgba(${rCol},${gCol},${bCol},0)`);
    glowGrad.addColorStop(1, `rgba(${rCol},${gCol},${bCol},0.85)`);
    ctx.fillStyle = glowGrad;
    ctx.fillRect(plateX + 12, plateY - 12, plateW - 24, 15);

    ctx.fillStyle = `rgb(${rCol},${gCol},${bCol})`;
    roundRect(ctx, plateX + 16, plateY + 4, plateW - 32, 6, 3);
    ctx.fill();

    // Hotplate digital readout
    ctx.fillStyle = '#3B291E';
    roundRect(ctx, plateX + 52, plateY + 12, 60, 12, 4);
    ctx.fill();
    ctx.fillStyle = '#FFD38A';
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${state.tempK} K`, plateX + 82, plateY + 21);

    // Conical Flask outline path helper
    function flaskPath() {
      ctx.beginPath();
      ctx.moveTo(188, 66);
      ctx.lineTo(188, 108);
      ctx.lineTo(140, 186);
      ctx.quadraticCurveTo(136, 196, 148, 196);
      ctx.lineTo(272, 196);
      ctx.quadraticCurveTo(284, 196, 280, 186);
      ctx.lineTo(232, 108);
      ctx.lineTo(232, 66);
      ctx.closePath();
    }

    // Clip liquid inside flask
    ctx.save();
    flaskPath();
    ctx.clip();

    // Liquid color transitions with batch progress (or subtle pulse if idle)
    const prog = state.batchRunning ? state.batchProgress : (0.15 + Math.min(0.65, tNorm * 0.5));
    const liqR = Math.round(240 - prog * 145);
    const liqG = Math.round(166 + prog * 28);
    const liqB = Math.round(78 + prog * 95);
    const liqTop = 128;

    const liqGrad = ctx.createLinearGradient(0, liqTop, 0, 198);
    liqGrad.addColorStop(0, `rgba(${liqR}, ${liqG}, ${liqB}, 0.85)`);
    liqGrad.addColorStop(1, `rgba(${Math.max(20, liqR - 25)}, ${Math.max(40, liqG - 22)}, ${Math.max(30, liqB - 10)}, 0.96)`);
    ctx.fillStyle = liqGrad;
    ctx.fillRect(128, liqTop, 168, 72);

    // Subtle meniscus highlight
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.ellipse(210, liqTop, 56, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rising bubbles scaled by reaction rate kRel
    const bubbleSpeedMult = Math.min(4.5, 0.35 + Math.pow(kRel, 0.42) * 0.7);
    const activeBubbles = Math.min(bubbles.length, Math.max(3, Math.round(4 + kRel * 2.2)));
    for (let i = 0; i < activeBubbles; i++) {
      const b = bubbles[i];
      b.y -= b.speed * bubbleSpeedMult * 48 * dt;
      if (b.y < 0) {
        b.y = 64;
        b.x = (Math.random() - 0.5) * 108;
      }
      ctx.beginPath();
      ctx.arc(210 + b.x, liqTop + 4 + b.y, b.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.66)';
      ctx.fill();
    }

    // Batch progress ring inside liquid? Draw subtle horizontal sparkle band if catalyst ON
    if (state.catalyst) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.lineWidth = 2;
      for (let s = 0; s < 3; s++) {
        const sx = 176 + s * 34;
        const sy = 166 + Math.sin(performance.now() * 0.006 + s * 2) * 8;
        ctx.beginPath();
        ctx.moveTo(sx - 5, sy); ctx.lineTo(sx + 5, sy);
        ctx.moveTo(sx, sy - 5); ctx.lineTo(sx, sy + 5);
        ctx.stroke();
      }
    }

    ctx.restore();

    // Flask glass outline + rim
    flaskPath();
    ctx.strokeStyle = 'rgba(110, 82, 58, 0.55)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Glass rim highlight
    ctx.beginPath();
    ctx.moveTo(182, 66);
    ctx.lineTo(238, 66);
    ctx.strokeStyle = 'rgba(110, 82, 58, 0.7)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Glossy left reflection
    ctx.beginPath();
    ctx.moveTo(194, 114);
    ctx.lineTo(156, 178);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 5;
    ctx.stroke();

    // Rising gentle steam wisps above flask when warm
    if (tNorm > 0.28) {
      const now = performance.now() * 0.002;
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.25 + tNorm * 0.45})`;
      ctx.lineWidth = 2.5;
      for (let w = 0; w < 3; w++) {
        const wx = 198 + w * 12;
        const off = ((now + w * 1.1) % 2.4) * 14;
        ctx.beginPath();
        ctx.moveTo(wx, 56 - off);
        ctx.quadraticCurveTo(wx + Math.sin(now + w) * 6, 44 - off, wx, 32 - off);
        ctx.stroke();
      }
    }

    // Subtle enthalpy pill badge at top-left of macro canvas
    const isEndo = state.rxnType === 'endo' || state.rxnType === 'endo_multi';
    const isMulti = state.rxnType === 'exo_multi' || state.rxnType === 'endo_multi';
    const badgeKey = isEndo
      ? (isMulti ? 'macroEndoMultiBadge' : 'macroEndoBadge')
      : (isMulti ? 'macroExoMultiBadge' : 'macroExoBadge');
    ctx.fillStyle = isEndo ? 'rgba(232, 246, 252, 0.94)' : 'rgba(255, 240, 232, 0.94)';
    roundRect(ctx, 14, 14, isMulti ? 114 : 96, 22, 11);
    ctx.fill();
    ctx.strokeStyle = isEndo ? 'rgba(43, 109, 145, 0.45)' : 'rgba(201, 86, 50, 0.42)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = isEndo ? '#235873' : '#A84222';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(App.t(badgeKey), isMulti ? 71 : 62, 28.5);

    // Side Thermometer
    const thX = 64, thY = 48, thH = 136;
    ctx.fillStyle = '#FFFDF9';
    ctx.strokeStyle = '#9C7C62';
    ctx.lineWidth = 2.5;
    roundRect(ctx, thX - 9, thY, 18, thH, 9);
    ctx.fill();
    ctx.stroke();

    const bulbY = thY + thH + 4;
    ctx.beginPath();
    ctx.arc(thX, bulbY, 15, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFDF9';
    ctx.fill();
    ctx.stroke();

    const mercH = 18 + tNorm * (thH - 30);
    ctx.fillStyle = '#E05B45';
    roundRect(ctx, thX - 4.5, thY + thH - mercH + 2, 9, mercH + 4, 4.5);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(thX, bulbY, 10.5, 0, Math.PI * 2);
    ctx.fill();

    // Thermometer ticks
    ctx.fillStyle = '#6C5343';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('100°C', thX - 15, thY + 14);
    ctx.fillText('50°C', thX - 15, thY + thH * 0.52);
    ctx.fillText('0°C', thX - 15, thY + thH - 8);

    // Mini Speedometer Gauge on the right
    const gX = 348, gY = 126, gR = 46;
    ctx.beginPath();
    ctx.arc(gX, gY, gR, Math.PI * 0.85, Math.PI * 2.15);
    ctx.strokeStyle = '#E9D9C4';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Active gauge arc based on log of relative rate
    const gaugeFrac = Math.min(1, Math.max(0.05, (Math.log10(Math.max(0.05, kRel)) + 1.3) / 3.4));
    const endAng = Math.PI * 0.85 + gaugeFrac * (Math.PI * 1.3);
    const arcGrad = ctx.createLinearGradient(gX - gR, gY, gX + gR, gY);
    arcGrad.addColorStop(0, '#5FA896');
    arcGrad.addColorStop(0.55, '#F0A439');
    arcGrad.addColorStop(1, '#D95D41');
    ctx.beginPath();
    ctx.arc(gX, gY, gR, Math.PI * 0.85, endAng);
    ctx.strokeStyle = arcGrad;
    ctx.lineWidth = 10;
    ctx.stroke();

    // Needle
    ctx.save();
    ctx.translate(gX, gY);
    ctx.rotate(endAng);
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.lineTo(gR - 12, 0);
    ctx.strokeStyle = '#3B291E';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(gX, gY, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#3B291E';
    ctx.fill();

    ctx.fillStyle = '#6C5343';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(App.t('macroGaugeLabel'), gX, gY + 26);

    // Batch progress bar if running
    if (state.batchRunning || state.batchDoneSec != null) {
      const doneLabel = state.batchDoneSec != null
        ? `${App.t('batchDone')} ${state.batchDoneSec.toFixed(1)} ${App.t('secUnitShort')}`
        : '';
      ctx.fillStyle = 'rgba(255,253,249,0.92)';
      roundRect(ctx, 134, 18, 152, 26, 13);
      ctx.fill();
      ctx.strokeStyle = 'rgba(61,135,112,0.45)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#DDF3EA';
      roundRect(ctx, 138, 22, 144, 18, 9);
      ctx.fill();
      ctx.fillStyle = '#3D8770';
      roundRect(ctx, 138, 22, Math.max(10, 144 * state.batchProgress), 18, 9);
      ctx.fill();

      ctx.fillStyle = '#2B2118';
      ctx.font = 'bold 10.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        state.batchRunning
          ? `${Math.round(state.batchProgress * 100)}%`
          : doneLabel,
        210, 35
      );
    }
  }

  function stepMicro(dt) {
    const W = 480, H = 270;
    const ea = effectiveEaKJ();
    // Threshold kinetic energy in visual units (calibrated to show realistic contrast!)
    const baseKE = 0.5 * Math.pow(speedScaleForTemp(298), 2);
    // Higher Ea => higher visual threshold; tuned so 298K Ea=55 gives ~10% effective,
    // 340K or catalyst ON gives noticeably higher success rate!
    const keThreshold = baseKE * (ea / 33) * (ea / 33);

    // Move & wall bounce
    for (const m of molecules) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.x < m.r + 6) { m.x = m.r + 6; m.vx = Math.abs(m.vx); }
      if (m.x > W - m.r - 6) { m.x = W - m.r - 6; m.vx = -Math.abs(m.vx); }
      if (m.y < m.r + 6) { m.y = m.r + 6; m.vy = Math.abs(m.vy); }
      if (m.y > H - m.r - 6) { m.y = H - m.r - 6; m.vy = -Math.abs(m.vy); }
      if (m.prodTimer > 0) m.prodTimer = Math.max(0, m.prodTimer - dt);
      if (m.flash > 0) m.flash = Math.max(0, m.flash - dt * 2.5);
    }

    // Collisions
    for (let i = 0; i < molecules.length; i++) {
      for (let j = i + 1; j < molecules.length; j++) {
        const a = molecules[i];
        const b = molecules[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minDist = a.r + b.r;
        if (dist < minDist && dist > 0.001) {
          const nx = dx / dist;
          const ny = dy / dist;
          // Separate overlap
          const overlap = (minDist - dist) * 0.52;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;

          // Relative velocity along normal
          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const velAlongNormal = rvx * nx + rvy * ny;
          if (velAlongNormal > 0) continue;

          // Elastic swap
          a.vx += velAlongNormal * nx;
          a.vy += velAlongNormal * ny;
          b.vx -= velAlongNormal * nx;
          b.vy -= velAlongNormal * ny;

          // Only score A-B collisions
          if (a.kind !== b.kind && a.prodTimer <= 0 && b.prodTimer <= 0) {
            const relSpeedSq = rvx * rvx + rvy * rvy;
            const collisionKE = 0.25 * relSpeedSq;
            const cx = (a.x + b.x) * 0.5;
            const cy = (a.y + b.y) * 0.5;

            if (collisionKE >= keThreshold) {
              if (Math.random() < state.stericP) {
                // EFFECTIVE COLLISION!
                state.counts.eff++;
                a.prodTimer = 0.85;
                b.prodTimer = 0.85;
                sparks.push({ x: cx, y: cy, r: 6, life: 1, type: 'eff' });
              } else {
                // Enough energy, wrong angle
                state.counts.angle++;
                a.flash = 0.8;
                b.flash = 0.8;
                sparks.push({ x: cx, y: cy, r: 5, life: 0.75, type: 'ang' });
              }
            } else {
              state.counts.low++;
              sparks.push({ x: cx, y: cy, r: 4, life: 0.5, type: 'low' });
            }
            updateCollisionCounters();
          }
        }
      }
    }

    // Sparks fade
    for (let i = sparks.length - 1; i >= 0; i--) {
      sparks[i].life -= dt * 2.1;
      sparks[i].r += dt * 36;
      if (sparks[i].life <= 0) sparks.splice(i, 1);
    }

    // Draw chamber
    const ctx = microCtx;
    ctx.clearRect(0, 0, W, H);
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.45, 20, W * 0.5, H * 0.5, W * 0.65);
    bg.addColorStop(0, '#FFFDF7');
    bg.addColorStop(1, '#F5E8D5');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle hex/grid pattern
    ctx.strokeStyle = 'rgba(145, 98, 58, 0.055)';
    ctx.lineWidth = 1;
    for (let x = 40; x < W; x += 40) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 40; y < H; y += 40) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    // Draw sparks
    for (const s of sparks) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, s.life);
      if (s.type === 'eff') {
        // Golden starburst!
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.strokeStyle = '#F09A24';
        ctx.lineWidth = 3.5;
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 214, 102, 0.45)';
        ctx.fill();
      } else if (s.type === 'ang') {
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.strokeStyle = '#5B8BB0';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(150, 128, 110, 0.5)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.restore();
    }

    // Draw molecules
    for (const m of molecules) {
      ctx.save();
      const speed = Math.hypot(m.vx, m.vy);
      // Motion trail for fast energetic molecules
      if (speed > 135) {
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(m.x - m.vx * 0.06, m.y - m.vy * 0.06);
        ctx.strokeStyle = m.kind === 'A' ? 'rgba(217,101,67,0.28)' : 'rgba(61,135,112,0.28)';
        ctx.lineWidth = m.r * 0.85;
        ctx.lineCap = 'round';
        ctx.stroke();
      }

      // Main sphere
      let baseCol = m.kind === 'A' ? '#DC6845' : '#3E8F77';
      let lightCol = m.kind === 'A' ? '#FFAE90' : '#8CE0C4';
      if (m.prodTimer > 0) {
        baseCol = '#E89B22';
        lightCol = '#FFE39C';
      }

      const grad = ctx.createRadialGradient(m.x - m.r * 0.35, m.y - m.r * 0.35, 1.5, m.x, m.y, m.r);
      grad.addColorStop(0, lightCol);
      grad.addColorStop(1, baseCol);
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      // Energetic halo if faster than threshold
      if (0.5 * speed * speed >= keThreshold * 1.1) {
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
    }

    // Legend inside corner
    ctx.fillStyle = 'rgba(255, 253, 249, 0.85)';
    roundRect(ctx, 10, 10, 146, 24, 12);
    ctx.fill();
    ctx.fillStyle = '#DC6845';
    ctx.beginPath(); ctx.arc(24, 22, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3B291E';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('A', 34, 25.5);

    ctx.fillStyle = '#3E8F77';
    ctx.beginPath(); ctx.arc(58, 22, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3B291E';
    ctx.fillText('B', 68, 25.5);

    ctx.fillStyle = '#E89B22';
    ctx.beginPath(); ctx.arc(92, 22, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3B291E';
    ctx.fillText(App.t('microProductLabel'), 102, 25.5);
  }

  function updateCollisionCounters() {
    const e = document.getElementById('count-effective');
    const l = document.getElementById('count-low');
    const a = document.getElementById('count-angle');
    if (e) e.textContent = state.counts.eff;
    if (l) l.textContent = state.counts.low;
    if (a) a.textContent = state.counts.angle;
  }

  function drawMB() {
    if (!mbCtx) return;
    const ctx = mbCtx;
    const W = 460, H = 220;
    const padL = 42, padR = 18, padT = 22, padB = 34;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    ctx.clearRect(0, 0, W, H);

    // Warm paper fill
    ctx.fillStyle = '#FFFBF4';
    ctx.fillRect(0, 0, W, H);

    // Axes
    ctx.strokeStyle = '#9C8068';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL, H - padB);
    ctx.lineTo(W - padR, H - padB);
    ctx.stroke();

    // Maxwell-Boltzmann shape (illustrative E in arbitrary kJ/mol scaled cleanly!)
    const maxE = 110; // kJ/mol visual axis
    const T = state.tempK;
    const ea = effectiveEaKJ();
    const baseEa = state.baseEaKJ;

    function mbDist(E, temp) {
      // Visual scaling of RT so peak shifts clearly across 273–373 K
      const kT = 13.5 * (temp / 298);
      return (E / (kT * kT)) * Math.exp(-E / kT);
    }

    // Normalize against peak at 273 K so curves visibly flatten & shift right
    const peakRef = mbDist(13.5 * (273 / 298), 273) * 1.12;

    const toX = E => padL + (E / maxE) * plotW;
    const toY = val => H - padB - Math.min(1, val / peakRef) * (plotH - 6);

    // Shaded area E >= Ea (effective molecules!)
    ctx.beginPath();
    let started = false;
    for (let E = ea; E <= maxE; E += 1) {
      const x = toX(E);
      const y = toY(mbDist(E, T));
      if (!started) { ctx.moveTo(x, H - padB); ctx.lineTo(x, y); started = true; }
      else ctx.lineTo(x, y);
    }
    ctx.lineTo(toX(maxE), H - padB);
    ctx.closePath();
    const shadeGrad = ctx.createLinearGradient(toX(ea), padT, toX(maxE), H - padB);
    shadeGrad.addColorStop(0, 'rgba(61, 135, 112, 0.58)');
    shadeGrad.addColorStop(1, 'rgba(229, 140, 36, 0.35)');
    ctx.fillStyle = shadeGrad;
    ctx.fill();

    // Ghost reference curve at 298 K (if T != 298)
    if (Math.abs(T - 298) > 3) {
      ctx.beginPath();
      for (let E = 0; E <= maxE; E += 1.5) {
        const x = toX(E), y = toY(mbDist(E, 298));
        if (E === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(140, 115, 95, 0.36)';
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Active curve
    ctx.beginPath();
    for (let E = 0; E <= maxE; E += 1) {
      const x = toX(E), y = toY(mbDist(E, T));
      if (E === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = T > 330 ? '#D96543' : (T < 290 ? '#4B89A6' : '#E58C24');
    ctx.lineWidth = 3;
    ctx.stroke();

    // Ghost original Ea line if catalyst ON
    if (state.catalyst) {
      ctx.strokeStyle = 'rgba(180, 90, 60, 0.45)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(toX(baseEa), padT);
      ctx.lineTo(toX(baseEa), H - padB);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(160, 75, 48, 0.72)';
      ctx.font = 'bold 9.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Eₐ', toX(baseEa), padT + 10);
    }

    // Active Ea threshold vertical line
    const eaX = toX(ea);
    ctx.strokeStyle = '#2B6956';
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(eaX, padT + 2);
    ctx.lineTo(eaX, H - padB);
    ctx.stroke();
    ctx.setLineDash([]);

    // Ea badge
    ctx.fillStyle = '#2B6956';
    roundRect(ctx, eaX - 24, padT - 4, 48, 17, 8);
    ctx.fill();
    ctx.fillStyle = '#FFF';
    ctx.font = 'bold 9.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(state.catalyst ? App.t('mbEaCatLabel') : `Eₐ ${ea}`, eaX, padT + 8);

    // Axis labels
    ctx.fillStyle = '#6C5343';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(App.t('mbAxisX'), padL + plotW / 2, H - 10);

    ctx.save();
    ctx.translate(15, padT + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(App.t('mbAxisY'), 0, 0);
    ctx.restore();

    // T label pill
    ctx.fillStyle = '#FFF2DD';
    roundRect(ctx, padL + 8, padT + 2, 54, 18, 9);
    ctx.fill();
    ctx.fillStyle = '#964F00';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${T} K`, padL + 35, padT + 14);
  }

  function drawEP() {
    if (!epCtx) return;
    const ctx = epCtx;
    const W = 460, H = 220;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#FFFBF4';
    ctx.fillRect(0, 0, W, H);

    const padL = 38, padB = 30, padR = 20, padT = 20;
    const isEndo = state.rxnType === 'endo' || state.rxnType === 'endo_multi';
    const isMulti = state.rxnType === 'exo_multi' || state.rxnType === 'endo_multi';

    // Axes
    ctx.strokeStyle = '#9C8068';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL, H - padB);
    ctx.lineTo(W - padR, H - padB);
    ctx.stroke();

    const uncColor = isEndo ? '#3B7EA1' : '#D96543';
    const uncGhost = isEndo ? 'rgba(59,126,161,0.34)' : 'rgba(180,95,65,0.36)';
    const eaColor = state.catalyst ? '#2B6956' : (isEndo ? '#256485' : '#A84222');
    const dhColor = isEndo ? '#2B6D91' : '#C95632';

    // Badge inside plot top-left
    const badgeText = isMulti
      ? (isEndo ? App.t('endoMultiLabel') : App.t('exoMultiLabel'))
      : (isEndo ? App.t('endoLabel') : App.t('exoLabel'));
    ctx.font = 'bold 9.5px sans-serif';
    const badgeW = Math.max(108, ctx.measureText(badgeText).width + 18);

    if (!isMulti) {
      // ========== SINGLE-STEP (Exo or Endo) ==========
      const yReact = isEndo ? 160 : 126;
      const yProd = isEndo ? 120 : 162;

      const rawBaseH = 30 + ((state.baseEaKJ - 30) / 65) * 78;
      const rawCatH = 30 + ((effectiveEaKJ() - 30) / 65) * 78;
      const minPeakAboveProd = 20;
      const minHForEndo = isEndo ? (yReact - yProd + minPeakAboveProd) : 26;
      const baseEaH = Math.min(yReact - padT - 10, Math.max(minHForEndo + (state.catalyst ? 16 : 0), rawBaseH));
      const catEaH = state.catalyst
        ? Math.min(baseEaH - 12, Math.max(minHForEndo, rawCatH))
        : baseEaH;

      function drawSingle(peakH, stroke, dashed = false) {
        const peakY = yReact - peakH;
        ctx.beginPath();
        ctx.moveTo(padL + 10, yReact);
        ctx.lineTo(105, yReact);
        ctx.bezierCurveTo(155, yReact, 175, peakY, 224, peakY);
        ctx.bezierCurveTo(274, peakY, 294, yProd, 344, yProd);
        ctx.lineTo(W - padR - 8, yProd);
        ctx.strokeStyle = stroke;
        ctx.lineWidth = dashed ? 2.4 : 3.4;
        ctx.setLineDash(dashed ? [7, 5] : []);
        ctx.stroke();
        ctx.setLineDash([]);
        return peakY;
      }

      const uncPeakY = drawSingle(baseEaH, state.catalyst ? uncGhost : uncColor, state.catalyst);
      const activePeakY = state.catalyst ? drawSingle(catEaH, '#2F8A7E', false) : uncPeakY;

      // Reactant dashed ref
      ctx.strokeStyle = 'rgba(120, 95, 75, 0.32)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(105, yReact); ctx.lineTo(395, yReact); ctx.stroke();
      ctx.setLineDash([]);

      // Forward Ea arrow
      const arrowX = 216;
      ctx.strokeStyle = eaColor;
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(arrowX, yReact); ctx.lineTo(arrowX, activePeakY + 4); ctx.stroke();
      ctx.fillStyle = eaColor;
      ctx.beginPath();
      ctx.moveTo(arrowX, activePeakY + 1);
      ctx.lineTo(arrowX - 5, activePeakY + 10);
      ctx.lineTo(arrowX + 5, activePeakY + 10);
      ctx.closePath(); ctx.fill();

      ctx.fillStyle = eaColor;
      ctx.font = 'bold 10.5px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`Eₐ=${effectiveEaKJ()}`, arrowX - 7, (yReact + activePeakY) / 2 + 4);

      // Reverse Ea subtle arrow
      const revX = 236;
      ctx.strokeStyle = 'rgba(110, 90, 72, 0.48)';
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(revX, yProd); ctx.lineTo(revX, activePeakY + 4); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#7A6352';
      ctx.font = 'bold 9.5px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(App.t('epEaRev'), revX + 5, (yProd + activePeakY) / 2 + 3);

      // ΔH arrow
      drawDeltaHArrow(ctx, 368, yReact, yProd, isEndo, dhColor);

      // Animated particles
      const tFactor = state.tempK / 298;
      for (const d of epDots) {
        const canCross = (d.energyRatio * tFactor * (55 / effectiveEaKJ())) > 1.0;
        const u = d.phase;
        let px, py;
        if (canCross) {
          px = 68 + u * 338;
          if (px < 105) py = yReact;
          else if (px < 344) {
            const s = (px - 105) / 239;
            const bell = Math.sin(s * Math.PI);
            py = yReact * (1 - s) + yProd * s - bell * (Math.min(yReact, yProd) - activePeakY + 12) * 1.02;
          } else py = yProd;
          ctx.fillStyle = '#3D8770';
        } else {
          const bounce = Math.sin(u * Math.PI);
          px = 68 + bounce * 98;
          const s = Math.max(0, (px - 105) / 239);
          py = yReact - Math.sin(s * Math.PI) * (yReact - activePeakY) * 0.65;
          ctx.fillStyle = isEndo ? '#5B8BB0' : '#C97B55';
        }
        ctx.beginPath(); ctx.arc(px, py - 5, 4.3, 0, Math.PI * 2); ctx.fill();
      }

      ctx.fillStyle = '#6C5343';
      ctx.font = 'bold 10.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(App.t('epReactants'), 76, yReact + 16);
      ctx.fillText(App.t('epProducts'), 394, isEndo ? yProd - 10 : yProd + 16);
      ctx.fillText(App.t('epTS'), 224, Math.max(14, uncPeakY - 7));
    } else {
      // ========== MULTI-STEP (2-step Exo or Endo) ==========
      // Exo multi: Step 1 is RDS (TS₁ highest). Endo multi: Step 2 is RDS (TS₂ highest).
      const yReact = isEndo ? 166 : 134;
      const yProd = isEndo ? 132 : 168;
      const yInt = isEndo ? 124 : 118;

      const minRdsY = 48;
      const maxRdsY = isEndo ? 82 : 78;
      const eaNorm = Math.min(1, Math.max(0, (effectiveEaKJ() - 20) / 70));
      const baseNorm = Math.min(1, Math.max(0, (state.baseEaKJ - 20) / 70));

      const uncRdsY = maxRdsY - baseNorm * (maxRdsY - minRdsY);
      const actRdsY = state.catalyst
        ? Math.min(yInt - 34, uncRdsY + 18 + (baseNorm - eaNorm) * 14)
        : uncRdsY;

      const uncTS1 = isEndo ? uncRdsY + 24 : uncRdsY;
      const uncTS2 = isEndo ? uncRdsY : uncRdsY + 24;
      const actTS1 = isEndo ? Math.min(yInt - 16, actRdsY + 20) : actRdsY;
      const actTS2 = isEndo ? actRdsY : Math.min(yInt - 16, actRdsY + 20);

      // Build smooth multi-step path via cubic Beziers
      function drawMulti(p1y, p2y, stroke, dashed = false) {
        ctx.beginPath();
        ctx.moveTo(padL + 8, yReact);
        ctx.lineTo(94, yReact);
        // Reactants -> TS₁
        ctx.bezierCurveTo(122, yReact, 134, p1y, 162, p1y);
        // TS₁ -> Intermediate
        ctx.bezierCurveTo(188, p1y, 198, yInt, 224, yInt);
        // Intermediate -> TS₂
        ctx.bezierCurveTo(250, yInt, 260, p2y, 286, p2y);
        // TS₂ -> Products
        ctx.bezierCurveTo(314, p2y, 326, yProd, 352, yProd);
        ctx.lineTo(W - padR - 8, yProd);
        ctx.strokeStyle = stroke;
        ctx.lineWidth = dashed ? 2.3 : 3.3;
        ctx.setLineDash(dashed ? [6, 5] : []);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      if (state.catalyst) drawMulti(uncTS1, uncTS2, uncGhost, true);
      drawMulti(actTS1, actTS2, state.catalyst ? '#2F8A7E' : uncColor, false);

      // Reactant dashed reference line across full width
      ctx.strokeStyle = 'rgba(120, 95, 75, 0.34)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(94, yReact); ctx.lineTo(400, yReact); ctx.stroke();
      ctx.setLineDash([]);

      // Overall Ea(RDS) arrow from Reactants level up to highest peak!
      const rdsX = isEndo ? 286 : 162;
      const rdsPeakY = isEndo ? actTS2 : actTS1;
      const arrowX = isEndo ? 276 : 154;

      ctx.strokeStyle = eaColor;
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(arrowX, yReact); ctx.lineTo(arrowX, rdsPeakY + 4); ctx.stroke();
      ctx.fillStyle = eaColor;
      ctx.beginPath();
      ctx.moveTo(arrowX, rdsPeakY + 1);
      ctx.lineTo(arrowX - 5, rdsPeakY + 10);
      ctx.lineTo(arrowX + 5, rdsPeakY + 10);
      ctx.closePath(); ctx.fill();

      ctx.fillStyle = eaColor;
      ctx.font = 'bold 9.5px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(App.t('epEaOverall'), arrowX - 5, (yReact + rdsPeakY) / 2 - 2);
      ctx.fillText(`=${effectiveEaKJ()}`, arrowX - 5, (yReact + rdsPeakY) / 2 + 9);

      // Highlight dot on Intermediate valley
      ctx.beginPath(); ctx.arc(224, yInt, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFDF9'; ctx.fill();
      ctx.strokeStyle = '#7A5E4B'; ctx.lineWidth = 2; ctx.stroke();

      // Highlight RDS peak star dot
      ctx.beginPath(); ctx.arc(rdsX, rdsPeakY, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = eaColor; ctx.fill();

      // ΔH arrow at right
      drawDeltaHArrow(ctx, 378, yReact, yProd, isEndo, dhColor);

      // Sample points along active cubic multi-step curve for smooth particles!
      function evalCubic(p0, p1, p2, p3, t) {
        const m = 1 - t;
        return m * m * m * p0 + 3 * m * m * t * p1 + 3 * m * t * t * p2 + t * t * t * p3;
      }
      function sampleMulti(u) {
        if (u < 0.12) return { x: 52 + (u / 0.12) * 42, y: yReact };
        if (u < 0.32) {
          const t = (u - 0.12) / 0.20;
          return { x: evalCubic(94, 122, 134, 162, t), y: evalCubic(yReact, yReact, actTS1, actTS1, t) };
        }
        if (u < 0.50) {
          const t = (u - 0.32) / 0.18;
          return { x: evalCubic(162, 188, 198, 224, t), y: evalCubic(actTS1, actTS1, yInt, yInt, t) };
        }
        if (u < 0.68) {
          const t = (u - 0.50) / 0.18;
          return { x: evalCubic(224, 250, 260, 286, t), y: evalCubic(yInt, yInt, actTS2, actTS2, t) };
        }
        if (u < 0.88) {
          const t = (u - 0.68) / 0.20;
          return { x: evalCubic(286, 314, 326, 352, t), y: evalCubic(actTS2, actTS2, yProd, yProd, t) };
        }
        return { x: 352 + ((u - 0.88) / 0.12) * 66, y: yProd };
      }

      const tFactor = state.tempK / 298;
      const rdsBounceU = isEndo ? 0.62 : 0.26; // bounce before the RDS peak!
      for (const d of epDots) {
        const canCross = (d.energyRatio * tFactor * (55 / effectiveEaKJ())) > 1.0;
        const u = canCross ? d.phase : Math.sin(d.phase * Math.PI) * rdsBounceU;
        const pt = sampleMulti(u);
        ctx.fillStyle = canCross ? '#3D8770' : (isEndo ? '#5B8BB0' : '#C97B55');
        ctx.beginPath(); ctx.arc(pt.x, pt.y - 5, 4.1, 0, Math.PI * 2); ctx.fill();
      }

      // Clean non-overlapping labels
      ctx.fillStyle = '#6C5343';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(App.t('epReactants'), 72, yReact + 16);
      ctx.fillText(App.t('epProducts'), 398, isEndo ? yProd - 10 : yProd + 16);
      ctx.fillText(App.t('epIntermediate'), 224, yInt + 17);

      // Peak labels (RDS highlighted!)
      const topTS1 = Math.min(uncTS1, actTS1);
      const topTS2 = Math.min(uncTS2, actTS2);
      ctx.fillStyle = !isEndo ? eaColor : '#6C5343';
      ctx.font = !isEndo ? 'bold 10px sans-serif' : 'bold 9.5px sans-serif';
      ctx.fillText(!isEndo ? `${App.t('epTS1')} · ${App.t('epRDS')}` : App.t('epTS1'), 162, Math.max(15, topTS1 - 7));

      ctx.fillStyle = isEndo ? eaColor : '#6C5343';
      ctx.font = isEndo ? 'bold 10px sans-serif' : 'bold 9.5px sans-serif';
      ctx.fillText(isEndo ? `${App.t('epTS2')} · ${App.t('epRDS')}` : App.t('epTS2'), 286, Math.max(15, topTS2 - 7));
    }

    // Scenario badge pill (top-left)
    ctx.fillStyle = isEndo ? '#EAF6FC' : '#FFF1EB';
    roundRect(ctx, padL + 8, padT + 1, badgeW, 18, 9);
    ctx.fill();
    ctx.fillStyle = isEndo ? '#235873' : '#A84222';
    ctx.font = 'bold 9.2px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(badgeText, padL + 8 + badgeW / 2, padT + 13.5);
  }

  function drawDeltaHArrow(ctx, dhX, yReact, yProd, isEndo, dhColor) {
    ctx.strokeStyle = dhColor;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(dhX, yReact);
    ctx.lineTo(dhX, yProd + (isEndo ? 4 : -4));
    ctx.stroke();
    ctx.fillStyle = dhColor;
    ctx.beginPath();
    if (isEndo) {
      ctx.moveTo(dhX, yProd + 1);
      ctx.lineTo(dhX - 4.5, yProd + 9);
      ctx.lineTo(dhX + 4.5, yProd + 9);
    } else {
      ctx.moveTo(dhX, yProd - 1);
      ctx.lineTo(dhX - 4.5, yProd - 9);
      ctx.lineTo(dhX + 4.5, yProd - 9);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = dhColor;
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(isEndo ? 'ΔH > 0' : 'ΔH < 0', dhX + 6, (yReact + yProd) / 2 + 4);
  }

  function stepBatch(dt) {
    if (!state.batchRunning) return;
    state.batchElapsed += dt;
    state.batchProgress = Math.min(1, state.batchElapsed / state.batchTargetSec);
    if (state.batchProgress >= 1) {
      state.batchRunning = false;
      state.batchDoneSec = state.batchTargetSec;
      const doneText = `${App.t('batchDone')} ${state.batchTargetSec.toFixed(1)} ${App.t('secUnitShort')}`;
      const st = document.getElementById('batch-status');
      const bt = document.getElementById('batch-btn-text');
      if (st) st.textContent = doneText;
      if (bt) bt.textContent = App.t('batchTestBtn');
      App.playTone('ding');
      completeQuest('q3');
    }
  }

  function tick(now) {
    if (!lastFrame) lastFrame = now;
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;

    if (document.getElementById('stage-explore')?.classList.contains('active')) {
      stepBatch(dt);
      drawMacro(dt);
      stepMicro(dt);

      // Gently animate energy profile dots
      const tSpd = Math.sqrt(state.tempK / 298);
      for (const d of epDots) {
        d.phase += dt * d.speed * tSpd;
        if (d.phase > 1) d.phase -= 1;
      }
      drawEP();
    }

    rafId = requestAnimationFrame(tick);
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
    macroCanvas = document.getElementById('macro-canvas');
    microCanvas = document.getElementById('micro-canvas');
    mbCanvas = document.getElementById('mb-canvas');
    epCanvas = document.getElementById('ep-canvas');
    if (!macroCanvas || !microCanvas) return;

    macroCtx = macroCanvas.getContext('2d');
    microCtx = microCanvas.getContext('2d');
    mbCtx = mbCanvas.getContext('2d');
    epCtx = epCanvas.getContext('2d');

    initMolecules();
    initBubbles();
    initEpDots();

    // Temperature slider
    const tempSlider = document.getElementById('explore-temp');
    tempSlider.addEventListener('input', () => {
      const oldT = state.tempK;
      state.tempK = Number(tempSlider.value);
      rescaleMoleculeSpeeds(oldT, state.tempK);
      updateReadouts();
    });

    // Ea slider
    const eaSlider = document.getElementById('explore-ea');
    eaSlider.addEventListener('input', () => {
      state.baseEaKJ = Number(eaSlider.value);
      updateReadouts();
    });

    // Catalyst toggle
    const catBtn = document.getElementById('btn-catalyst');
    catBtn.addEventListener('click', () => {
      state.catalyst = !state.catalyst;
      catBtn.classList.toggle('active', state.catalyst);
      catBtn.setAttribute('aria-pressed', String(state.catalyst));
      document.getElementById('catalyst-text').textContent = state.catalyst
        ? App.t('catalystOn')
        : App.t('catalystOff');
      App.playTone(state.catalyst ? 'chime' : 'tap');
      App.showToast(state.catalyst ? App.t('toastCatalystOn') : App.t('toastCatalystOff'), state.catalyst ? 'good' : '');
      updateReadouts();
      if (state.catalyst) completeQuest('q2');
    });

    // Exothermic / Endothermic toggle
    document.querySelectorAll('[data-rxntype]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.rxnType = btn.dataset.rxntype;
        document.querySelectorAll('[data-rxntype]').forEach(b => b.classList.toggle('active', b === btn));
        updateEpNote();
        drawEP();
        App.playTone('tap');
      });
    });

    // Clear counters
    document.getElementById('btn-reset-counts').addEventListener('click', () => {
      state.counts = { eff: 0, low: 0, angle: 0 };
      updateCollisionCounters();
      App.playTone('tap');
    });

    // Tap inside microscopic chamber to energize nearby molecules!
    microCanvas.addEventListener('pointerdown', (e) => {
      const rect = microCanvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) * (480 / rect.width);
      const y = (e.clientY - rect.top) * (270 / rect.height);
      sparks.push({ x, y, r: 8, life: 1, type: 'eff' });
      for (const m of molecules) {
        const dx = m.x - x, dy = m.y - y;
        const d = Math.hypot(dx, dy);
        if (d < 120 && d > 1) {
          m.vx += (dx / d) * 68;
          m.vy += (dy / d) * 68;
          // Cap crazy runaway speeds
          const sp = Math.hypot(m.vx, m.vy);
          if (sp > 290) { m.vx = (m.vx / sp) * 290; m.vy = (m.vy / sp) * 290; }
        }
      }
      App.playTone('pop');
      completeQuest('q3');
    });

    // Time a fresh beaker button
    document.getElementById('btn-batch-test').addEventListener('click', () => {
      const ea = effectiveEaKJ();
      const k = calcK(state.tempK, ea);
      const kRef = calcK(298, 55);
      // Scaled enjoyable reaction duration (1.5s to 12s)
      const target = Math.min(12, Math.max(1.2, 6.0 * (kRef / k)));
      state.batchTargetSec = target;
      state.batchElapsed = 0;
      state.batchProgress = 0;
      state.batchRunning = true;
      state.batchDoneSec = null;
      document.getElementById('batch-btn-text').textContent = App.t('batchRunning');
      document.getElementById('batch-status').textContent = '';
      App.playTone('pour');
    });

    renderQuests();
    updateReadouts();
    if (!rafId) rafId = requestAnimationFrame(tick);
  }

  function updateEpNote() {
    const note = document.getElementById('ep-note-pill');
    if (!note) return;
    const isEndo = state.rxnType === 'endo' || state.rxnType === 'endo_multi';
    const noteMap = {
      exo: 'epNoteExo',
      endo: 'epNoteEndo',
      exo_multi: 'epNoteExoMulti',
      endo_multi: 'epNoteEndoMulti'
    };
    note.classList.toggle('endo', isEndo);
    note.textContent = App.t(noteMap[state.rxnType] || 'epNoteExo');
  }

  function refreshLanguage() {
    const catText = document.getElementById('catalyst-text');
    if (catText) catText.textContent = state.catalyst ? App.t('catalystOn') : App.t('catalystOff');
    const bt = document.getElementById('batch-btn-text');
    if (bt) bt.textContent = state.batchRunning ? App.t('batchRunning') : App.t('batchTestBtn');
    const st = document.getElementById('batch-status');
    if (st && state.batchDoneSec != null && !state.batchRunning) {
      st.textContent = `${App.t('batchDone')} ${state.batchDoneSec.toFixed(1)} ${App.t('secUnitShort')}`;
    }
    updateEpNote();
    updateReadouts();
  }

  function isAnyQuestDone() {
    return state.quests.q1 || state.quests.q2 || state.quests.q3;
  }

  function allQuestsDone() {
    return state.quests.q1 && state.quests.q2 && state.quests.q3;
  }

  return { init, refreshLanguage, updateReadouts, isAnyQuestDone, allQuestsDone };
})();
