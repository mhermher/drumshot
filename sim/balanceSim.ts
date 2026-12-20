// DrumShot — Headless Balance Simulator, RL/Evolutionary Policy Agent & Knob Optimizer
// Imports the REAL weapons, rarity tiers, and upgrade generator directly from src/!

import { BARS_PER_PHRASE, STEPS_PER_BAR } from '../src/audio';
import type {
  Bar4FillId,
  CellValue,
  FeelId,
  InstrumentAudioType,
  PlayerState,
  RarityId,
  TrackMap,
  UpgradeCard,
  UpgradeGameBridge,
  WeaponId
} from '../src/types';
import { applyBar4FillPreset, generateStarterDraftChoices, generateUpgradeChoices } from '../src/upgrades';
import {
  RARITY_TIERS,
  WEAPON_DEFS,
  WEAPON_ORDER,
  createInitialLoadout,
  isBarSpecificCell,
  isCellActive,
  isOnBeat,
  isRideBellCell,
  isRimCell
} from '../src/weapons';

// ============================================================================
// 1. SEEDABLE PRNG (Deterministic reproducible Monte Carlo runs)
// ============================================================================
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

function withSeed<T>(seed: number, fn: () => T): T {
  const orig = Math.random;
  Math.random = mulberry32(seed);
  try {
    return fn();
  } finally {
    Math.random = orig;
  }
}

function normalizeAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// ============================================================================
// 2. BALANCE KNOBS (Default = EXACT current src/game.ts + src/weapons.ts values!)
// ============================================================================
export interface BalanceKnobs {
  // Enemy base HP, speed, damage
  swarmerHp: number;
  swarmerSpeed: number;
  swarmerSpeedRamp: number;
  swarmerDmg: number;

  bruteHp: number;
  bruteSpeed: number;
  bruteSpeedRamp: number;
  bruteDmg: number;
  bruteUnlockSec: number;

  dasherHp: number;
  dasherSpeed: number;
  dasherSpeedRamp: number;
  dasherDmg: number;
  dasherUnlockSec: number;

  // Difficulty curve & spawning
  hpSlopeMin: number;
  hpCurvePow: number;
  hpCurveCoef: number;
  hpPerBonus: number;

  spawnStartInterval: number;
  spawnMinSlope: number;
  spawnBonusSlope: number;
  spawnMinInterval: number;
  batch2Min: number;
  batch3Min: number;
  maxRegularBase: number;
  maxRegularCap: number;

  // Bonus Orbiters
  bonusBaseHp: number;
  bonusHpPerBonus: number;
  bonusHpPerMin: number;
  bonusExpireFirst: number;
  bonusExpireSecond: number;
  bonusExpireLater: number;
  bonusSpawnFirstDelay: number;
  bonusRespawnEmpty: number;
  bonusRespawnPerBonus: number;
  bonusRespawnMore: number;
  bonusKillCooldownFloor: number;

  // Player & Weapon scaling
  playerSpeed: number;
  levelDmgScale: number;
  snareLevelDmgScale: number;
  weaponMult: Record<WeaponId, number>;
  kickEnergyMult: number;
  // Optional fast dt for search stages
  simDt?: number;
}

export function createBaselineKnobs(): BalanceKnobs {
  return {
    swarmerHp: 64,
    swarmerSpeed: 20,
    swarmerSpeedRamp: 5.5,
    swarmerDmg: 10,

    bruteHp: 162,
    bruteSpeed: 14,
    bruteSpeedRamp: 3.75,
    bruteDmg: 28,
    bruteUnlockSec: 52,

    dasherHp: 145,
    dasherSpeed: 21,
    dasherSpeedRamp: 4.9,
    dasherDmg: 16,
    dasherUnlockSec: 67,

    hpSlopeMin: 0.54,
    hpCurvePow: 1.9,
    hpCurveCoef: 0.39,
    hpPerBonus: 0.12,

    spawnStartInterval: 3.52,
    spawnMinSlope: 0.47,
    spawnBonusSlope: 0.03,
    spawnMinInterval: 0.52,
    batch2Min: 2.3,
    batch3Min: 4.1,
    maxRegularBase: 8,
    maxRegularCap: 44,

    bonusBaseHp: 71,
    bonusHpPerBonus: 46,
    bonusHpPerMin: 42,
    bonusExpireFirst: 21.0,
    bonusExpireSecond: 18.0,
    bonusExpireLater: 15.5,
    bonusSpawnFirstDelay: 2.6,
    bonusRespawnEmpty: 10.4,
    bonusRespawnPerBonus: 0.55,
    bonusRespawnMore: 13.6,
    bonusKillCooldownFloor: 9.4,

    playerSpeed: 0,
    levelDmgScale: 0.14,
    snareLevelDmgScale: 0.18,
    weaponMult: {
      kick: 1.0,
      snare: 1.0,
      hihat: 1.0,
      ride: 1.0,
      crash: 1.0,
      china: 1.0,
      splash: 1.0,
      hitom: 1.0,
      midtom: 1.0,
      lotom: 1.0
    },
    kickEnergyMult: 1.0
  };
}

// ============================================================================
// 3. PARAMETERIZED BOT / RL POLICY
// ============================================================================
export interface AgentPolicy {
  name: string;
  // Movement & aiming
  canMove: boolean;
  moveThrottle: number; // 0..1 fraction of playerSpeed used
  aimTurnRate: number; // rad/s (higher = snappier)
  aimNoiseRad: number; // jitter on aim
  orbiterFocusRadius: number; // ignore orbiter if threat closer than this
  orbiterPriority: number; // 0..1 weight on targeting bonus orbiters
  threatBruteWeight: number; // priority weight for high-damage brutes
  kickRearFlip: number; // 0..1 chance to turn rear toward danger on kick step
  // Active cymbal tapping
  cymbalTapProb: number; // 0..1 probability of timing cymbal taps on-beat
  // Upgrade selection weights (learned by RL / evolutionary strategy!)
  upgradeSmartness: number; // 0 = random, 1 = deterministic argmax of weights
  wDamageCard: number;
  wNewWeapon: number;
  wExtraNotes: number;
  wBpmBoost: number;
  wKickCard: number;
  wCymbalCard: number;
  wTomCard: number;
  wSnareCard: number;
  wHiHatCard: number;
}

export const ARCHETYPES: Record<string, AgentPolicy> = {
  novice: {
    name: 'Novice (Still)',
    canMove: false,
    moveThrottle: 0,
    aimTurnRate: 4.5,
    aimNoiseRad: 0.14,
    orbiterFocusRadius: 205,
    orbiterPriority: 0.35,
    threatBruteWeight: 1.0,
    kickRearFlip: 0.0,
    cymbalTapProb: 0.1,
    upgradeSmartness: 0.15,
    wDamageCard: 1.0,
    wNewWeapon: 1.0,
    wExtraNotes: 1.0,
    wBpmBoost: 1.0,
    wKickCard: 1.0,
    wCymbalCard: 1.0,
    wTomCard: 1.0,
    wSnareCard: 1.0,
    wHiHatCard: 1.0
  },
  casual: {
    name: 'Casual (Still)',
    canMove: false,
    moveThrottle: 0,
    aimTurnRate: 7.5,
    aimNoiseRad: 0.09,
    orbiterFocusRadius: 165,
    orbiterPriority: 0.62,
    threatBruteWeight: 1.35,
    kickRearFlip: 0.12,
    cymbalTapProb: 0.3,
    upgradeSmartness: 0.5,
    wDamageCard: 1.4,
    wNewWeapon: 1.3,
    wExtraNotes: 1.25,
    wBpmBoost: 1.15,
    wKickCard: 0.85,
    wCymbalCard: 1.25,
    wTomCard: 1.2,
    wSnareCard: 1.25,
    wHiHatCard: 1.0
  },
  average: {
    name: 'Average (Still)',
    canMove: false,
    moveThrottle: 0,
    aimTurnRate: 11.5,
    aimNoiseRad: 0.05,
    orbiterFocusRadius: 135,
    orbiterPriority: 0.8,
    threatBruteWeight: 1.6,
    kickRearFlip: 0.35,
    cymbalTapProb: 0.55,
    upgradeSmartness: 0.78,
    wDamageCard: 1.7,
    wNewWeapon: 1.45,
    wExtraNotes: 1.45,
    wBpmBoost: 1.3,
    wKickCard: 0.9,
    wCymbalCard: 1.4,
    wTomCard: 1.35,
    wSnareCard: 1.4,
    wHiHatCard: 1.05
  },
  skilled: {
    name: 'Skilled (Still)',
    canMove: false,
    moveThrottle: 0,
    aimTurnRate: 20.0,
    aimNoiseRad: 0.02,
    orbiterFocusRadius: 100,
    orbiterPriority: 0.94,
    threatBruteWeight: 1.9,
    kickRearFlip: 0.78,
    cymbalTapProb: 0.84,
    upgradeSmartness: 0.96,
    wDamageCard: 2.1,
    wNewWeapon: 1.6,
    wExtraNotes: 1.65,
    wBpmBoost: 1.45,
    wKickCard: 0.95,
    wCymbalCard: 1.55,
    wTomCard: 1.5,
    wSnareCard: 1.5,
    wHiHatCard: 1.1
  }
};

// ============================================================================
// 4. HEADLESS SIMULATOR ENGINE
// ============================================================================
type EnemyKind = 'swarmer' | 'brute' | 'dasher' | 'bonus';
type ProjKind =
  | 'snare'
  | 'snare_ghost'
  | 'snare_rim_shard'
  | 'hat_shard'
  | 'ride_frost'
  | 'ride_bell'
  | 'hitom'
  | 'midtom'
  | 'lotom';

interface SimEnemy {
  kind: EnemyKind;
  bonusRarity: RarityId | null;
  x: number;
  y: number;
  kbX: number;
  kbY: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  dashBoost: number;
  chillTimer: number;
  chillStacks: number;
  freezeTimer: number;
  burnTimer: number;
  burnDps: number;
  burnTickTimer: number;
  dead: boolean;
  orbitRadius?: number;
  orbitAngle?: number;
  orbitDir?: number;
  orbitSpeed?: number;
  expireTimer?: number;
}

interface SimProj {
  kind: ProjKind;
  sourceWeapon: WeaponId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  originX?: number;
  originY?: number;
  maxRange?: number;
  radius: number;
  damage: number;
  pierce?: number;
  knockback?: number;
  bouncesLeft?: number;
  canSplit?: boolean;
  quakeDamage?: number;
  quakeRadius?: number;
  quakeKnockback?: number;
  lastHit?: SimEnemy | null;
  hitSet: Set<SimEnemy>;
  life: number;
}

interface SimWave {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  traveled: number;
  peakTravel: number;
  totalTravel: number;
  maxHalfWidth: number;
  halfWidth: number;
  damage: number;
  burnDps: number;
  burnDuration: number;
  hitSet: Set<SimEnemy>;
  life: number;
}

interface SimGrenade {
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  x: number;
  y: number;
  elapsed: number;
  duration: number;
  blastRadius: number;
  damage: number;
}

interface SimShard {
  ang: number;
  r: number;
  targetR: number;
  x: number;
  y: number;
  life: number;
  tickTimer: number;
  dmg: number;
}

interface PendingSubEvent {
  fireAt: number;
  step: number;
  bar: number;
  type: InstrumentAudioType;
  variant?: 'open' | 'closed' | 'pedal' | 'rim' | 'bell' | null;
  level: number;
  isSubBeat: boolean;
  isFill: boolean;
  isGhost: boolean;
  travelTime?: number;
}

export interface RunStats {
  survivedSec: number;
  survivedFull: boolean;
  firstHitSec: number;
  kills: number;
  bonusesSpawned: number;
  bonusesKilled: number;
  bonusesExpired: number;
  hitsTaken: number;
  deathCause: EnemyKind | 'alive';
  hpAt: Record<number, number>; // 30, 60, 120, 180, 240, 300
  damageByWeapon: Record<WeaponId, number>;
  starterWeapons: WeaponId[];
  finalBpm: number;
  cymbalTapsHit: number;
  cymbalShotsTotal: number;
}

const DEFAULT_CYMBAL_DEPTH = 165;
const CYMBAL_TIMED_BONUS = 1.25;
const VIEW_W = 1280;
const VIEW_H = 800;

export function simulateRun(
  knobs: BalanceKnobs,
  policy: AgentPolicy,
  seed: number,
  maxSec = 360,
  forcedStarterWeapons?: [WeaponId, WeaponId, WeaponId]
): RunStats {
  return withSeed(seed, () => {
    const dt = knobs.simDt ?? 1 / 30;
    const tracks: TrackMap = createInitialLoadout(true);
    let bpm = 108;
    let swing = 0.0;
    let feel: FeelId = 'rock';
    let activeBar4Fill: Bar4FillId = 'none';

    const player: PlayerState = {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 15,
      speed: knobs.playerSpeed,
      hp: 100,
      maxHp: 100,
      invulnTimer: 0,
      hitFlash: 0,
      facingAngle: 0,
      globalDamageMult: 1.0
    };

    const bridge: UpgradeGameBridge = {
      tracks,
      get bpm() {
        return bpm;
      },
      set bpm(v: number) {
        bpm = v;
      },
      player,
      setBpm(newBpm: number) {
        bpm = Math.max(84, Math.min(168, Math.round(newBpm)));
      },
      setSwingAmount(amount: number) {
        swing = Math.max(0, Math.min(0.66, amount));
        feel = swing >= 0.45 ? 'swing' : swing >= 0.16 ? 'funk' : 'rock';
      },
      applyBar4Fill(fillId: Bar4FillId) {
        activeBar4Fill = fillId;
        applyBar4FillPreset(tracks, fillId);
      }
    };

    function scoreUpgradeCard(card: UpgradeCard): number {
      let s = 0;
      const rank = RARITY_TIERS[card.rarity]?.rank ?? 1;
      s += rank * 0.35;
      if (card.group === 'power') s += policy.wDamageCard * 1.4;
      if (card.badge.includes('UNLOCK')) s += policy.wNewWeapon * 1.1;
      if (card.previewSteps && card.previewSteps.length > 0) {
        s += policy.wExtraNotes * (0.6 + card.previewSteps.length * 0.35);
      }
      if (card.id.includes('tempo') || card.title.toLowerCase().includes('tempo')) {
        s += policy.wBpmBoost * 1.25;
      }
      if (card.weapon === 'kick') s += policy.wKickCard;
      else if (card.weapon === 'snare') s += policy.wSnareCard;
      else if (card.weapon === 'hihat') s += policy.wHiHatCard;
      else if (card.weapon === 'ride' || card.weapon === 'crash' || card.weapon === 'china' || card.weapon === 'splash')
        s += policy.wCymbalCard;
      else if (card.weapon === 'hitom' || card.weapon === 'midtom' || card.weapon === 'lotom') s += policy.wTomCard;

      // Penalize freestyle step-pick slightly only if nothing to add, otherwise fine
      if (card.requiresStepPick) s += 0.3;
      return s;
    }

    function pickCard(cards: UpgradeCard[], forcedWeapon?: WeaponId): UpgradeCard {
      if (forcedWeapon) {
        const match = cards.find((c) => c.weapon === forcedWeapon);
        if (match) return match;
      }
      if (Math.random() > policy.upgradeSmartness) {
        return cards[Math.floor(Math.random() * cards.length)];
      }
      let best = cards[0];
      let bestScore = -Infinity;
      for (const c of cards) {
        const sc = scoreUpgradeCard(c) + (Math.random() - 0.5) * 0.15;
        if (sc > bestScore) {
          bestScore = sc;
          best = c;
        }
      }
      return best;
    }

    function applyCard(card: UpgradeCard): void {
      if (card.requiresStepPick && card.applyAtStep) {
        // Pick an open step on the target weapon
        const w = card.weapon;
        let pickStep = Math.floor(Math.random() * STEPS_PER_BAR);
        if (w) {
          for (let s = 0; s < STEPS_PER_BAR; s++) {
            if (!isCellActive(tracks[w].bars[0][s])) {
              pickStep = s;
              break;
            }
          }
        }
        card.applyAtStep(bridge, pickStep);
      } else if (card.apply) {
        card.apply(bridge);
      }
    }

    // --- 3-Roll Starter Draft ---
    const starterWeapons: WeaponId[] = [];
    for (let roll = 0; roll < 3; roll++) {
      const choices = generateStarterDraftChoices(tracks, roll);
      const picked = pickCard(choices, forcedStarterWeapons ? forcedStarterWeapons[roll] : undefined);
      applyCard(picked);
      if (picked.weapon) starterWeapons.push(picked.weapon);
    }

    // --- Run State ---
    let elapsed = 0;
    let kills = 0;
    let bonusesSpawned = 0;
    let bonusesKilled = 0;
    let bonusesExpired = 0;
    let hitsTaken = 0;
    let firstHitSec = -1;
    let deathCause: EnemyKind | 'alive' = 'alive';
    let cymbalTapsHit = 0;
    let cymbalShotsTotal = 0;

    const damageByWeapon: Record<WeaponId, number> = {
      kick: 0,
      snare: 0,
      hihat: 0,
      ride: 0,
      crash: 0,
      china: 0,
      splash: 0,
      hitom: 0,
      midtom: 0,
      lotom: 0
    };
    const hpAt: Record<number, number> = {};
    const checkpoints = [30, 60, 120, 180, 240, 300];
    let nextCpIdx = 0;

    const enemies: SimEnemy[] = [];
    const projectiles: SimProj[] = [];
    const waves: SimWave[] = [];
    const grenades: SimGrenade[] = [];
    let suspendedShards: SimShard[] = [];
    const subQueue: PendingSubEvent[] = [];

    let spawnTimer = 0;
    let bonusSpawnTimer = knobs.bonusSpawnFirstDelay;

    // Beat sequencer clock
    let curStep = 0;
    let curBar = 0;
    let nextStepTime = 0.05;

    function getStepDuration(step: number): number {
      const base = 60 / bpm / 2;
      const even = step % 2 === 0;
      const shift = swing * 0.32;
      return base * (even ? 1 + shift : 1 - shift);
    }

    function getWeaponDmgMult(id: WeaponId): number {
      return (1 + (tracks[id].damageBonus ?? 0)) * player.globalDamageMult * (knobs.weaponMult[id] ?? 1.0);
    }

    function getActiveBonuses(): SimEnemy[] {
      return enemies.filter((e) => !e.dead && e.kind === 'bonus');
    }

    function pickNextBonusRarity(): RarityId {
      const roll = Math.random();
      const prog = bonusesKilled + Math.floor(elapsed / 45);
      if (prog < 2) return roll < 0.72 ? 'common' : 'uncommon';
      if (prog < 5) return roll < 0.28 ? 'common' : roll < 0.76 ? 'uncommon' : 'rare';
      if (prog < 9) return roll < 0.14 ? 'uncommon' : roll < 0.56 ? 'rare' : roll < 0.88 ? 'epic' : 'legendary';
      return roll < 0.16 ? 'rare' : roll < 0.58 ? 'epic' : 'legendary';
    }

    function spawnEnemy(forcedKind: EnemyKind | null = null, bonusRarity: RarityId | null = null): void {
      const angle = Math.random() * Math.PI * 2;
      const edgeDist = Math.hypot(VIEW_W * 0.5 * Math.cos(angle), VIEW_H * 0.5 * Math.sin(angle));
      const activeBonusCount = forcedKind === 'bonus' ? getActiveBonuses().length : 0;
      const baseOrbitR = Math.max(158, Math.min(238, Math.min(VIEW_W, VIEW_H) * 0.37));
      const orbitRadius = baseOrbitR + ((activeBonusCount % 3) - 1) * 24;
      const orbitDir = activeBonusCount % 2 === 0 ? 1 : -1;
      const orbitSpeed = 0.24 + (activeBonusCount % 3) * 0.05;
      const maxExpire =
        bonusesKilled === 0 ? knobs.bonusExpireFirst : bonusesKilled === 1 ? knobs.bonusExpireSecond : knobs.bonusExpireLater;

      const spawnDist = forcedKind === 'bonus' ? orbitRadius + 46 : Math.max(370, edgeDist + 75);
      const x = player.x + Math.cos(angle) * spawnDist;
      const y = player.y + Math.sin(angle) * spawnDist;

      const mins = elapsed / 60;
      const hpScale =
        1 + mins * knobs.hpSlopeMin + Math.pow(mins, knobs.hpCurvePow) * knobs.hpCurveCoef + bonusesKilled * knobs.hpPerBonus;

      let kind: EnemyKind;
      if (forcedKind) {
        kind = forcedKind;
      } else {
        const roll = Math.random();
        if (elapsed > knobs.dasherUnlockSec && roll < 0.26) kind = 'dasher';
        else if (elapsed > knobs.bruteUnlockSec && roll < 0.5) kind = 'brute';
        else kind = 'swarmer';
      }

      const rarityDef = kind === 'bonus' ? RARITY_TIERS[bonusRarity ?? 'common'] : null;
      const baseBonusHp = knobs.bonusBaseHp + bonusesKilled * knobs.bonusHpPerBonus + mins * knobs.bonusHpPerMin;
      const bonusHp = rarityDef ? baseBonusHp * rarityDef.hpMult : baseBonusHp;

      let radius = 15;
      let hp = knobs.swarmerHp * hpScale;
      let speed = knobs.swarmerSpeed + Math.min(30, mins * knobs.swarmerSpeedRamp);
      let damage = knobs.swarmerDmg;

      if (kind === 'brute') {
        radius = 23;
        hp = knobs.bruteHp * hpScale;
        speed = knobs.bruteSpeed + Math.min(18, mins * knobs.bruteSpeedRamp);
        damage = knobs.bruteDmg;
      } else if (kind === 'dasher') {
        radius = 16;
        hp = knobs.dasherHp * hpScale;
        speed = knobs.dasherSpeed + Math.min(24, mins * knobs.dasherSpeedRamp);
        damage = knobs.dasherDmg;
      } else if (kind === 'bonus') {
        radius = 25;
        hp = bonusHp;
        speed = 0;
        damage = 0;
        bonusesSpawned++;
      }

      enemies.push({
        kind,
        bonusRarity: rarityDef ? rarityDef.id : null,
        x,
        y,
        kbX: 0,
        kbY: 0,
        radius,
        hp,
        maxHp: hp,
        speed,
        damage,
        dashBoost: 1,
        chillTimer: 0,
        chillStacks: 0,
        freezeTimer: 0,
        burnTimer: 0,
        burnDps: 0,
        burnTickTimer: 0,
        dead: false,
        ...(kind === 'bonus'
          ? { orbitRadius, orbitAngle: angle, orbitDir, orbitSpeed, expireTimer: maxExpire }
          : {})
      });
    }

    function damageEnemy(e: SimEnemy, amount: number, source: WeaponId): void {
      if (e.dead) return;
      const dealt = Math.min(e.hp, amount);
      damageByWeapon[source] += Math.max(0, dealt);
      e.hp -= amount;
      if (e.hp <= 0) {
        e.dead = true;
        kills++;
        if (e.kind === 'bonus') {
          bonusesKilled++;
          // Immediately trigger rarity upgrade choice (simulating live modal pick)
          const choices = generateUpgradeChoices({
            tracks,
            bpm,
            player,
            swing,
            feel,
            activeBar4Fill,
            bonusesWon: bonusesKilled,
            bonusRarity: e.bonusRarity ?? 'common'
          });
          if (choices.length > 0) {
            applyCard(pickCard(choices));
          }
          const rem = getActiveBonuses().length;
          const pacedFloor = knobs.bonusKillCooldownFloor + bonusesKilled * knobs.bonusRespawnPerBonus;
          if (rem === 0) bonusSpawnTimer = Math.max(pacedFloor, Math.min(bonusSpawnTimer, pacedFloor + 1.2));
          else if (rem < 3) bonusSpawnTimer = Math.max(pacedFloor * 1.25, Math.min(bonusSpawnTimer, pacedFloor * 1.5));
        }
      }
    }

    function getNearestEnemies(count: number, fx: number, fy: number, exclude: Set<SimEnemy>, maxDist: number): SimEnemy[] {
      const maxD2 = maxDist * maxDist;
      const scored: Array<{ e: SimEnemy; d2: number }> = [];
      for (const e of enemies) {
        if (e.dead || exclude.has(e)) continue;
        const d2 = (e.x - fx) ** 2 + (e.y - fy) ** 2;
        if (d2 <= maxD2) scored.push({ e, d2 });
      }
      scored.sort((a, b) => a.d2 - b.d2);
      return scored.slice(0, count).map((s) => s.e);
    }

    // Aim target selection for bots & cymbal placement
    let currentTarget: SimEnemy | null = null;

    function updateBotControl(): void {
      let closestThreat: SimEnemy | null = null;
      let closestThreatDist = Infinity;
      let bestThreat: SimEnemy | null = null;
      let bestThreatScore = -Infinity;
      let bestOrbiter: SimEnemy | null = null;
      let bestOrbiterScore = -Infinity;

      let repX = 0;
      let repY = 0;

      for (const e of enemies) {
        if (e.dead) continue;
        const dx = e.x - player.x;
        const dy = e.y - player.y;
        const dist = Math.hypot(dx, dy) || 1;
        if (e.kind === 'bonus') {
          const urgency = 1 / Math.max(1.5, e.expireTimer ?? 10);
          const hpFrac = 1 - e.hp / e.maxHp;
          const sc = urgency * 3 + hpFrac * 1.5 + 180 / (dist + 60);
          if (sc > bestOrbiterScore) {
            bestOrbiterScore = sc;
            bestOrbiter = e;
          }
        } else {
          if (dist < closestThreatDist) {
            closestThreatDist = dist;
            closestThreat = e;
          }
          const kindWeight = e.kind === 'brute' ? policy.threatBruteWeight : e.kind === 'dasher' ? 1.2 : 1.0;
          const sc = (kindWeight * 220) / (dist + 25);
          if (sc > bestThreatScore) {
            bestThreatScore = sc;
            bestThreat = e;
          }
          // Movement repulsion
          if (policy.canMove && dist < 260) {
            const w = ((260 - dist) / 260) ** 1.6 * (e.kind === 'brute' ? 1.5 : 1.0);
            repX -= (dx / dist) * w;
            repY -= (dy / dist) * w;
          }
        }
      }

      // Target selection: orbiter vs threat
      if (bestOrbiter && closestThreatDist > policy.orbiterFocusRadius && Math.random() < policy.orbiterPriority + 0.15) {
        currentTarget = bestOrbiter;
      } else {
        currentTarget = bestThreat ?? bestOrbiter;
      }

      if (currentTarget) {
        const desiredAngle = Math.atan2(currentTarget.y - player.y, currentTarget.x - player.x);
        const diff = normalizeAngle(desiredAngle - player.facingAngle);
        const maxStep = policy.aimTurnRate * dt;
        player.facingAngle = normalizeAngle(
          player.facingAngle + Math.max(-maxStep, Math.min(maxStep, diff)) + (Math.random() - 0.5) * policy.aimNoiseRad * dt * 6
        );
      }

      if (policy.canMove) {
        // Gentle arena pull so bot doesn't drift infinitely off if no threats nearby
        if (Math.hypot(repX, repY) < 0.05 && bestOrbiter) {
          const ox = bestOrbiter.x - player.x;
          const oy = bestOrbiter.y - player.y;
          const od = Math.hypot(ox, oy) || 1;
          if (od > 230) {
            repX += (ox / od) * 0.4;
            repY += (oy / od) * 0.4;
          }
        }
        const mLen = Math.hypot(repX, repY);
        if (mLen > 0.02) {
          const spd = player.speed * policy.moveThrottle;
          player.vx = (repX / mLen) * spd;
          player.vy = (repY / mLen) * spd;
          player.x += player.vx * dt;
          player.y += player.vy * dt;
        }
      }
    }

    function getSimulatedCymbalTap(): { x: number; y: number; angle: number; depth: number } | null {
      cymbalShotsTotal++;
      if (Math.random() > policy.cymbalTapProb) return null;
      cymbalTapsHit++;
      if (currentTarget && !currentTarget.dead) {
        const dx = currentTarget.x - player.x;
        const dy = currentTarget.y - player.y;
        const depth = Math.max(70, Math.min(340, Math.hypot(dx, dy)));
        const angle = Math.atan2(dy, dx) + (Math.random() - 0.5) * policy.aimNoiseRad;
        return { x: player.x + Math.cos(angle) * depth, y: player.y + Math.sin(angle) * depth, angle, depth };
      }
      const angle = player.facingAngle;
      return {
        x: player.x + Math.cos(angle) * DEFAULT_CYMBAL_DEPTH,
        y: player.y + Math.sin(angle) * DEFAULT_CYMBAL_DEPTH,
        angle,
        depth: DEFAULT_CYMBAL_DEPTH
      };
    }

    function triggerHiHatClamp(level: number, accentMult: number): void {
      const def = WEAPON_DEFS.hihat;
      const innerR = (def.clampRadius ?? 78) * (1 + (level - 1) * 0.08);
      const outerR = innerR * 2;
      suspendedShards = [];
      const clampDmg =
        (def.clampDamage ?? 16) * 0.9 * (1 + (level - 1) * knobs.levelDmgScale) * getWeaponDmgMult('hihat') * accentMult;
      for (const e of enemies) {
        if (e.dead) continue;
        const dist = Math.hypot(e.x - player.x, e.y - player.y);
        if (dist >= innerR - e.radius - 12 && dist <= outerR + e.radius) {
          damageEnemy(e, clampDmg, 'hihat');
        }
      }
    }

    function explodeGrenade(g: { targetX: number; targetY: number; blastRadius: number; damage: number }, mult: number): void {
      for (const e of enemies) {
        if (e.dead) continue;
        const dx = e.x - g.targetX;
        const dy = e.y - g.targetY;
        const dist = Math.hypot(dx, dy);
        if (dist <= g.blastRadius + e.radius) {
          damageEnemy(e, g.damage * mult, 'splash');
          const nx = dist > 0.01 ? dx / dist : 1;
          const ny = dist > 0.01 ? dy / dist : 0;
          e.kbX += nx * 85;
          e.kbY += ny * 85;
        }
      }
    }

    function fireWeapon(evt: PendingSubEvent): void {
      if (evt.type === 'splash_lob') {
        const def = WEAPON_DEFS.splash;
        const angle = player.facingAngle;
        grenades.push({
          startX: player.x,
          startY: player.y,
          targetX: player.x + Math.cos(angle) * DEFAULT_CYMBAL_DEPTH,
          targetY: player.y + Math.sin(angle) * DEFAULT_CYMBAL_DEPTH,
          x: player.x,
          y: player.y,
          elapsed: 0,
          duration: Math.max(0.28, evt.travelTime ?? 0.45),
          blastRadius: (def.blastRadius ?? 110) * (1 + (evt.level - 1) * 0.1),
          damage: def.baseDamage * (1 + (evt.level - 1) * knobs.levelDmgScale) * getWeaponDmgMult('splash')
        });
        return;
      }

      const id = evt.type as WeaponId;
      const def = WEAPON_DEFS[id];
      if (!def) return;
      const level = evt.level;
      const onBeat = isOnBeat(evt.step);
      let styleMult = 1.0;
      if (evt.isSubBeat) styleMult = 0.72;
      if (evt.isGhost) styleMult = 0.55;
      if (evt.isFill) styleMult = 0.88;
      const accentMult = (onBeat ? 1.08 : 0.96) * styleMult;

      // 1. KICK
      if (id === 'kick') {
        const radius = (def.baseRadius ?? 152) * (1 + (level - 1) * 0.09) * (onBeat ? 1.03 : 0.96);
        const totalEnergy =
          (def.knockback ?? 235) *
          knobs.kickEnergyMult *
          (1 + (tracks.kick.damageBonus ?? 0)) *
          (1 + (level - 1) * knobs.levelDmgScale) *
          (onBeat ? 1.05 : 0.92);

        let aimAngle = player.facingAngle;
        // Skilled players can momentarily flip away from closest close threat on Kick beat
        if (policy.kickRearFlip > 0 && Math.random() < policy.kickRearFlip) {
          let near: SimEnemy | null = null;
          let nd = radius;
          for (const e of enemies) {
            if (e.dead || e.kind === 'bonus') continue;
            const d = Math.hypot(e.x - player.x, e.y - player.y);
            if (d < nd) {
              nd = d;
              near = e;
            }
          }
          if (near) {
            aimAngle = Math.atan2(near.y - player.y, near.x - player.x) + Math.PI;
          }
        }
        const rearAngle = aimAngle + Math.PI;
        const BACK_60 = Math.PI / 6;
        const SIDE_BACK_END = Math.PI / 2;
        const FRONT_SIDE_END = (5 * Math.PI) / 6;
        const targets: Array<{ e: SimEnemy; nx: number; ny: number; weight: number }> = [];
        let totalWeight = 0;

        for (const e of enemies) {
          if (e.dead) continue;
          const dx = e.x - player.x;
          const dy = e.y - player.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 0.01 || dist > radius + e.radius) continue;
          const angleFromRear = Math.abs(normalizeAngle(Math.atan2(dy, dx) - rearAngle));
          if (angleFromRear > FRONT_SIDE_END) continue;
          const weight = angleFromRear <= BACK_60 ? 1.0 : angleFromRear <= SIDE_BACK_END ? 0.65 : 0.32;
          targets.push({ e, nx: dx / dist, ny: dy / dist, weight });
          totalWeight += weight;
        }
        const denom = Math.max(1.0, totalWeight);
        for (const { e, nx, ny, weight } of targets) {
          const resist = e.kind === 'bonus' ? 0.2 : e.kind === 'brute' ? 0.55 : 0.92;
          const impulse = Math.min(265, (totalEnergy * weight) / denom) * resist;
          e.kbX += nx * impulse;
          e.kbY += ny * impulse;
        }
        return;
      }

      // 2. SNARE
      if (id === 'snare') {
        const baseAngle = player.facingAngle;
        const dmgMult = getWeaponDmgMult('snare');
        if (evt.variant === 'rim') {
          const pellets = (def.rimPelletCount ?? 5) + (level - 1);
          const pelletDmg = (def.rimPelletDamage ?? 12) * (1 + (level - 1) * knobs.levelDmgScale) * dmgMult * accentMult;
          const spread = def.rimSpread ?? 0.24;
          const spdBase = def.rimSpeed ?? 760;
          const life = def.rimLife ?? 0.78;
          for (let i = 0; i < pellets; i++) {
            const frac = pellets > 1 ? i / (pellets - 1) - 0.5 : 0;
            const ang = baseAngle + frac * spread + (Math.random() - 0.5) * 0.045;
            const spd = spdBase * (0.93 + Math.random() * 0.14);
            projectiles.push({
              kind: 'snare_rim_shard',
              sourceWeapon: 'snare',
              x: player.x + Math.cos(ang) * 22,
              y: player.y + Math.sin(ang) * 22,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              radius: 4.0,
              damage: pelletDmg,
              pierce: 1,
              hitSet: new Set(),
              life
            });
          }
          return;
        }
        if (evt.isGhost) {
          const dmg = (def.ghostDamage ?? 15) * (1 + (level - 1) * knobs.levelDmgScale) * dmgMult;
          const radius = (def.ghostRadius ?? 13.5) + (level - 1) * 1.2;
          const spd = def.ghostSpeed ?? 430;
          const ang = baseAngle + (Math.random() - 0.5) * 0.06;
          projectiles.push({
            kind: 'snare_ghost',
            sourceWeapon: 'snare',
            x: player.x + Math.cos(ang) * 22,
            y: player.y + Math.sin(ang) * 22,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            radius,
            damage: dmg,
            pierce: Infinity,
            hitSet: new Set(),
            life: 1.35
          });
          return;
        }
        const dmg = def.baseDamage * (1 + (level - 1) * knobs.snareLevelDmgScale) * dmgMult * accentMult;
        const spd = def.projectileSpeed ?? 660;
        projectiles.push({
          kind: 'snare',
          sourceWeapon: 'snare',
          x: player.x + Math.cos(baseAngle) * 20,
          y: player.y + Math.sin(baseAngle) * 20,
          vx: Math.cos(baseAngle) * spd,
          vy: Math.sin(baseAngle) * spd,
          radius: (onBeat ? 6 : 5) + Math.min(4, (level - 1) * 0.9),
          damage: dmg,
          pierce: Infinity,
          hitSet: new Set(),
          life: 1.5
        });
        return;
      }

      // 3. HI-HAT
      if (id === 'hihat') {
        const variant = evt.variant ?? 'closed';
        const innerR = (def.clampRadius ?? 78) * (1 + (level - 1) * 0.08);
        const outerR = innerR * 2;
        const spd = def.projectileSpeed ?? 480;
        const dmgMult = getWeaponDmgMult('hihat');

        if (variant === 'open') {
          const count = (def.openShardCount ?? 12) + (level - 1) * 2;
          const shardDmg = def.baseDamage * (1 + (level - 1) * knobs.levelDmgScale) * dmgMult * accentMult;
          const maxLife = Math.max(0.24, (outerR - 14) / spd);
          for (let i = 0; i < count; i++) {
            const ang = player.facingAngle + (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.08;
            projectiles.push({
              kind: 'hat_shard',
              sourceWeapon: 'hihat',
              x: player.x + Math.cos(ang) * 16,
              y: player.y + Math.sin(ang) * 16,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              originX: player.x,
              originY: player.y,
              maxRange: outerR,
              radius: 3.6,
              damage: shardDmg,
              pierce: 0,
              hitSet: new Set(),
              life: maxLife
            });
          }
          suspendedShards = [];
          for (let i = 0; i < 12; i++) {
            const ang = player.facingAngle + (i / 12) * Math.PI * 2 + 0.14;
            const targetR = Math.min(outerR, innerR + (0.35 + (i % 3) * 0.3) * innerR);
            suspendedShards.push({
              ang,
              r: innerR * 0.5,
              targetR,
              x: player.x + Math.cos(ang) * (innerR * 0.5),
              y: player.y + Math.sin(ang) * (innerR * 0.5),
              life: 0.68,
              tickTimer: 0.34,
              dmg: def.baseDamage * 0.22 * (1 + (level - 1) * 0.12) * dmgMult
            });
          }
        } else if (variant === 'pedal') {
          const count = (def.shardCount ?? 12) + (level - 1) * 2;
          const shardDmg = def.baseDamage * 1.15 * (1 + (level - 1) * knobs.levelDmgScale) * dmgMult * accentMult;
          const bandLife = Math.max(0.16, (outerR - innerR + 10) / spd);
          for (let i = 0; i < count; i++) {
            const ang = player.facingAngle + (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.08;
            projectiles.push({
              kind: 'hat_shard',
              sourceWeapon: 'hihat',
              x: player.x + Math.cos(ang) * innerR,
              y: player.y + Math.sin(ang) * innerR,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              originX: player.x,
              originY: player.y,
              maxRange: outerR,
              radius: 3.8,
              damage: shardDmg,
              pierce: 0,
              hitSet: new Set(),
              life: bandLife
            });
          }
          if (suspendedShards.length > 0) triggerHiHatClamp(level, accentMult);
        } else {
          const ringDmg = (def.clampDamage ?? 16) * (1 + (level - 1) * knobs.levelDmgScale) * dmgMult * accentMult;
          for (const e of enemies) {
            if (e.dead) continue;
            const dist = Math.hypot(e.x - player.x, e.y - player.y);
            if (Math.abs(dist - innerR) <= 22 + e.radius) {
              damageEnemy(e, ringDmg, 'hihat');
            }
          }
          if (suspendedShards.length > 0) triggerHiHatClamp(level, accentMult);
        }
        return;
      }

      // 4. RIDE
      if (id === 'ride') {
        const isBell = evt.variant === 'bell';
        const tap = getSimulatedCymbalTap();
        const timedMult = tap ? CYMBAL_TIMED_BONUS : 1.0;
        const count = (def.dartCount ?? 3) + Math.floor((level - 1) / 2);
        const dmg =
          def.baseDamage *
          (isBell ? (def.bellDamageMult ?? 1.18) : 1.0) *
          (1 + (level - 1) * knobs.levelDmgScale) *
          getWeaponDmgMult('ride') *
          accentMult *
          timedMult;
        const spd = isBell ? (def.bellSpeed ?? 650) : (def.projectileSpeed ?? 520);
        const baseAngle = tap ? tap.angle : player.facingAngle;
        const spread = isBell ? (def.bellSpread ?? 0.065) : (def.bowSpread ?? 0.3);
        for (let i = 0; i < count; i++) {
          const ang = baseAngle + (i - (count - 1) / 2) * spread;
          projectiles.push({
            kind: isBell ? 'ride_bell' : 'ride_frost',
            sourceWeapon: 'ride',
            x: player.x + Math.cos(ang) * 18,
            y: player.y + Math.sin(ang) * 18,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            radius: isBell ? 5.2 : 5.5,
            damage: dmg,
            pierce: 1,
            hitSet: new Set(),
            life: isBell ? 1.15 : 1.25
          });
        }
        return;
      }

      // 5. CRASH
      if (id === 'crash') {
        const tap = getSimulatedCymbalTap();
        const R0 = (def.baseRange ?? 165) * (1 + (level - 1) * 0.08);
        const arc0 = Math.min(Math.PI * 1.4, (def.arcRadians ?? Math.PI * 1.05) * (1 + (level - 1) * 0.06));
        const baseDmg = def.baseDamage * (1 + (level - 1) * knobs.levelDmgScale) * getWeaponDmgMult('crash') * accentMult;
        let range = R0;
        let arc = arc0;
        let dmg = baseDmg;
        let angle = player.facingAngle;
        if (tap) {
          angle = tap.angle;
          range = Math.max(95, Math.min(280, tap.depth));
          const ratio = range / R0;
          arc = Math.max(Math.PI * 0.45, Math.min(Math.PI * 1.65, arc0 / ratio));
          const integralMult = Math.max(0.55, Math.min(1.6, (R0 * R0 * arc0) / (range * range * arc)));
          dmg = baseDmg * integralMult * CYMBAL_TIMED_BONUS;
        }
        for (const e of enemies) {
          if (e.dead) continue;
          const dx = e.x - player.x;
          const dy = e.y - player.y;
          const dist = Math.hypot(dx, dy);
          if (dist > range + e.radius) continue;
          const diff = Math.abs(normalizeAngle(Math.atan2(dy, dx) - angle));
          if (diff <= arc * 0.55) {
            damageEnemy(e, dmg, 'crash');
            const nx = dist > 0.01 ? dx / dist : 1;
            const ny = dist > 0.01 ? dy / dist : 0;
            e.kbX += nx * 105;
            e.kbY += ny * 105;
          }
        }
        return;
      }

      // 6. CHINA
      if (id === 'china') {
        const tap = getSimulatedCymbalTap();
        const timedMult = tap ? CYMBAL_TIMED_BONUS : 1.0;
        const angle = tap ? tap.angle : player.facingAngle;
        const peakDist = tap ? tap.depth : DEFAULT_CYMBAL_DEPTH;
        const dmgMult = getWeaponDmgMult('china');
        const dmg = def.baseDamage * (1 + (level - 1) * knobs.levelDmgScale) * dmgMult * accentMult * timedMult;
        const burnDps = (def.burnDps ?? 20) * (1 + (level - 1) * 0.16) * dmgMult * accentMult * timedMult;
        const burnDuration = (def.burnDuration ?? 3.2) + (level - 1) * 0.35;
        const waveSpeed = def.waveSpeed ?? 370;
        const maxHalfWidth = ((def.waveWidth ?? 142) * (1 + (level - 1) * 0.1)) * 0.5;
        const peakTravel = Math.max(48, peakDist - 24);
        const totalTravel = peakTravel + Math.max(120, peakTravel * 0.85);
        waves.push({
          x: player.x + Math.cos(angle) * 24,
          y: player.y + Math.sin(angle) * 24,
          vx: Math.cos(angle) * waveSpeed,
          vy: Math.sin(angle) * waveSpeed,
          angle,
          traveled: 0,
          peakTravel,
          totalTravel,
          maxHalfWidth,
          halfWidth: maxHalfWidth * 0.32,
          damage: dmg,
          burnDps,
          burnDuration,
          hitSet: new Set(),
          life: totalTravel / waveSpeed
        });
        return;
      }

      // 7. SPLASH
      if (id === 'splash') {
        const tap = getSimulatedCymbalTap();
        const timedMult = tap ? CYMBAL_TIMED_BONUS : 1.0;
        let detonated = false;
        for (let i = grenades.length - 1; i >= 0; i--) {
          const g = grenades[i];
          if (g.elapsed >= g.duration * 0.5) {
            if (tap) {
              g.targetX = tap.x;
              g.targetY = tap.y;
            }
            explodeGrenade(g, accentMult * timedMult);
            grenades.splice(i, 1);
            detonated = true;
          }
        }
        if (!detonated) {
          const ang = tap ? tap.angle : player.facingAngle;
          explodeGrenade(
            {
              targetX: tap ? tap.x : player.x + Math.cos(ang) * DEFAULT_CYMBAL_DEPTH,
              targetY: tap ? tap.y : player.y + Math.sin(ang) * DEFAULT_CYMBAL_DEPTH,
              blastRadius: (def.blastRadius ?? 110) * (1 + (level - 1) * 0.1),
              damage: def.baseDamage * (1 + (level - 1) * knobs.levelDmgScale) * getWeaponDmgMult('splash')
            },
            accentMult * timedMult
          );
        }
        return;
      }

      // 8–10. TOMS
      if (id === 'hitom' || id === 'midtom' || id === 'lotom') {
        const dmgMult = getWeaponDmgMult(id);
        const dmg = def.baseDamage * (1 + (level - 1) * knobs.levelDmgScale) * dmgMult * accentMult;
        const spd = def.projectileSpeed ?? 470;
        const angle = player.facingAngle + (evt.isFill ? (Math.random() - 0.5) * 0.22 : 0);
        projectiles.push({
          kind: id,
          sourceWeapon: id,
          x: player.x + Math.cos(angle) * 20,
          y: player.y + Math.sin(angle) * 20,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          radius: id === 'lotom' ? 13 : id === 'midtom' ? 9.5 : 7.5,
          damage: dmg,
          knockback: def.knockback ?? 100,
          bouncesLeft: (def.bounces ?? 4) + (level - 1),
          canSplit: id === 'midtom',
          quakeDamage: id === 'lotom' ? (def.quakeDamage ?? 26) * (1 + (level - 1) * 0.15) * dmgMult * accentMult : undefined,
          quakeRadius: id === 'lotom' ? (def.quakeRadius ?? 82) * (1 + (level - 1) * 0.1) : undefined,
          quakeKnockback: id === 'lotom' ? (def.quakeKnockback ?? 185) : undefined,
          lastHit: null,
          hitSet: new Set(),
          life: id === 'lotom' ? 2.8 : 2.3
        });
      }
    }

    function scheduleBeatStep(step: number, bar: number, stepTime: number, stepDur: number): void {
      const onBeat = isOnBeat(step);
      if (onBeat) {
        for (const e of enemies) {
          if (e.kind === 'dasher') e.dashBoost = 1.75;
        }
      }

      // Splash 1-beat lookahead
      const lookStep = (step + 2) % STEPS_PER_BAR;
      const lookBar = step + 2 >= STEPS_PER_BAR ? (bar + 1) % BARS_PER_PHRASE : bar;
      const splashTrack = tracks.splash;
      if (splashTrack.unlocked && !splashTrack.muted && isCellActive(splashTrack.bars[lookBar][lookStep])) {
        const nextDur = getStepDuration((step + 1) % STEPS_PER_BAR);
        subQueue.push({
          fireAt: stepTime,
          step,
          bar,
          type: 'splash_lob',
          level: splashTrack.level,
          isSubBeat: false,
          isFill: false,
          isGhost: false,
          travelTime: stepDur + nextDur
        });
      }

      for (const id of WEAPON_ORDER) {
        const track = tracks[id];
        if (!track.unlocked || track.muted) continue;
        const val: CellValue = track.bars[bar][step];
        if (!isCellActive(val)) continue;
        const isFlair = isBarSpecificCell(track, bar, step);

        if (id === 'hihat') {
          if (val === 'c2') {
            subQueue.push({ fireAt: stepTime, step, bar, type: 'hihat', variant: 'closed', level: track.level, isSubBeat: false, isFill: isFlair, isGhost: false });
            subQueue.push({ fireAt: stepTime + stepDur * 0.5, step, bar, type: 'hihat', variant: 'closed', level: track.level, isSubBeat: true, isFill: isFlair, isGhost: false });
          } else {
            const v = val === 'o' ? 'open' : val === 'p' ? 'pedal' : 'closed';
            subQueue.push({ fireAt: stepTime, step, bar, type: 'hihat', variant: v, level: track.level, isSubBeat: false, isFill: isFlair, isGhost: false });
          }
          continue;
        }
        if (id === 'snare' && isRimCell(val)) {
          subQueue.push({ fireAt: stepTime, step, bar, type: 'snare', variant: 'rim', level: track.level, isSubBeat: false, isFill: isFlair || val === 'r2', isGhost: false });
          if (val === 'r2') {
            subQueue.push({ fireAt: stepTime + stepDur * 0.5, step, bar, type: 'snare', variant: 'rim', level: track.level, isSubBeat: true, isFill: true, isGhost: false });
          }
          continue;
        }
        if (id === 'ride' && isRideBellCell(val)) {
          subQueue.push({ fireAt: stepTime, step, bar, type: 'ride', variant: 'bell', level: track.level, isSubBeat: false, isFill: isFlair || val === 'b2', isGhost: false });
          if (val === 'b2') {
            subQueue.push({ fireAt: stepTime + stepDur * 0.5, step, bar, type: 'ride', variant: 'bell', level: track.level, isSubBeat: true, isFill: true, isGhost: false });
          }
          continue;
        }
        if (val === '2') {
          subQueue.push({ fireAt: stepTime, step, bar, type: id, level: track.level, isSubBeat: false, isFill: true, isGhost: false });
          subQueue.push({ fireAt: stepTime + stepDur * 0.5, step, bar, type: id, level: track.level, isSubBeat: true, isFill: true, isGhost: false });
        } else if (val === '3') {
          for (let k = 0; k < 3; k++) {
            subQueue.push({ fireAt: stepTime + (stepDur * k) / 3, step, bar, type: id, level: track.level, isSubBeat: k > 0, isFill: true, isGhost: false });
          }
        } else if (val === 'f') {
          subQueue.push({ fireAt: stepTime, step, bar, type: id, level: track.level, isSubBeat: false, isFill: isFlair, isGhost: false });
          subQueue.push({ fireAt: stepTime + 0.038, step, bar, type: id, level: track.level, isSubBeat: true, isFill: true, isGhost: true });
        } else if (val === 'g') {
          subQueue.push({ fireAt: stepTime, step, bar, type: id, level: track.level, isSubBeat: false, isFill: isFlair, isGhost: true });
        } else {
          subQueue.push({ fireAt: stepTime, step, bar, type: id, level: track.level, isSubBeat: false, isFill: isFlair, isGhost: false });
        }
      }
    }

    // --- Initial Wave 1 Enemy ---
    spawnEnemy('swarmer');

    // --- Main Simulation Loop ---
    while (elapsed < maxSec && player.hp > 0) {
      elapsed += dt;

      // Record HP checkpoints
      while (nextCpIdx < checkpoints.length && elapsed >= checkpoints[nextCpIdx]) {
        hpAt[checkpoints[nextCpIdx]] = Math.round(player.hp);
        nextCpIdx++;
      }

      // Beat scheduler
      while (nextStepTime <= elapsed) {
        const dur = getStepDuration(curStep);
        scheduleBeatStep(curStep, curBar, nextStepTime, dur);
        nextStepTime += dur;
        curStep++;
        if (curStep >= STEPS_PER_BAR) {
          curStep = 0;
          curBar = (curBar + 1) % BARS_PER_PHRASE;
        }
      }

      updateBotControl();

      // Fire due weapon events
      for (let i = subQueue.length - 1; i >= 0; i--) {
        if (subQueue[i].fireAt <= elapsed) {
          const ev = subQueue.splice(i, 1)[0];
          fireWeapon(ev);
        }
      }

      // Spawn enemies
      const mins = elapsed / 60;
      let regularCount = 0;
      for (const e of enemies) if (!e.dead && e.kind !== 'bonus') regularCount++;
      const maxRegular = Math.min(knobs.maxRegularCap, knobs.maxRegularBase + Math.floor(elapsed / 7) + bonusesKilled * 2);
      const spawnInterval = Math.max(
        knobs.spawnMinInterval,
        knobs.spawnStartInterval - mins * knobs.spawnMinSlope - bonusesKilled * knobs.spawnBonusSlope
      );
      spawnTimer -= dt;
      if (spawnTimer <= 0 && regularCount < maxRegular) {
        spawnTimer = spawnInterval;
        const batch = mins >= knobs.batch3Min ? 3 : mins >= knobs.batch2Min ? 2 : 1;
        for (let b = 0; b < batch && regularCount + b < maxRegular; b++) {
          spawnEnemy();
        }
      }

      // Bonus Orbiters
      const activeBonusCount = getActiveBonuses().length;
      if (activeBonusCount < 3) {
        bonusSpawnTimer -= dt;
        if (bonusSpawnTimer <= 0) {
          spawnEnemy('bonus', pickNextBonusRarity());
          const extra = Math.min(10.0, bonusesKilled * knobs.bonusRespawnPerBonus);
          bonusSpawnTimer =
            activeBonusCount === 0
              ? knobs.bonusRespawnEmpty + extra
              : knobs.bonusRespawnMore + extra * 1.25 + Math.min(5.0, bonusesKilled * 0.45);
        }
      }

      // Update enemies
      for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i];
        if (e.dead) {
          enemies.splice(i, 1);
          continue;
        }
        e.dashBoost = Math.max(1, e.dashBoost - dt * 3.5);
        if (e.freezeTimer > 0) e.freezeTimer -= dt;
        if (e.chillTimer > 0) {
          e.chillTimer -= dt;
          if (e.chillTimer <= 0) e.chillStacks = 0;
        }
        if (e.burnTimer > 0) {
          e.burnTimer -= dt;
          e.burnTickTimer -= dt;
          if (e.burnTickTimer <= 0) {
            e.burnTickTimer = 0.35;
            damageEnemy(e, e.burnDps * 0.35, 'china');
            if (e.dead) {
              enemies.splice(i, 1);
              continue;
            }
          }
        }

        const chillMult = e.freezeTimer > 0 ? 0.0 : e.chillTimer > 0 ? 0.44 : 1.0;

        if (e.kind === 'bonus') {
          e.expireTimer = (e.expireTimer ?? 14) - dt;
          if (e.expireTimer <= 0) {
            bonusesExpired++;
            enemies.splice(i, 1);
            if (getActiveBonuses().length === 0) bonusSpawnTimer = Math.min(bonusSpawnTimer, 3.8);
            continue;
          }
          e.orbitAngle = (e.orbitAngle ?? 0) + (e.orbitDir ?? 1) * (e.orbitSpeed ?? 0.28) * dt * chillMult;
          const targetR = e.orbitRadius ?? 205;
          const tx = player.x + Math.cos(e.orbitAngle) * targetR;
          const ty = player.y + Math.sin(e.orbitAngle) * targetR;
          const pull = Math.min(1, dt * 4.5);
          e.x += (tx - e.x) * pull + e.kbX * dt;
          e.y += (ty - e.y) * pull + e.kbY * dt;
          e.kbX *= Math.pow(0.04, dt);
          e.kbY *= Math.pow(0.04, dt);
          continue;
        }

        const dx = player.x - e.x;
        const dy = player.y - e.y;
        const dist = Math.hypot(dx, dy) || 1;
        const moveSpd = e.speed * e.dashBoost * chillMult;
        e.x += ((dx / dist) * moveSpd + e.kbX) * dt;
        e.y += ((dy / dist) * moveSpd + e.kbY) * dt;
        e.kbX *= Math.pow(0.04, dt);
        e.kbY *= Math.pow(0.04, dt);

        // Separation
        for (let j = i - 1; j >= Math.max(0, i - 12); j--) {
          const o = enemies[j];
          if (o.dead || o.kind === 'bonus') continue;
          const sdx = e.x - o.x;
          const sdy = e.y - o.y;
          const sdist = Math.hypot(sdx, sdy);
          const minD = e.radius + o.radius;
          if (sdist > 0.01 && sdist < minD) {
            const push = (minD - sdist) * 0.35;
            const nx = sdx / sdist;
            const ny = sdy / sdist;
            e.x += nx * push;
            e.y += ny * push;
            o.x -= nx * push;
            o.y -= ny * push;
          }
        }

        // Expire-on-impact damage!
        if (dist < player.radius + e.radius - 2) {
          player.hp = Math.max(0, player.hp - e.damage);
          hitsTaken++;
          if (firstHitSec < 0) firstHitSec = elapsed;
          e.dead = true;
          enemies.splice(i, 1);
          if (player.hp <= 0) {
            deathCause = e.kind;
            break;
          }
        }
      }
      if (player.hp <= 0) break;

      // Update grenades
      for (let i = grenades.length - 1; i >= 0; i--) {
        const g = grenades[i];
        g.elapsed += dt;
        const t = Math.min(1, g.elapsed / g.duration);
        g.x = g.startX + (g.targetX - g.startX) * t;
        g.y = g.startY + (g.targetY - g.startY) * t;
        if (g.elapsed >= g.duration * 1.45) {
          explodeGrenade(g, 1.0);
          grenades.splice(i, 1);
        }
      }

      // Update China waves
      for (let i = waves.length - 1; i >= 0; i--) {
        const cw = waves[i];
        const stepDist = Math.hypot(cw.vx * dt, cw.vy * dt);
        cw.x += cw.vx * dt;
        cw.y += cw.vy * dt;
        cw.traveled += stepDist;
        cw.life -= dt;
        if (cw.life <= 0) {
          waves.splice(i, 1);
          continue;
        }
        let scale: number;
        if (cw.traveled <= cw.peakTravel) {
          const p = Math.min(1, cw.traveled / Math.max(1, cw.peakTravel));
          scale = 0.32 + 0.68 * Math.sin(p * Math.PI * 0.5);
        } else {
          const p = Math.min(1, (cw.traveled - cw.peakTravel) / Math.max(1, cw.totalTravel - cw.peakTravel));
          scale = Math.max(0.24, 1 - 0.76 * p * p);
        }
        cw.halfWidth = cw.maxHalfWidth * scale;
        const perpX = -Math.sin(cw.angle);
        const perpY = Math.cos(cw.angle);
        const ax = cw.x - perpX * cw.halfWidth;
        const ay = cw.y - perpY * cw.halfWidth;
        const bx = cw.x + perpX * cw.halfWidth;
        const by = cw.y + perpY * cw.halfWidth;
        const sdx = bx - ax;
        const sdy = by - ay;
        const sL2 = sdx * sdx + sdy * sdy || 1;
        for (const e of enemies) {
          if (e.dead || cw.hitSet.has(e)) continue;
          const t = Math.max(0, Math.min(1, ((e.x - ax) * sdx + (e.y - ay) * sdy) / sL2));
          const px = ax + sdx * t;
          const py = ay + sdy * t;
          if (Math.hypot(e.x - px, e.y - py) <= e.radius + 15) {
            cw.hitSet.add(e);
            damageEnemy(e, cw.damage, 'china');
            e.burnTimer = Math.max(e.burnTimer, cw.burnDuration);
            e.burnDps = Math.max(e.burnDps, cw.burnDps);
            e.burnTickTimer = Math.min(e.burnTickTimer || 0.25, 0.25);
            e.kbX += Math.cos(cw.angle) * 65;
            e.kbY += Math.sin(cw.angle) * 65;
          }
        }
      }

      // Update suspended Hi-Hat shards
      for (let i = suspendedShards.length - 1; i >= 0; i--) {
        const sh = suspendedShards[i];
        sh.life -= dt;
        sh.r += (sh.targetR - sh.r) * Math.min(1, dt * 14);
        sh.ang += dt * 1.45;
        sh.x = player.x + Math.cos(sh.ang) * sh.r;
        sh.y = player.y + Math.sin(sh.ang) * sh.r;
        sh.tickTimer -= dt;
        if (sh.tickTimer <= 0) {
          sh.tickTimer = 0.16;
          for (const e of enemies) {
            if (e.dead) continue;
            if (Math.hypot(e.x - sh.x, e.y - sh.y) <= e.radius + 14) {
              damageEnemy(e, sh.dmg, 'hihat');
            }
          }
        }
        if (sh.life <= 0) suspendedShards.splice(i, 1);
      }

      // Update projectiles
      for (let i = projectiles.length - 1; i >= 0; i--) {
        const proj = projectiles[i];
        proj.x += proj.vx * dt;
        proj.y += proj.vy * dt;
        proj.life -= dt;

        if (
          proj.maxRange !== undefined &&
          proj.originX !== undefined &&
          proj.originY !== undefined &&
          Math.hypot(proj.x - proj.originX, proj.y - proj.originY) >= proj.maxRange
        ) {
          projectiles.splice(i, 1);
          continue;
        }
        if (proj.life <= 0) {
          projectiles.splice(i, 1);
          continue;
        }

        const isTom = proj.kind === 'hitom' || proj.kind === 'midtom' || proj.kind === 'lotom';
        let consumed = false;

        for (const e of enemies) {
          if (e.dead) continue;
          if (isTom) {
            if (proj.lastHit === e) continue;
          } else if (proj.hitSet.has(e)) {
            continue;
          }
          if (Math.hypot(e.x - proj.x, e.y - proj.y) <= e.radius + proj.radius) {
            damageEnemy(e, proj.damage, proj.sourceWeapon);
            if (isTom && proj.knockback) {
              const pSpd = Math.hypot(proj.vx, proj.vy) || 1;
              const resist = e.kind === 'bonus' ? 0.35 : e.kind === 'brute' ? 0.55 : 1.0;
              e.kbX += (proj.vx / pSpd) * proj.knockback * resist;
              e.kbY += (proj.vy / pSpd) * proj.knockback * resist;
            }
            if (proj.kind === 'ride_frost' || proj.kind === 'ride_bell') {
              e.chillTimer = WEAPON_DEFS.ride.chillDuration ?? 2.3;
              e.chillStacks = (e.chillStacks || 0) + 1;
              if (e.chillStacks >= 3) {
                e.freezeTimer = WEAPON_DEFS.ride.freezeDuration ?? 1.45;
                e.chillStacks = 0;
              }
            }
            if (isTom && (proj.bouncesLeft ?? 0) > 0) {
              proj.bouncesLeft = (proj.bouncesLeft ?? 1) - 1;
              proj.lastHit = e;
              proj.hitSet.add(e);
              if (proj.kind === 'lotom') {
                const qRad = proj.quakeRadius ?? 82;
                const qDmg = proj.quakeDamage ?? 26;
                for (const o of enemies) {
                  if (o.dead || o === e) continue;
                  const qdx = o.x - e.x;
                  const qdy = o.y - e.y;
                  const qd = Math.hypot(qdx, qdy);
                  if (qd <= qRad + o.radius) {
                    damageEnemy(o, qDmg, 'lotom');
                    const qR = o.kind === 'bonus' ? 0.35 : o.kind === 'brute' ? 0.55 : 1.0;
                    o.kbX += (qdx / (qd || 1)) * (proj.quakeKnockback ?? 185) * qR;
                    o.kbY += (qdy / (qd || 1)) * (proj.quakeKnockback ?? 185) * qR;
                  }
                }
              }
              if (proj.kind === 'midtom' && proj.canSplit) {
                proj.canSplit = false;
                const targs = getNearestEnemies(2, e.x, e.y, new Set([e]), 440);
                const spd = Math.hypot(proj.vx, proj.vy) * 1.04;
                if (targs[0]) {
                  const a1 = Math.atan2(targs[0].y - proj.y, targs[0].x - proj.x);
                  proj.vx = Math.cos(a1) * spd;
                  proj.vy = Math.sin(a1) * spd;
                  proj.life = Math.max(proj.life, 1.05);
                } else {
                  consumed = true;
                }
                const splitT = targs[1] ?? targs[0];
                if (splitT) {
                  const baseAng = Math.atan2(splitT.y - proj.y, splitT.x - proj.x);
                  const a2 = targs[1] ? baseAng : baseAng + 0.45;
                  projectiles.push({
                    kind: 'midtom',
                    sourceWeapon: 'midtom',
                    x: proj.x,
                    y: proj.y,
                    vx: Math.cos(a2) * spd,
                    vy: Math.sin(a2) * spd,
                    radius: 7.5,
                    damage: proj.damage * 0.85,
                    knockback: (proj.knockback ?? 115) * 0.75,
                    bouncesLeft: Math.max(1, proj.bouncesLeft),
                    canSplit: false,
                    lastHit: e,
                    hitSet: new Set([e]),
                    life: 1.05
                  });
                }
                break;
              }
              const nextT = getNearestEnemies(1, e.x, e.y, new Set([e]), 440)[0];
              if (nextT) {
                const spd = Math.hypot(proj.vx, proj.vy) * 1.04;
                const ang = Math.atan2(nextT.y - proj.y, nextT.x - proj.x);
                proj.vx = Math.cos(ang) * spd;
                proj.vy = Math.sin(ang) * spd;
                proj.life = Math.max(proj.life, 0.95);
              } else {
                consumed = true;
              }
              break;
            } else {
              proj.hitSet.add(e);
              if (proj.pierce !== Infinity) {
                if ((proj.pierce ?? 0) > 0) {
                  proj.pierce = (proj.pierce ?? 1) - 1;
                } else {
                  consumed = true;
                  break;
                }
              }
            }
          }
        }
        if (consumed) projectiles.splice(i, 1);
      }
    }

    for (const cp of checkpoints) {
      if (hpAt[cp] === undefined) hpAt[cp] = 0;
    }

    return {
      survivedSec: elapsed,
      survivedFull: player.hp > 0,
      firstHitSec: firstHitSec < 0 ? elapsed : firstHitSec,
      kills,
      bonusesSpawned,
      bonusesKilled,
      bonusesExpired,
      hitsTaken,
      deathCause,
      hpAt,
      damageByWeapon,
      starterWeapons,
      finalBpm: bpm,
      cymbalTapsHit,
      cymbalShotsTotal
    };
  });
}

// ============================================================================
// 5. AGGREGATION & DIAGNOSTIC REPORTING
// ============================================================================
export interface ArchetypeSummary {
  archetype: string;
  p10: number;
  median: number;
  mean: number;
  p90: number;
  pctReach3m: number;
  pctReach5m: number;
  meanFirstHit: number;
  meanBonusesKilled: number;
  bonusCatchRate: number;
  hpCurve: Record<number, number>;
  deathBreakdown: Record<string, number>;
}

function percentile(sorted: number[], p: number): number {
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor(sorted.length * p)));
  return sorted[idx];
}

export function evaluateArchetype(
  knobs: BalanceKnobs,
  policy: AgentPolicy,
  runs = 40,
  maxSec = 360,
  baseSeed = 1000
): ArchetypeSummary {
  const results: RunStats[] = [];
  for (let i = 0; i < runs; i++) {
    results.push(simulateRun(knobs, policy, baseSeed + i * 37, maxSec));
  }
  const times = results.map((r) => r.survivedSec).sort((a, b) => a - b);
  const mean = times.reduce((a, b) => a + b, 0) / times.length;
  const meanFirstHit = results.reduce((a, b) => a + b.firstHitSec, 0) / results.length;
  const totalBSpawned = results.reduce((a, b) => a + b.bonusesSpawned, 0);
  const totalBKilled = results.reduce((a, b) => a + b.bonusesKilled, 0);
  const hpCurve: Record<number, number> = {};
  for (const cp of [30, 60, 120, 180, 240, 300]) {
    hpCurve[cp] = Math.round(results.reduce((a, r) => a + (r.hpAt[cp] ?? 0), 0) / results.length);
  }
  const deathBreakdown: Record<string, number> = { swarmer: 0, dasher: 0, brute: 0, alive: 0 };
  for (const r of results) deathBreakdown[r.deathCause] = (deathBreakdown[r.deathCause] ?? 0) + 1;

  return {
    archetype: policy.name,
    p10: percentile(times, 0.1),
    median: percentile(times, 0.5),
    mean,
    p90: percentile(times, 0.9),
    pctReach3m: (results.filter((r) => r.survivedSec >= 180).length / results.length) * 100,
    pctReach5m: (results.filter((r) => r.survivedSec >= 300).length / results.length) * 100,
    meanFirstHit,
    meanBonusesKilled: totalBKilled / results.length,
    bonusCatchRate: totalBSpawned > 0 ? (totalBKilled / totalBSpawned) * 100 : 0,
    hpCurve,
    deathBreakdown
  };
}

function printSummaryTable(title: string, summaries: ArchetypeSummary[]): void {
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

// Starter weapon power audit (which starter roll combos are OP vs weak?)
export function auditStarterWeapons(knobs: BalanceKnobs, policy: AgentPolicy, runsPerStarter = 25): void {
  const starters: Array<{ label: string; combo: [WeaponId, WeaponId, WeaponId] }> = [
    { label: 'Snare + Kick + HiHat', combo: ['snare', 'kick', 'hihat'] },
    { label: 'Snare + HiHat + Ride', combo: ['snare', 'hihat', 'ride'] },
    { label: 'Snare + Kick + Crash', combo: ['snare', 'kick', 'crash'] },
    { label: 'Ride + Kick + HiHat', combo: ['ride', 'kick', 'hihat'] },
    { label: 'HiTom + Kick + HiHat', combo: ['hitom', 'kick', 'hihat'] },
    { label: 'HiTom + Snare + China', combo: ['hitom', 'snare', 'china'] },
    { label: 'Ride + Snare + Splash', combo: ['ride', 'snare', 'splash'] }
  ];
  console.log(`\n--- Starter Kit Parity Audit (${policy.name}) ---`);
  for (const st of starters) {
    const times: number[] = [];
    let bCatch = 0;
    let bSpawn = 0;
    for (let i = 0; i < runsPerStarter; i++) {
      const r = simulateRun(knobs, policy, 5000 + i * 29, 360, st.combo);
      times.push(r.survivedSec);
      bCatch += r.bonusesKilled;
      bSpawn += r.bonusesSpawned;
    }
    times.sort((a, b) => a - b);
    const med = percentile(times, 0.5);
    const avg = times.reduce((a, b) => a + b, 0) / times.length;
    console.log(
      `  ${st.label.padEnd(24)} -> med=${Math.round(med).toString().padStart(3)}s  mean=${Math.round(avg).toString().padStart(3)}s  catch=${Math.round((bCatch / Math.max(1, bSpawn)) * 100)}%`
    );
  }
}

// ============================================================================
// 6. LIGHT EVOLUTIONARY / RL POLICY LEARNER (Finds true skill ceiling!)
// ============================================================================
export function trainEvolutionaryBot(knobs: BalanceKnobs, _canMove = false, generations = 10, popSize = 14): AgentPolicy {
  let best: AgentPolicy = {
    ...ARCHETYPES.skilled,
    cymbalTapProb: 0.9,
    name: 'RL Master (Still)'
  };

  function evalPolicy(p: AgentPolicy, seedBase: number): number {
    let total = 0;
    const n = 10;
    for (let i = 0; i < n; i++) {
      const r = simulateRun(knobs, p, seedBase + i * 41, 360);
      total += r.survivedSec + r.bonusesKilled * 4 + (r.survivedFull ? 40 : 0);
    }
    return total / n;
  }

  let bestScore = evalPolicy(best, 9000);
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

  for (let gen = 0; gen < generations; gen++) {
    const scale = 0.45 * Math.pow(0.84, gen);
    let genBest = best;
    let genBestScore = bestScore;

    for (let k = 0; k < popSize; k++) {
      const rng = mulberry32(70000 + gen * 100 + k);
      const jitter = (v: number, lo: number, hi: number, span: number) =>
        clamp(v + (rng() * 2 - 1) * span * scale, lo, hi);

      const cand: AgentPolicy = {
        ...best,
        orbiterFocusRadius: jitter(best.orbiterFocusRadius, 55, 220, 80),
        orbiterPriority: jitter(best.orbiterPriority, 0.3, 1.0, 0.4),
        threatBruteWeight: jitter(best.threatBruteWeight, 0.8, 3.0, 1.0),
        kickRearFlip: jitter(best.kickRearFlip, 0.0, 1.0, 0.5),
        wDamageCard: jitter(best.wDamageCard, 0.2, 3.5, 1.2),
        wNewWeapon: jitter(best.wNewWeapon, 0.2, 3.5, 1.2),
        wExtraNotes: jitter(best.wExtraNotes, 0.2, 3.5, 1.2),
        wBpmBoost: jitter(best.wBpmBoost, 0.2, 3.5, 1.2),
        wKickCard: jitter(best.wKickCard, 0.1, 3.0, 1.0),
        wCymbalCard: jitter(best.wCymbalCard, 0.2, 3.5, 1.2),
        wTomCard: jitter(best.wTomCard, 0.2, 3.5, 1.2),
        wSnareCard: jitter(best.wSnareCard, 0.2, 3.5, 1.2),
        wHiHatCard: jitter(best.wHiHatCard, 0.2, 3.5, 1.2)
      };

      const sc = evalPolicy(cand, 9000 + gen * 13);
      if (sc > genBestScore) {
        genBestScore = sc;
        genBest = cand;
      }
    }
    best = genBest;
    bestScore = genBestScore;
  }
  return best;
}

// ============================================================================
// 7. CLI ENTRYPOINT (only runs when explicitly invoked with 'baseline')
// ============================================================================
const mode = process.argv[2];
if (mode === 'baseline' || mode === 'quick') {
  const t0 = performance.now();
  const baseline = createBaselineKnobs();
  const summaries = [
    evaluateArchetype(baseline, ARCHETYPES.novice, 40, 360),
    evaluateArchetype(baseline, ARCHETYPES.casual, 40, 360),
    evaluateArchetype(baseline, ARCHETYPES.average, 40, 360),
    evaluateArchetype(baseline, ARCHETYPES.skilled, 40, 360)
  ];
  printSummaryTable(mode === 'quick' ? 'STATIONARY LIVE VERIFICATION (40 RUNS/TIER)' : 'STATIONARY BASELINE (360s CAP)', summaries);
  auditStarterWeapons(baseline, ARCHETYPES.average, 25);

  if (mode === 'baseline') {
    console.log('\nTraining Stationary RL Master bot to check skill ceiling...');
    const rlStill = trainEvolutionaryBot(baseline, false, 6, 10);
    const rlSummaries = [evaluateArchetype(baseline, rlStill, 30, 360)];
    printSummaryTable('STATIONARY RL MASTER CEILING', rlSummaries);
    console.log(
      `Learned Stationary Policy Weights: dmg=${rlStill.wDamageCard.toFixed(2)}, newWpn=${rlStill.wNewWeapon.toFixed(2)}, notes=${rlStill.wExtraNotes.toFixed(2)}, bpm=${rlStill.wBpmBoost.toFixed(2)}, snare=${rlStill.wSnareCard.toFixed(2)}, cym=${rlStill.wCymbalCard.toFixed(2)}, tom=${rlStill.wTomCard.toFixed(2)}, hat=${rlStill.wHiHatCard.toFixed(2)}, kick=${rlStill.wKickCard.toFixed(2)}`
    );
  }
  console.log(`\nCompleted in ${((performance.now() - t0) / 1000).toFixed(2)}s`);
}
