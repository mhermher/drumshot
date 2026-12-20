// DrumShot — Pure Stationary Balance Optimizer (Grid Search -> CEM -> Adversarial RL Master Check)

import {
  ARCHETYPES,
  type ArchetypeSummary,
  type BalanceKnobs,
  auditStarterWeapons,
  createBaselineKnobs,
  evaluateArchetype,
  simulateRun,
  trainEvolutionaryBot
} from './balanceSim';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface StationaryGenome {
  enemySpeedScale: number; // 0.85..1.75 (multiplies 22 / 17 / 22 base speeds — readable stationary pace!)
  swarmerHp: number; // 45..80
  bruteHp: number; // 140..240
  dasherHp: number; // 90..165
  bruteUnlockSec: number; // 35..65
  dasherUnlockSec: number; // 55..95
  hpSlopeMin: number; // 0.30..0.95
  hpCurveCoef: number; // 0.14..0.55
  spawnStartInterval: number; // 2.3..3.6
  spawnMinSlope: number; // 0.32..0.75
  bonusBaseHp: number; // 55..95
  bonusKillCooldown: number; // 5.5..11.5
  bonusCooldownPerWin: number; // 0.35..1.15
  // Weapon tuning relative to current weapons.ts (snare=50, hihat=7.5, ride=14, china=24, splash=45)
  snareMult: number; // 0.65..1.10 (since Roll-1 Snare now starts on Beats 2 & 4!)
  rideMult: number; // 0.78..1.20
  hihatMult: number; // 0.85..1.35
  chinaMult: number; // 0.85..1.35
  splashMult: number; // 0.85..1.35
  kickEnergyMult: number; // 0.85..1.45
}

const BOUNDS: Record<keyof StationaryGenome, [number, number]> = {
  enemySpeedScale: [0.85, 1.75],
  swarmerHp: [44, 78],
  bruteHp: [140, 235],
  dasherHp: [88, 162],
  bruteUnlockSec: [35, 65],
  dasherUnlockSec: [55, 95],
  hpSlopeMin: [0.3, 0.95],
  hpCurveCoef: [0.14, 0.55],
  spawnStartInterval: [2.3, 3.6],
  spawnMinSlope: [0.32, 0.75],
  bonusBaseHp: [55, 92],
  bonusKillCooldown: [5.5, 11.5],
  bonusCooldownPerWin: [0.35, 1.15],
  snareMult: [0.64, 1.08],
  rideMult: [0.8, 1.2],
  hihatMult: [0.85, 1.35],
  chinaMult: [0.85, 1.35],
  splashMult: [0.85, 1.35],
  kickEnergyMult: [0.85, 1.45]
};

function genomeToKnobs(g: StationaryGenome, fastDt = false): BalanceKnobs {
  const k = createBaselineKnobs();
  k.simDt = fastDt ? 1 / 18 : 1 / 30;
  k.playerSpeed = 0; // Pure stationary hero!

  k.swarmerSpeed = Math.round(22 * g.enemySpeedScale);
  k.swarmerSpeedRamp = +(6.2 * g.enemySpeedScale).toFixed(2);
  k.bruteSpeed = Math.round(17 * g.enemySpeedScale * 0.92);
  k.bruteSpeedRamp = +(4.2 * g.enemySpeedScale).toFixed(2);
  k.dasherSpeed = Math.round(24 * g.enemySpeedScale);
  k.dasherSpeedRamp = +(5.5 * g.enemySpeedScale).toFixed(2);

  k.swarmerHp = Math.round(g.swarmerHp);
  k.bruteHp = Math.round(g.bruteHp);
  k.dasherHp = Math.round(g.dasherHp);
  k.bruteUnlockSec = Math.round(g.bruteUnlockSec);
  k.dasherUnlockSec = Math.round(g.dasherUnlockSec);

  k.hpSlopeMin = +g.hpSlopeMin.toFixed(2);
  k.hpCurvePow = 1.9;
  k.hpCurveCoef = +g.hpCurveCoef.toFixed(2);
  k.hpPerBonus = 0.12;

  k.spawnStartInterval = +g.spawnStartInterval.toFixed(2);
  k.spawnMinSlope = +g.spawnMinSlope.toFixed(2);
  k.spawnBonusSlope = 0.03;
  k.spawnMinInterval = 0.52;
  k.batch2Min = 2.3;
  k.batch3Min = 4.1;

  k.bonusBaseHp = Math.round(g.bonusBaseHp);
  k.bonusHpPerBonus = 46;
  k.bonusHpPerMin = 42;
  k.bonusExpireFirst = 21.0;
  k.bonusExpireSecond = 18.0;
  k.bonusExpireLater = 15.5;
  k.bonusKillCooldownFloor = +g.bonusKillCooldown.toFixed(1);
  k.bonusRespawnEmpty = +(g.bonusKillCooldown + 1.0).toFixed(1);
  k.bonusRespawnPerBonus = +g.bonusCooldownPerWin.toFixed(2);
  k.bonusRespawnMore = +(g.bonusKillCooldown * 1.45).toFixed(1);

  k.weaponMult.snare = +g.snareMult.toFixed(2);
  k.weaponMult.ride = +g.rideMult.toFixed(2);
  k.weaponMult.hihat = +g.hihatMult.toFixed(2);
  k.weaponMult.china = +g.chinaMult.toFixed(2);
  k.weaponMult.splash = +g.splashMult.toFixed(2);
  k.kickEnergyMult = +g.kickEnergyMult.toFixed(2);
  return k;
}

function scoreStationary(knobs: BalanceKnobs, runsPerTier = 8, seedBase = 2000): { loss: number; summaries: ArchetypeSummary[] } {
  const nov = evaluateArchetype(knobs, ARCHETYPES.novice, runsPerTier, 360, seedBase);
  const cas = evaluateArchetype(knobs, ARCHETYPES.casual, runsPerTier, 360, seedBase + 500);
  const avg = evaluateArchetype(knobs, ARCHETYPES.average, runsPerTier, 360, seedBase + 1000);
  const skl = evaluateArchetype(knobs, ARCHETYPES.skilled, runsPerTier, 360, seedBase + 1500);

  const sq = (x: number) => x * x;
  const bandLoss = (val: number, lo: number, hi: number, scale: number) => {
    if (val < lo) return sq((lo - val) / scale);
    if (val > hi) return sq((val - hi) / scale);
    return 0;
  };

  let loss = 0;

  // 1. Wide, rewarding pure-stationary skill ladder!
  loss += 2.6 * sq((nov.median - 102) / 26); // Novice: ~1m40s
  loss += 2.8 * sq((cas.median - 160) / 28); // Casual: ~2m40s
  loss += 3.4 * sq((avg.median - 215) / 28); // Average: ~3m35s
  loss += 3.8 * sq((skl.median - 295) / 32); // Skilled: ~4m55s (real reward for aim + timed cymbals + kick flips!)

  // Prevent Skilled from being trivially invincible at 100 HP
  if (skl.median >= 355) loss += 14;
  loss += 1.8 * bandLoss(skl.hpCurve[240], 20, 82, 25);
  loss += 2.0 * bandLoss(skl.hpCurve[300], 0, 50, 25);

  // 2. Smooth tension curve (no boring 2m wait, no sudden cliff!)
  loss += 1.4 * bandLoss(avg.meanFirstHit, 55, 115, 25);
  loss += 1.4 * bandLoss(avg.hpCurve[120], 55, 92, 20);
  loss += 1.6 * bandLoss(avg.hpCurve[180], 18, 65, 20);

  // 3. Clear separation between every adjacent skill tier!
  if (cas.median < nov.median + 35) loss += 4.5;
  if (avg.median < cas.median + 35) loss += 4.5;
  if (skl.median < avg.median + 45) loss += 5.5;

  // 4. Bonus Orbiter catch rate & healthy 10..17 upgrades for Skilled
  loss += 1.5 * bandLoss(nov.bonusCatchRate, 28, 56, 14);
  loss += 2.0 * bandLoss(avg.bonusCatchRate, 60, 84, 14);
  loss += 2.0 * bandLoss(skl.meanBonusesKilled, 10, 18, 3.5);

  // 5. Starter parity check across 3 distinct Roll-1 paths (Snare+Kick+HiHat vs Ride+Kick+HiHat vs Ride+Snare+Splash)
  const combos: Array<[any, any, any]> = [
    ['snare', 'kick', 'hihat'],
    ['ride', 'kick', 'hihat'],
    ['ride', 'snare', 'splash']
  ];
  const means = combos.map((c) => {
    let sum = 0;
    for (let i = 0; i < 5; i++) {
      sum += simulateRun(knobs, ARCHETYPES.average, seedBase + 8000 + i * 23, 360, c).survivedSec;
    }
    return sum / 5;
  });
  const ratio = Math.max(...means) / Math.max(1, Math.min(...means));
  loss += 3.5 * bandLoss(ratio, 1.0, 1.18, 0.12);

  return { loss, summaries: [nov, cas, avg, skl] };
}

function printTable(title: string, summaries: ArchetypeSummary[]): void {
  console.log(`\n================ ${title} ================`);
  console.log(
    'Archetype            |  p10  |  Med  |  p90  | 1stHit | Bonus(Catch%) | HP@60/120/180/240/300 | Deaths (Sw/Da/Br/Live)'
  );
  console.log('-'.repeat(118));
  for (const s of summaries) {
    const pad = (v: string, n: number) => v.padEnd(n);
    const fmtS = (sec: number) => `${Math.round(sec)}s`.padStart(5);
    const hpStr = `${s.hpCurve[60]}/${s.hpCurve[120]}/${s.hpCurve[180]}/${s.hpCurve[240]}/${s.hpCurve[300]}`;
    const dStr = `${s.deathBreakdown.swarmer}/${s.deathBreakdown.dasher}/${s.deathBreakdown.brute}/${s.deathBreakdown.alive}`;
    console.log(
      `${pad(s.archetype, 20)} | ${fmtS(s.p10)} | ${fmtS(s.median)} | ${fmtS(s.p90)} | ${fmtS(s.meanFirstHit)} | ` +
        `${s.meanBonusesKilled.toFixed(1).padStart(4)} (${Math.round(s.bonusCatchRate).toString().padStart(2)}%)   | ` +
        `${pad(hpStr, 21)} | ${dStr}`
    );
  }
}

const tStart = performance.now();

// ============================================================================
// STAGE 1: COARSE GRID SEARCH (enemySpeedScale x hpCurveCoef x bonusKillCooldown)
// ============================================================================
console.log('=== STAGE 1: PURE STATIONARY GRID SEARCH (3 x 3 x 2 = 18 points) ===');
let bestGenome: StationaryGenome = {
  enemySpeedScale: 1.2,
  swarmerHp: 62,
  bruteHp: 185,
  dasherHp: 122,
  bruteUnlockSec: 50,
  dasherUnlockSec: 72,
  hpSlopeMin: 0.52,
  hpCurveCoef: 0.24,
  spawnStartInterval: 3.1,
  spawnMinSlope: 0.48,
  bonusBaseHp: 72,
  bonusKillCooldown: 7.5,
  bonusCooldownPerWin: 0.65,
  snareMult: 0.84, // ~42 base dmg (now that Roll-1 Snare fires Beats 2 & 4!)
  rideMult: 1.0,
  hihatMult: 1.05,
  chinaMult: 1.05,
  splashMult: 1.05,
  kickEnergyMult: 1.15
};
let bestLoss = Infinity;

for (const es of [1.0, 1.25, 1.5]) {
  for (const hc of [0.18, 0.28, 0.42]) {
    for (const bc of [6.5, 9.0]) {
      const cand: StationaryGenome = { ...bestGenome, enemySpeedScale: es, hpCurveCoef: hc, bonusKillCooldown: bc };
      const { loss, summaries } = scoreStationary(genomeToKnobs(cand, true), 7, 3000);
      const [n, c, a, s] = summaries;
      console.log(
        `  eSc=${es.toFixed(2)} hpC=${hc.toFixed(2)} bCd=${bc.toFixed(1)} -> loss=${loss.toFixed(2).padStart(6)} | ` +
          `Nov=${Math.round(n.median)}s Cas=${Math.round(c.median)}s Avg=${Math.round(a.median)}s Skl=${Math.round(s.median)}s (SklBon=${s.meanBonusesKilled.toFixed(1)})`
      );
      if (loss < bestLoss) {
        bestLoss = loss;
        bestGenome = cand;
      }
    }
  }
}

console.log(
  `\nStage 1 winner (loss=${bestLoss.toFixed(2)}): eSc=${bestGenome.enemySpeedScale}, hpC=${bestGenome.hpCurveCoef}, bCd=${bestGenome.bonusKillCooldown}`
);

// ============================================================================
// STAGE 2: CROSS-ENTROPY REFINEMENT OVER ALL 19 STATIONARY KNOBS
// ============================================================================
console.log('\n=== STAGE 2: CROSS-ENTROPY REFINEMENT (6 generations x 10 candidates) ===');
const keys = Object.keys(BOUNDS) as Array<keyof StationaryGenome>;
const mean: Record<keyof StationaryGenome, number> = { ...bestGenome };
const std: Record<keyof StationaryGenome, number> = {} as Record<keyof StationaryGenome, number>;
for (const k of keys) {
  std[k] = (BOUNDS[k][1] - BOUNDS[k][0]) * 0.22;
}

const rng = mulberry32(808808);
function randn(): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

for (let gen = 0; gen < 6; gen++) {
  const scored: Array<{ g: StationaryGenome; loss: number; sums: ArchetypeSummary[] }> = [];
  const baseEval = scoreStationary(genomeToKnobs(bestGenome, true), 8, 4000 + gen * 100);
  scored.push({ g: bestGenome, loss: baseEval.loss, sums: baseEval.summaries });

  for (let c = 0; c < 9; c++) {
    const cand = {} as StationaryGenome;
    for (const k of keys) {
      const [lo, hi] = BOUNDS[k];
      cand[k] = Math.max(lo, Math.min(hi, mean[k] + randn() * std[k]));
    }
    const ev = scoreStationary(genomeToKnobs(cand, true), 8, 4000 + gen * 100);
    scored.push({ g: cand, loss: ev.loss, sums: ev.summaries });
  }

  scored.sort((a, b) => a.loss - b.loss);
  bestGenome = scored[0].g;
  bestLoss = scored[0].loss;

  const elites = scored.slice(0, 4);
  for (const k of keys) {
    const m = elites.reduce((a, e) => a + e.g[k], 0) / elites.length;
    const v = elites.reduce((a, e) => a + (e.g[k] - m) ** 2, 0) / elites.length;
    mean[k] = mean[k] * 0.35 + m * 0.65;
    std[k] = Math.max((BOUNDS[k][1] - BOUNDS[k][0]) * 0.04, Math.sqrt(v) * 0.85 + std[k] * 0.25);
  }

  const [n, c, a, s] = scored[0].sums;
  console.log(
    `  Gen ${gen + 1}: bestLoss=${bestLoss.toFixed(2).padStart(5)} | Nov=${Math.round(n.median)}s Cas=${Math.round(c.median)}s ` +
      `Avg=${Math.round(a.median)}s Skl=${Math.round(s.median)}s | SklBon=${s.meanBonusesKilled.toFixed(1)}`
  );
}

// ============================================================================
// STAGE 3: FULL-FIDELITY VALIDATION (40 runs/tier) + RL MASTER CHECK
// ============================================================================
const tunedKnobs = genomeToKnobs(bestGenome, false);
const finalSummaries = [
  evaluateArchetype(tunedKnobs, ARCHETYPES.novice, 40, 360, 10000),
  evaluateArchetype(tunedKnobs, ARCHETYPES.casual, 40, 360, 10500),
  evaluateArchetype(tunedKnobs, ARCHETYPES.average, 40, 360, 11000),
  evaluateArchetype(tunedKnobs, ARCHETYPES.skilled, 40, 360, 11500)
];
printTable('PURE STATIONARY OPTIMIZED KNOBS (40 RUNS PER TIER)', finalSummaries);
auditStarterWeapons(tunedKnobs, ARCHETYPES.average, 25);

console.log('\n=== STAGE 3: ADVERSARIAL STATIONARY RL MASTER CHECK ===');
const rlMaster = trainEvolutionaryBot(genomeToKnobs(bestGenome, true), false, 6, 10);
const rlSum = evaluateArchetype(tunedKnobs, rlMaster, 30, 360, 20000);
printTable('STATIONARY RL MASTER ON TUNED KNOBS', [rlSum]);

console.log('\n=== RECOMMENDED PURE STATIONARY KNOBS ===');
console.log(JSON.stringify(tunedKnobs, null, 2));
console.log(`\nTotal optimization time: ${((performance.now() - tStart) / 1000).toFixed(2)}s`);
