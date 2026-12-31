# Arrhenius Lab (`阿列紐斯實驗室`)

An interactive, bilingual (**English / 繁體中文**), iPad-compatible chemistry game for exploring and calculating activation energy ($E_a$) using the **Arrhenius equation**:

$$k = A \, e^{-E_a / RT}$$

## What's Inside

1. **Explore (宏觀 × 微觀原理探索)**
   - Synchronized **Macroscopic Flask View** (hotplate glow, thermometer, bubbling, reaction-rate gauge, and fresh-beaker timer) and **Microscopic Collision Chamber** (2D physics molecules with Maxwell–Boltzmann speeds, orientation factor, golden effective-collision bursts, and tap-to-energize interactivity).
   - Live **Maxwell–Boltzmann Energy Distribution Curve** with shaded $E \ge E_a$ area and **Energy Profile Diagram** featuring an **Exothermic (`ΔH < 0`) / Endothermic (`ΔH > 0`)** toggle (showing `Eₐ`, `Eₐ(rev)`, `ΔH`, and the catalysed pathway).
   - **Catalyst Toggle** (`−20 kJ mol⁻¹`) + **3 Mini Discovery Quests** that award stars.

2. **Virtual Kinetics Lab (模擬實驗室)**
   - Three authentic school reactions:
     1. **Disappearing Cross** (`Na₂S₂O₃ + 2HCl → S(s)↓`, $E_a = 54.0\text{ kJ mol}^{-1}$)
     2. **O₂ Gas Syringe** (`2H₂O₂ → 2H₂O + O₂(g)` with `KI` catalyst, $E_a = 49.0\text{ kJ mol}^{-1}$)
     3. **Iodine Amber Fade** (`CH₃COCH₃ + I₂` with `H⁺` catalyst, $E_a = 80.0\text{ kJ mol}^{-1}$)
   - Features both **Manual Stop** (eyeball the cross/meniscus/color!) and **Auto-Sensor** timing modes, playback speeds (`1× / 4× / 8×`), natural experimental scatter, a live Lab Notebook with auto-calculated `1/T` and `ln(proxy k)`, and a **Quick-Fill 5 Runs** helper for quick classroom demos.

3. **Find Eₐ (計算活化能)**
   - **(i) Two-Point Method (`雙點法`)**: Pick 2 rows from your notebook, toggle between `ln` and `log₁₀`, enter intermediate and final answers with smart sign/unit hints, progressive hints, and worked solutions.
   - **(ii) Graphical Method (`圖解法`)**: Touch/Apple Pencil-friendly Arrhenius plot (`ln(proxy k)` vs `1/T × 10⁻³ K⁻¹`) with draggable **best-fit line handles**, live residual lines, adjustable **slope triangle**, optional regression line overlay (`R²`), and a **Method Showdown** bar chart comparing Two-Point vs Graphical vs Accepted $E_a$.
   - Includes a draggable **Mini Scientific Calculator** (`ln`, `log₁₀`, `1/x`, `R = 8.31`) so iPad users never need to switch apps.

4. **Mastery Report & Quiz (實驗報告與挑戰)**
   - Progress table with Gold/Silver/Bronze precision badges across all 3 reactions plus a 4-question bilingual concept quiz.

## How to Run
- **Direct open (desktop):** Double-click `index.html` in any browser — no build step or internet connection needed.
- **On iPad (same Wi-Fi):**
  ```bash
  cd /Users/wonghungkit/.gemini/antigravity/scratch/arrhenius-lab
  python3 -m http.server 8791
  ```
  Then open `http://<your-computer-ip>:8791` in Safari (tap **Share → Add to Home Screen** for a full-screen app experience).
