// Shared strict TypeScript domain types for DrumShot

export type WeaponId =
  | 'kick'
  | 'snare'
  | 'hihat'
  | 'ride'
  | 'crash'
  | 'china'
  | 'splash'
  | 'hitom'
  | 'midtom'
  | 'lotom';

export type InstrumentAudioType = WeaponId | 'rim' | 'splash_lob';
export type DrumVariant = 'closed' | 'open' | 'pedal' | 'choke' | 'rim' | 'ghost' | 'bell' | null;

export type FeelId = 'rock' | 'funk' | 'swing';
export type Bar4FillId = 'none' | 'toms' | 'snare' | 'linear' | 'flam' | 'cymbal' | 'double';
export type EditScope = 'all' | 'bar';
export type BrushValue = '1' | '2' | '3' | 'f' | 'g' | 'r';

export type StandardCell = null | '1' | '2' | '3' | 'f' | 'g' | '1g';
export type SnareCell = StandardCell | 'r' | 'r2';
export type RideCell = StandardCell | 'b' | 'b2';
export type HiHatCell = null | 'c' | 'c2' | 'o' | 'p';
export type CellValue = StandardCell | SnareCell | RideCell | HiHatCell;

export type BonusCategoryId = 'snare' | 'kick' | 'hihat' | 'cymbals' | 'toms' | 'groove';
export type RarityId = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
export type GrooveCategoryId = 'rock' | 'funk' | 'club' | 'jazz' | 'hiphop' | 'master';
export type GamePhase = 'title' | 'starter' | 'playing' | 'paused' | 'bonus' | 'gameover';
export type HomeTabId = 'play' | 'achievements';

export interface FeelPreset {
  id: FeelId;
  name: string;
  shortName: string;
  swing: number;
  desc: string;
}

export interface ScheduledHit {
  type: InstrumentAudioType;
  vel?: number;
  level?: number;
  variant?: DrumVariant;
  offsetSec?: number;
  silent?: boolean;
  isSubBeat?: boolean;
  subIndex?: number;
  subCount?: number;
  isFill?: boolean;
  isGhost?: boolean;
  travelTime?: number;
}

export interface LegacyScheduleResult {
  main?: ScheduledHit[];
  sub?: ScheduledHit[];
}

export interface AudioStepEvent {
  step: number;
  bar: number;
  time: number;
  stepDur: number;
  triggers: ScheduledHit[];
  isSubBeat: boolean;
  subIndex: number;
  subCount: number;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  shortName: string;
  mobileName: string;
  color: string;
  role: string;
  description: string;
  unlockSteps: number[];
  everyBar: number;
  baseDamage: number;
  quadState?: boolean;
  baseRadius?: number;
  knockback?: number;
  projectileSpeed?: number;
  pierce?: number;
  ghostDamage?: number;
  ghostRadius?: number;
  ghostSpeed?: number;
  ghostPierce?: number;
  rimPelletCount?: number;
  rimPelletDamage?: number;
  rimSpeed?: number;
  rimSpread?: number;
  rimLife?: number;
  shardCount?: number;
  openShardCount?: number;
  openRadius?: number;
  clampRadius?: number;
  clampDamage?: number;
  clampRootDuration?: number;
  dartCount?: number;
  bowSpread?: number;
  bellSpread?: number;
  bellSpeed?: number;
  bellDamageMult?: number;
  chillDuration?: number;
  freezeDuration?: number;
  baseRange?: number;
  arcRadians?: number;
  burnDps?: number;
  burnDuration?: number;
  waveSpeed?: number;
  waveWidth?: number;
  waveLife?: number;
  blastRadius?: number;
  throwRange?: number;
  bounces?: number;
  quakeDamage?: number;
  quakeRadius?: number;
  quakeKnockback?: number;
}

export interface TrackState {
  id: WeaponId;
  unlocked: boolean;
  muted: boolean;
  level: number;
  damageBonus: number;
  rimUnlocked: boolean;
  bars: CellValue[][];
}

export type TrackMap = Record<WeaponId, TrackState>;

export interface RarityDef {
  id: RarityId;
  rank: number;
  label: string;
  shortLabel: string;
  color: string;
  hpMult: number;
  dmgBoost: number;
}

export interface BonusCategoryDef {
  id: BonusCategoryId;
  label: string;
  name: string;
  color: string;
}

export interface GrooveState {
  tracks: TrackMap;
  swing: number;
  bpm: number;
}

export interface GrooveCategoryDef {
  id: GrooveCategoryId;
  label: string;
  color: string;
}

export interface GrooveDefinition {
  id: string;
  category: GrooveCategoryId;
  name: string;
  theme: FeelId;
  priority: number;
  recipe: string;
  check: (state: GrooveState) => boolean;
}

export interface EmergentGrooveLabel {
  label: string;
  theme: FeelId;
}

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  speed: number;
  hp: number;
  maxHp: number;
  invulnTimer: number;
  hitFlash: number;
  facingAngle: number;
  globalDamageMult: number;
}

export interface CareerStats {
  runsPlayed: number;
  bestTimeSec: number;
  bestKills: number;
}

export interface UpgradeContext {
  tracks: TrackMap;
  bpm: number;
  player: PlayerState;
  swing: number;
  feel: FeelId;
  activeBar4Fill: Bar4FillId;
  bonusesWon: number;
  bonusRarity?: RarityId | null;
}

export interface UpgradeGameBridge {
  tracks: TrackMap;
  bpm: number;
  player: PlayerState;
  setBpm(newBpm: number): void;
  setSwingAmount(amount: number): void;
  applyBar4Fill(fillId: Bar4FillId): void;
}

export interface UpgradeCard {
  id: string;
  group: string;
  rarity: RarityId;
  priority?: number;
  weapon: WeaponId | null;
  color: string;
  badge: string;
  title: string;
  subtitle: string;
  description: string;
  previewSteps?: number[];
  previewCells?: Record<number, CellValue>;
  previewBarLabel?: string;
  requiresStepPick?: boolean;
  allowToggleAny?: boolean;
  apply?: (game: UpgradeGameBridge) => void;
  applyAtStep?: (game: UpgradeGameBridge, stepIndex: number) => void;
}
