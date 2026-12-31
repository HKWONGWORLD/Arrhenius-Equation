/* ============================================================================
   Arrhenius Adventure Lab — Verified Chemistry Data & Constants
   Constant: R = 8.31 J K⁻¹ mol⁻¹  (T / K = t / °C + 273)
   ============================================================================ */

const CHEM_CONST = {
  R_J: 8.31,          // J K⁻¹ mol⁻¹
  R_KJ: 0.00831,      // kJ K⁻¹ mol⁻¹
  KELVIN_OFFSET: 273  // Standard HKDSE / high school conversion
};

const REACTIONS = [
  {
    id: 'thiosulfate',
    difficulty: 1,
    color: '#D9822B',
    colorSoft: '#FBE5C8',
    accent: '#C4681A',
    icon: 'cross',
    trueEaKJ: 54.0,            // kJ mol⁻¹
    tRefK: 313,                // 40 °C
    tRefSec: 18.0,             // seconds to obscure cross at 40 °C
    minC: 20,
    maxC: 65,
    stepC: 5,
    defaultC: 30,
    measureType: 'inv_time',   // k_proxy = 1 / t
    proxySymbol: '1/t',
    proxyUnit: 's⁻¹',
    volumeCm3: null,
    equationHTML: 'Na<sub>2</sub>S<sub>2</sub>O<sub>3</sub>(aq) + 2HCl(aq) → 2NaCl(aq) + SO<sub>2</sub>(g) + H<sub>2</sub>O(l) + S(s)↓',
    title: {
      en: 'Disappearing Cross',
      zh: '十字消失實驗'
    },
    subtitle: {
      en: 'Sodium thiosulfate + Hydrochloric acid',
      zh: '硫代硫酸鈉 + 稀鹽酸'
    },
    summary: {
      en: 'Yellow colloidal sulfur clouds the flask until the black X beneath disappears.',
      zh: '反應生成淡黃色硫沉澱，令燒瓶變得混濁，直至瓶底的黑十字消失。'
    },
    whyProxy: {
      en: 'Because the same amount of sulfur is formed each time, rate ∝ 1/t, so k ∝ 1/t. Thus ln(1/t) = (−Eₐ/R)(1/T) + const has the exact same slope (−Eₐ/R)!',
      zh: '由於每次達到「十字消失」時所生成的硫分量相同，平均速率 ∝ 1/t，因此 k ∝ 1/t。所以 ln(1/t) 對 1/T 的斜率同樣等於 −Eₐ/R！'
    },
    actionBtn: {
      en: 'Pour HCl & Start!',
      zh: '倒入鹽酸並計時！'
    },
    stopBtn: {
      en: 'Cross Disappeared! Stop!',
      zh: '十字消失！停止計時！'
    },
    litNote: {
      en: 'Typical school value ≈ 50–58 kJ mol⁻¹ (set target: 54.0 kJ mol⁻¹)',
      zh: '常見實驗文獻值 ≈ 50–58 kJ mol⁻¹（本實驗設定：54.0 kJ mol⁻¹）'
    }
  },
  {
    id: 'peroxide',
    difficulty: 2,
    color: '#2F8A7E',
    colorSoft: '#D5F0EC',
    accent: '#1F6F65',
    icon: 'syringe',
    trueEaKJ: 49.0,            // kJ mol⁻¹ (KI catalysed H₂O₂ decomposition)
    tRefK: 313,                // 40 °C
    tRefSec: 16.0,             // seconds to collect 40.0 cm³ O₂ at 40 °C
    minC: 20,
    maxC: 65,
    stepC: 5,
    defaultC: 35,
    measureType: 'gas_rate',   // k_proxy = 40.0 / t (cm³ s⁻¹)
    proxySymbol: 'Rate',
    proxyUnit: 'cm³ s⁻¹',
    volumeCm3: 40.0,
    equationHTML: '2H<sub>2</sub>O<sub>2</sub>(aq) <span class="cat-arrow">KI(aq)</span> 2H<sub>2</sub>O(l) + O<sub>2</sub>(g)↑',
    title: {
      en: 'O₂ Gas Syringe',
      zh: '氧氣針筒集氣法'
    },
    subtitle: {
      en: 'Hydrogen peroxide decomposition (KI catalyst)',
      zh: '過氧化氫分解（碘化鉀催化）'
    },
    summary: {
      en: 'Watch O₂ bubbles push the glass gas syringe plunger to 40.0 cm³.',
      zh: '觀察氧氣氣泡推動玻璃氣體針筒活塞至 40.0 cm³。'
    },
    whyProxy: {
      en: 'Because the initial [H₂O₂] and [KI] are identical in every run, the average rate = 40.0 / t is proportional to k. So ln(Rate) vs 1/T has slope −Eₐ/R!',
      zh: '由於每次實驗的 [H₂O₂] 與 [KI] 初始濃度相同，平均速率 = 40.0 / t 與 k 成正比。因此 ln(Rate) 對 1/T 的斜率等於 −Eₐ/R！'
    },
    actionBtn: {
      en: 'Add KI Catalyst & Seal!',
      zh: '加入催化劑並開始集氣！'
    },
    stopBtn: {
      en: 'Reached 40.0 cm³! Stop!',
      zh: '到達 40.0 cm³！停錶！'
    },
    litNote: {
      en: 'Typical catalysed value ≈ 46–56 kJ mol⁻¹ (set target: 49.0 kJ mol⁻¹)',
      zh: '常見催化分解值 ≈ 46–56 kJ mol⁻¹（本實驗設定：49.0 kJ mol⁻¹）'
    }
  },
  {
    id: 'iodine_propanone',
    difficulty: 3,
    color: '#B8543A',
    colorSoft: '#F9DDD5',
    accent: '#943D28',
    icon: 'fade',
    trueEaKJ: 80.0,            // kJ mol⁻¹ (high activation energy contrast!)
    tRefK: 318,                // 45 °C
    tRefSec: 13.0,             // seconds to decolorize at 45 °C
    minC: 25,
    maxC: 60,
    stepC: 5,
    defaultC: 40,
    measureType: 'inv_time',   // k_proxy = 1 / t
    proxySymbol: '1/t',
    proxyUnit: 's⁻¹',
    volumeCm3: null,
    equationHTML: 'CH<sub>3</sub>COCH<sub>3</sub>(aq) + I<sub>2</sub>(aq) <span class="cat-arrow">H<sup>+</sup>(aq)</span> CH<sub>3</sub>COCH<sub>2</sub>I(aq) + HI(aq)',
    title: {
      en: 'Iodine Amber Fade',
      zh: '碘褪色比色實驗'
    },
    subtitle: {
      en: 'Acid-catalysed iodination of propanone',
      zh: '酸催化丙酮與碘的反應'
    },
    summary: {
      en: 'High Eₐ alert! Deep amber I₂ fades to colorless—huge speed jump as T rises.',
      zh: '高活化能挑戰！深琥珀色碘溶液褪為無色，溫度越高，速率劇增！'
    },
    whyProxy: {
      en: 'A fixed small concentration of I₂ is consumed to become colorless, so rate ∝ 1/t ∝ k. Plotting ln(1/t) against 1/T gives a much steeper slope because Eₐ is large!',
      zh: '每次消耗固定份量的碘直至褪色，因此速率 ∝ 1/t ∝ k。由於活化能較高，ln(1/t) 對 1/T 的直線會明顯更陡峭！'
    },
    actionBtn: {
      en: 'Add I₂ & Start!',
      zh: '加入碘液並計時！'
    },
    stopBtn: {
      en: 'Colorless! Stop!',
      zh: '已褪成無色！停錶！'
    },
    litNote: {
      en: 'Typical acid-catalysed value ≈ 75–86 kJ mol⁻¹ (set target: 80.0 kJ mol⁻¹)',
      zh: '常見文獻範圍 ≈ 75–86 kJ mol⁻¹（本實驗設定：80.0 kJ mol⁻¹）'
    }
  }
];

const QUIZ_QUESTIONS = [
  {
    id: 'q1',
    prompt: {
      en: 'Why does raising the temperature by just 10 °C often double the reaction rate?',
      zh: '為何溫度只升高約 10 °C，反應速率往往就能倍增？'
    },
    options: [
      {
        en: 'Collision frequency doubles dramatically.',
        zh: '分子碰撞頻率剛好增加一倍。'
      },
      {
        en: 'The fraction of molecules with E ≥ Eₐ increases exponentially.',
        zh: '能量大於或等於活化能 (E ≥ Eₐ) 的分子比例呈指數上升。'
      },
      {
        en: 'The activation energy Eₐ drops when heated.',
        zh: '加熱會直接降低反應的活化能 Eₐ。'
      },
      {
        en: 'The gas constant R becomes smaller.',
        zh: '氣體常數 R 隨溫度升高而變小。'
      }
    ],
    correct: 1,
    explanation: {
      en: 'Collision frequency rises by only ~1–2% per 10 °C, but the Boltzmann tail (e^(−Eₐ/RT)) grows dramatically — many more molecules can now cross the energy barrier!',
      zh: '每升高 10 °C，碰撞頻率只增加約 1–2%；真正令速率倍增的關鍵，是麥克斯韋–玻爾茲曼分佈中能量 ≥ Eₐ 的分子比例急劇上升！'
    }
  },
  {
    id: 'q2',
    prompt: {
      en: 'In a plot of ln k against 1/T, what happens when a suitable catalyst is added?',
      zh: '在 ln k 對 1/T 的圖線上，加入適當催化劑會有什麼變化？'
    },
    options: [
      {
        en: 'The line becomes steeper (more negative slope).',
        zh: '直線變得更陡峭（斜率更負）。'
      },
      {
        en: 'The line becomes gentler (less negative slope) because Eₐ decreases.',
        zh: '直線變得較平緩（斜率較不負），因為活化能 Eₐ 降低。'
      },
      {
        en: 'The slope flips from negative to positive.',
        zh: '斜率由負變正。'
      },
      {
        en: 'The line stays completely unchanged.',
        zh: '直線完全沒有改變。'
      }
    ],
    correct: 1,
    explanation: {
      en: 'Since slope = −Eₐ / R, a lower Eₐ gives a smaller magnitude of slope — the line becomes flatter and shifted upward (larger k at any given T).',
      zh: '因為斜率 = −Eₐ / R，催化劑降低活化能 Eₐ 後，斜率的絕對值會變小，直線較平緩且位置更高（代表同一溫度下 k 更大）。'
    }
  },
  {
    id: 'q3',
    prompt: {
      en: 'Why is the slope of the Arrhenius plot (ln k vs 1/T) always negative for elementary reactions?',
      zh: '為何阿列紐斯圖（ln k 對 1/T）的斜率通常是負數？'
    },
    options: [
      {
        en: 'Because higher T means smaller 1/T and larger k (larger ln k).',
        zh: '因為溫度 T 越高，1/T 越小，而 k（及 ln k）越大。'
      },
      {
        en: 'Because activation energy Eₐ is negative.',
        zh: '因為活化能 Eₐ 是負值。'
      },
      {
        en: 'Because catalysts always consume energy.',
        zh: '因為催化劑會吸收熱量。'
      },
      {
        en: 'Because ln k is always a negative number.',
        zh: '因為 ln k 一定是負數。'
      }
    ],
    correct: 0,
    explanation: {
      en: 'As 1/T increases (moving right → colder!), k drops, so ln k drops. Going down as you move right gives a negative slope: −Eₐ / R < 0, since Eₐ > 0 and R > 0.',
      zh: '橫軸 1/T 越大代表溫度越低，反應變慢、ln k 下降。因此圖線向右下方傾斜，斜率 = −Eₐ / R 必然為負。'
    }
  },
  {
    id: 'q4',
    prompt: {
      en: 'In the disappearing cross experiment, why can we plot ln(1/t) instead of ln k?',
      zh: '在十字消失實驗中，為何可以用 ln(1/t) 代替 ln k 來繪圖？'
    },
    options: [
      {
        en: 'Because 1/t equals Eₐ directly.',
        zh: '因為 1/t 就直接等於活化能 Eₐ。'
      },
      {
        en: 'Because k = C × (1/t) for a constant C, so ln(1/t) has the same slope −Eₐ/R.',
        zh: '因為 k = 常數 × (1/t)，取自然對數只改變截距，斜率仍等於 −Eₐ/R。'
      },
      {
        en: 'Because sulfur stops the reaction at 100 °C.',
        zh: '因為硫會在 100 °C 時停止反應。'
      },
      {
        en: 'Because temperature is measured in °C instead of K.',
        zh: '因為溫度是用 °C 而不是 K 測量。'
      }
    ],
    correct: 1,
    explanation: {
      en: 'Since k = C(1/t), taking ln gives ln(1/t) = ln k − ln C = (−Eₐ/R)(1/T) + (ln A − ln C). The constant only shifts the y-intercept; the slope −Eₐ/R is untouched!',
      zh: '若 k = C × (1/t)，則 ln(1/t) = (−Eₐ/R)(1/T) + (ln A − ln C)。常數只會令 y 截距平移，直線斜率 −Eₐ/R 完全不變！'
    }
  }
];

function getReactionById(id) {
  return REACTIONS.find(r => r.id === id) || REACTIONS[0];
}

// Compute exact "true" reaction time (seconds) for a reaction at temperature tempC
function computeTrueTime(reaction, tempC) {
  const T = tempC + CHEM_CONST.KELVIN_OFFSET;
  const EaJ = reaction.trueEaKJ * 1000;
  const exponent = (EaJ / CHEM_CONST.R_J) * (1 / T - 1 / reaction.tRefK);
  return reaction.tRefSec * Math.exp(exponent);
}

// Compute rate proxy value from time t (s)
function computeProxyRate(reaction, timeSec) {
  if (reaction.measureType === 'gas_rate') {
    return reaction.volumeCm3 / timeSec;
  }
  return 1 / timeSec;
}

// Ordinary least-squares regression for (x, y) pairs
function linearRegression(points) {
  const n = points.length;
  if (n < 2) return null;
  let sumX = 0, sumY = 0, sumXX = 0, sumXY = 0, sumYY = 0;
  for (const p of points) {
    sumX += p.x;
    sumY += p.y;
    sumXX += p.x * p.x;
    sumXY += p.x * p.y;
    sumYY += p.y * p.y;
  }
  const denom = n * sumXX - sumX * sumX;
  if (Math.abs(denom) < 1e-18) return null;
  const slope = (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;
  const meanY = sumY / n;
  let ssTot = 0, ssRes = 0;
  for (const p of points) {
    const yHat = slope * p.x + intercept;
    ssTot += (p.y - meanY) * (p.y - meanY);
    ssRes += (p.y - yHat) * (p.y - yHat);
  }
  const r2 = ssTot > 0 ? 1 - ssRes / ssTot : 1;
  return { slope, intercept, r2 };
}
