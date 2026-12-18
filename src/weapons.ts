// 10-Piece Distinctive Drum Kit mapped to 4/4 Meter (1 & 2 & 3 & 4 &) + 4-Bar Phrase Flairs

import { BARS_PER_PHRASE, STEPS_PER_BAR } from './audio';
import type {
  BonusCategoryDef,
  BonusCategoryId,
  CellValue,
  EmergentGrooveLabel,
  GrooveState,
  TrackMap,
  TrackState,
  WeaponDef,
  WeaponId
} from './types';

export const WEAPON_ORDER: readonly WeaponId[] = [
  'kick',
  'snare',
  'hihat',
  'ride',
  'crash',
  'china',
  'splash',
  'hitom',
  'midtom',
  'lotom'
];

export const FULL_STEP_NAMES = ['1', '1-&', '2', '2-&', '3', '3-&', '4', '4-&'] as const;

export const WEAPON_DEFS: Record<WeaponId, WeaponDef> = {
  kick: {
    id: 'kick',
    name: 'Bass Kick',
    shortName: 'KICK',
    mobileName: 'KCK',
    color: '#ff5a36',
    role: 'Light Rear Cushion (0 DMG)',
    description:
      'Pure 0-damage rear bass cushion: modest pushback in the back 60°, half pushback on the flanking 60° rear wings, and strictly 0 pushback in front.',
    unlockSteps: [0],
    everyBar: 1,
    baseDamage: 0,
    baseRadius: 136,
    knockback: 96
  },
  snare: {
    id: 'snare',
    name: 'Snare (Bolt · Ghost · Rimshot)',
    shortName: 'SNARE',
    mobileName: 'SNR',
    color: '#00e5ff',
    role: 'Directed Bolt · Wide Ghost Pulse · Rimshot Shrapnel',
    description:
      'Snare (1×): piercing cyan bolt. Ghost (g): wider, softer lower-damage pulse orb. Rimshot (◆): shattered snare bolt bursting into a tight cyan-white shrapnel spray!',
    unlockSteps: [2, 6],
    everyBar: 1,
    baseDamage: 35,
    projectileSpeed: 660,
    pierce: Infinity,
    ghostDamage: 15,
    ghostRadius: 13.5,
    ghostSpeed: 430,
    ghostPierce: Infinity,
    rimPelletCount: 5,
    rimPelletDamage: 12,
    rimSpeed: 760,
    rimSpread: 0.24,
    rimLife: 0.78
  },
  hihat: {
    id: 'hihat',
    name: 'Hi-Hat (Ring · Diffuse · Clamp)',
    shortName: 'HI-HAT',
    mobileName: 'HAT',
    color: '#7efce0',
    quadState: true,
    role: 'Short-Range Ring · 0 Pushback · Quick Root',
    description:
      'All constrained to your inner Hi-Hat ring (0 pushback): Open (○) emanates 360° diffuse shrapnel out to the ring; Clamp (✕) pops shrapnel inward into a snapping ring line with a quick freeze/root; Closed (·) snaps the concentrated bracketing ring + short-range shrapnel.',
    unlockSteps: [0, 2, 4, 6],
    everyBar: 1,
    baseDamage: 9,
    shardCount: 4,
    openShardCount: 12,
    openRadius: 130,
    clampRadius: 132,
    clampDamage: 24,
    clampRootDuration: 0.5,
    projectileSpeed: 490
  },
  ride: {
    id: 'ride',
    name: 'Ride Cymbal (Bow · Bell)',
    shortName: 'RIDE',
    mobileName: 'RDE',
    color: '#7be8ff',
    role: 'Wide Frost Bow · Tight Focus Bell',
    description:
      'Bow (·): wide icy crystal fan that chills whole crowds. Bell (▲): tight, focused crystal lance cluster that converges to rapidly Freeze priority targets!',
    unlockSteps: [0, 2, 4, 6],
    everyBar: 1,
    baseDamage: 16,
    projectileSpeed: 520,
    dartCount: 3,
    bowSpread: 0.3,
    bellSpread: 0.065,
    bellSpeed: 650,
    bellDamageMult: 1.18,
    chillDuration: 2.3,
    freezeDuration: 1.45
  },
  crash: {
    id: 'crash',
    name: 'Crash Cleave',
    shortName: 'CRASH',
    mobileName: 'CRS',
    color: '#ffd13b',
    role: 'Wide Melee Cleave',
    description: 'Massive sweeping golden cymbal cleave slashing a wide arc right in front of you.',
    unlockSteps: [0],
    everyBar: 2,
    baseDamage: 74,
    baseRange: 165,
    arcRadians: Math.PI * 1.05
  },
  china: {
    id: 'china',
    name: 'China Cymbal',
    shortName: 'CHINA',
    mobileName: 'CHN',
    color: '#ff6e24',
    role: 'Depth-Peaking Flame Arc (Burn)',
    description:
      'Launches a roaring flame arc that swells to maximum width right at your aim reticle depth, then recedes while igniting crowds with Burn DoT!',
    unlockSteps: [4],
    everyBar: 2,
    baseDamage: 32,
    burnDps: 22,
    burnDuration: 3.2,
    waveSpeed: 370,
    waveWidth: 142,
    waveLife: 1.15
  },
  splash: {
    id: 'splash',
    name: 'Splash Grenade',
    shortName: 'SPLASH',
    mobileName: 'SPL',
    color: '#ff66cc',
    role: '1-Beat Aim-Depth Grenade',
    description:
      'Lobbed 1 beat early straight to your aim reticle depth — DETONATES in a huge AoE blast on the exact Splash beat!',
    unlockSteps: [3, 7],
    everyBar: 1,
    baseDamage: 58,
    blastRadius: 112,
    throwRange: 175
  },
  hitom: {
    id: 'hitom',
    name: 'High Tom',
    shortName: 'HI-TOM',
    mobileName: 'HTM',
    color: '#c06cff',
    role: 'Ultra-Fast Pinball Ricochet',
    description: 'Lightning-fast high-tom orb that pinballs rapidly across up to 7 enemies with minimal knockback.',
    unlockSteps: [5],
    everyBar: 1,
    baseDamage: 26,
    projectileSpeed: 690,
    bounces: 7,
    knockback: 32
  },
  midtom: {
    id: 'midtom',
    name: 'Mid Tom',
    shortName: 'MID-TOM',
    mobileName: 'MTM',
    color: '#eb6bff',
    role: 'Splitting Ricochet Orb',
    description: 'Medium-speed mid-tom orb with solid shove that SPLITS into 2 bouncing orbs on its first hit!',
    unlockSteps: [3, 7],
    everyBar: 1,
    baseDamage: 28,
    projectileSpeed: 470,
    bounces: 4,
    knockback: 115
  },
  lotom: {
    id: 'lotom',
    name: 'Floor Tom',
    shortName: 'LO-TOM',
    mobileName: 'LTM',
    color: '#ff9640',
    role: 'Slow Heavy Pushback Cannonball',
    description: 'Slow, massive booming floor-tom orb that blasts packs backward with heavy quake shoves on EVERY bounce!',
    unlockSteps: [7],
    everyBar: 1,
    baseDamage: 46,
    quakeDamage: 26,
    quakeRadius: 82,
    projectileSpeed: 295,
    bounces: 3,
    knockback: 265,
    quakeKnockback: 185
  }
};

export const BONUS_CATEGORIES: Record<BonusCategoryId, BonusCategoryDef> = {
  snare: { id: 'snare', label: '★ SNARE', name: 'Snare & Rimshot', color: '#00e5ff' },
  kick: { id: 'kick', label: '★ KICK', name: 'Bass Kick', color: '#ff5a36' },
  hihat: { id: 'hihat', label: '★ HI-HAT', name: 'Hi-Hat', color: '#7efce0' },
  cymbals: { id: 'cymbals', label: '★ CYMBAL', name: 'Cymbals (Ride/China/Crash/Splash)', color: '#ffd13b' },
  toms: { id: 'toms', label: '★ TOMS', name: 'Tom Trio', color: '#c06cff' },
  groove: { id: 'groove', label: '★ GROOVE', name: 'Tempo, Swing & Sculpt', color: '#ff4fd8' }
};

export function createEmptyBars(): CellValue[][] {
  return Array.from({ length: BARS_PER_PHRASE }, () => new Array<CellValue>(STEPS_PER_BAR).fill(null));
}

export function isRimCell(val: CellValue | undefined): boolean {
  return val === 'r' || val === 'r2';
}

export function isRideBellCell(val: CellValue | undefined): boolean {
  return val === 'b' || val === 'b2';
}

export function hasSnareRimshot(snareTrack: TrackState | undefined): boolean {
  if (!snareTrack || !snareTrack.unlocked) return false;
  if (snareTrack.rimUnlocked) return true;
  for (let b = 0; b < BARS_PER_PHRASE; b++) {
    for (let s = 0; s < STEPS_PER_BAR; s++) {
      if (isRimCell(snareTrack.bars[b][s])) return true;
    }
  }
  return false;
}

export function setTrackCell(
  track: TrackState,
  step: number,
  val: CellValue,
  barIndices: readonly number[] = [0, 1, 2, 3]
): void {
  for (const b of barIndices) {
    if (track.bars[b]) track.bars[b][step] = val;
  }
}

export function isCellActive(val: CellValue | undefined): boolean {
  return val !== null && val !== undefined;
}

export function isBarSpecificCell(track: TrackState, bar: number, step: number): boolean {
  const val = track.bars[bar]?.[step];
  if (!isCellActive(val)) return false;
  for (let b = 0; b < BARS_PER_PHRASE; b++) {
    if (track.bars[b][step] !== val) return true;
  }
  return false;
}

export function createInitialLoadout(): TrackMap {
  const tracks = {} as TrackMap;
  for (const id of WEAPON_ORDER) {
    const bars = createEmptyBars();
    const unlocked = id === 'snare';
    if (unlocked) {
      for (let b = 0; b < BARS_PER_PHRASE; b++) {
        bars[b][0] = '1';
      }
    }
    tracks[id] = {
      id,
      unlocked,
      muted: false,
      level: 1,
      rimUnlocked: false,
      bars
    };
  }
  return tracks;
}

export function detectEmergentGroove(state: GrooveState): EmergentGrooveLabel {
  const { tracks, swing, bpm } = state;
  const k = tracks.kick.unlocked ? tracks.kick.bars[0] : [];
  const s = tracks.snare.unlocked ? tracks.snare.bars[0] : [];
  const h = tracks.hihat.unlocked ? tracks.hihat.bars[0] : [];
  const r = tracks.ride.unlocked ? tracks.ride.bars[0] : [];

  const unlockedCount = WEAPON_ORDER.filter((id) => tracks[id].unlocked).length;
  const kickCount = k.filter(isCellActive).length;
  const snareCount = s.filter(isCellActive).length;
  const hasBackbeat = isCellActive(s[2]) && isCellActive(s[6]);
  const hasHalfTime = isCellActive(s[4]) && !isCellActive(s[2]) && !isCellActive(s[6]);
  const hasFourOnFloor = isCellActive(k[0]) && isCellActive(k[2]) && isCellActive(k[4]) && isCellActive(k[6]);
  const hasOffbeatHats =
    isCellActive(h[1]) && isCellActive(h[3]) && isCellActive(h[5]) && isCellActive(h[7]) && !isCellActive(h[0]);
  const hasOpenOffbeatHats = h[1] === 'o' || h[3] === 'o' || h[5] === 'o' || h[7] === 'o';
  const hasPedalHats = h.includes('p');
  const hasGhostSnares = s.some((v) => v === 'g' || v === '1g');
  const hasSwingRide =
    isCellActive(r[0]) &&
    isCellActive(r[2]) &&
    isCellActive(r[3]) &&
    isCellActive(r[4]) &&
    isCellActive(r[6]) &&
    isCellActive(r[7]);
  const hasSyncKick = isCellActive(k[1]) || isCellActive(k[3]) || isCellActive(k[5]) || isCellActive(k[7]);

  if (unlockedCount === 1 && snareCount <= 1) return { label: 'SNARE PULSE', theme: 'funk' };
  if (unlockedCount === 1 && hasBackbeat) return { label: 'BACKBEAT', theme: 'rock' };
  if (unlockedCount === 1 && hasHalfTime) return { label: 'HALF-TIME', theme: 'swing' };
  if (unlockedCount === 1) return { label: 'SNARE CADENCE', theme: 'funk' };
  if (kickCount === 4 && !hasBackbeat && !tracks.hihat.unlocked) return { label: '4-ON-THE-FLOOR', theme: 'funk' };

  if (swing >= 0.45 && (hasSwingRide || tracks.ride.unlocked || hasPedalHats)) {
    return { label: 'JAZZ SWING', theme: 'swing' };
  }
  if (swing >= 0.45) return { label: 'SWING SHUFFLE', theme: 'swing' };
  if (hasFourOnFloor && (hasOffbeatHats || hasOpenOffbeatHats)) return { label: 'HOUSE / DISCO', theme: 'funk' };
  if (hasHalfTime && hasSyncKick) return { label: 'BOOM-BAP', theme: 'swing' };
  if (hasHalfTime) return { label: 'HALF-TIME', theme: 'swing' };
  if (hasGhostSnares || (swing >= 0.18 && hasSyncKick)) return { label: 'FUNK POCKET', theme: 'funk' };
  if (hasFourOnFloor && hasBackbeat) return { label: 'DANCE / PUNK', theme: 'rock' };
  if (hasBackbeat && bpm >= 134) return { label: 'PUNK ROCK', theme: 'rock' };
  if (hasBackbeat && (isCellActive(k[5]) || tracks.hihat.unlocked)) return { label: 'ROCK & ROLL', theme: 'rock' };
  if (hasBackbeat) return { label: 'BACKBEAT', theme: 'rock' };
  if (hasSyncKick && hasSnareRimshot(tracks.snare)) return { label: 'DUB / BREAK', theme: 'funk' };
  return { label: 'CUSTOM GROOVE', theme: 'funk' };
}

export function isOnBeat(stepIndex: number): boolean {
  return stepIndex % 2 === 0;
}

export function isOffbeat(stepIndex: number): boolean {
  return stepIndex % 2 === 1;
}

export function formatStepNames(indices: number[]): string {
  return indices.map((i) => FULL_STEP_NAMES[i]).join(', ');
}
