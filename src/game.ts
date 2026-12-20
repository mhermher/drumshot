// DrumShot — Strict TypeScript Game Engine + lit-html UI + 4/4 Web Audio Sequencer

import { BARS_PER_PHRASE, BeatAudioEngine, FEEL_PRESETS, STEPS_PER_BAR } from './audio';
import { DISCOGRAPHY, evaluateGrooves, loadDiscoveredGrooves, saveDiscoveredGrooves } from './discography';
import type {
  AudioStepEvent,
  Bar4FillId,
  BrushValue,
  CareerStats,
  CellValue,
  EditScope,
  FeelId,
  GamePhase,
  GrooveState,
  HomeTabId,
  InstrumentAudioType,
  PlayerState,
  RarityId,
  ScheduledHit,
  TrackMap,
  UpgradeCard,
  UpgradeGameBridge,
  WeaponId
} from './types';
import {
  BRUSH_LABELS,
  mountAppShell,
  renderDiscographyModal,
  renderGameOverModal,
  renderHomeHub,
  renderHudBonusStatus,
  renderPauseModal,
  renderSequencerGrid,
  renderUpgradeModal
} from './ui/templates';
import { applyBar4FillPreset, generateStarterDraftChoices, generateUpgradeChoices } from './upgrades';
import {
  RARITY_TIERS,
  WEAPON_DEFS,
  WEAPON_ORDER,
  createInitialLoadout,
  detectEmergentGroove,
  isBarSpecificCell,
  isCellActive,
  isOnBeat,
  isRideBellCell,
  isRimCell,
  setTrackCell
} from './weapons';

const DEFAULT_CYMBAL_DEPTH = 165;
const CYMBAL_TAP_EARLY_MS = 165;
const CYMBAL_TAP_LATE_MS = 145;
const CYMBAL_TIMED_BONUS = 1.25;

const FEEL_CYCLE: readonly FeelId[] = ['rock', 'funk', 'swing'];
const FILL_CYCLE: readonly Bar4FillId[] = ['none', 'toms', 'snare', 'linear', 'flam', 'cymbal', 'double'];
const FILL_LABELS: Record<Bar4FillId, string> = {
  none: 'OFF',
  toms: '3-TOMS',
  snare: 'SNARE ROLL',
  linear: 'LINEAR CHOP',
  flam: 'FLAM BREAK',
  cymbal: 'CYMBAL DROP',
  double: 'METAL GALLOP'
};
const BRUSH_CYCLE: readonly BrushValue[] = ['1', '2', '3', 'f', 'g', 'r'];

type EnemyKind = 'swarmer' | 'brute' | 'dasher' | 'bonus';
type ProjectileKind =
  | 'snare'
  | 'snare_ghost'
  | 'snare_rim_shard'
  | 'hat_shard'
  | 'ride_frost'
  | 'ride_bell'
  | 'hitom'
  | 'midtom'
  | 'lotom';

interface Enemy {
  kind: EnemyKind;
  bonusRarity: RarityId | null;
  bonusLabel: string;
  x: number;
  y: number;
  kbX: number;
  kbY: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  color: string;
  hitFlash: number;
  dashBoost: number;
  chillTimer: number;
  chillStacks: number;
  freezeTimer: number;
  rootTimer: number;
  burnTimer: number;
  burnDps: number;
  burnTickTimer: number;
  spin: number;
  dead: boolean;
  orbitRadius?: number;
  orbitAngle?: number;
  orbitDir?: number;
  orbitSpeed?: number;
  expireTimer?: number;
  maxExpireTimer?: number;
}

interface Projectile {
  kind: ProjectileKind;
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
  lastHit?: Enemy | null;
  hitSet: Set<Enemy>;
  color: string;
  life: number;
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  alpha: number;
  baseAlpha?: number;
  thick: boolean;
  rearAngle?: number;
}

interface SlashVfx {
  x: number;
  y: number;
  angle: number;
  arc: number;
  range: number;
  color: string;
  life: number;
  maxLife: number;
}

interface CrescentWave {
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
  bloom: number;
  damage: number;
  burnDps: number;
  burnDuration: number;
  color: string;
  hitSet: Set<Enemy>;
  emberTimer: number;
  life: number;
  maxLife: number;
}

interface Grenade {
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
  color: string;
}

interface SuspendedShard {
  ang: number;
  r: number;
  targetR: number;
  x: number;
  y: number;
  spin: number;
  life: number;
  tickTimer: number;
  dmg: number;
}

interface ClampJaw {
  mode: 'bracket' | 'ring_line';
  radius: number;
  targetRadius: number;
  startRadius: number;
  angle: number;
  life: number;
  maxLife: number;
  strong: boolean;
}

interface ClampShard {
  ang: number;
  startR: number;
  targetR: number;
  r: number;
  life: number;
  maxLife: number;
}

interface ChokeTrail {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
  maxLife: number;
}

interface HitRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
  lineWidth: number;
}

interface RicochetBeam {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  life: number;
  maxLife: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface TimedTap {
  perfTime: number;
  x: number;
  y: number;
  angle: number;
  depth: number;
  consumedBy: Set<string>;
}

interface RecentUntimedCymbal {
  id: 'crash' | 'china' | 'splash' | 'ride';
  perfTime: number;
  level: number;
  accentMult: number;
  redeemed: boolean;
  crescentRef?: CrescentWave;
  rideRefs?: Projectile[];
}

interface DomRefs {
  hpFill: HTMLElement;
  hpText: HTMLElement;
  bonusStatus: HTMLElement;
  bonusesBadge: HTMLElement;
  timerText: HTMLElement;
  killsText: HTMLElement;
  bpmText: HTMLElement;
  bpmDown: HTMLButtonElement;
  bpmUp: HTMLButtonElement;
  btnHome: HTMLButtonElement;
  btnMute: HTMLButtonElement;
  btnSandbox: HTMLButtonElement;
  btnDiscography: HTMLButtonElement;
  btnPause: HTMLButtonElement;
  sandboxBanner: HTMLElement;
  grooveToast: HTMLElement;
  phraseBarDots: NodeListOf<HTMLButtonElement>;
  btnBarAuto: HTMLButtonElement;
  btnEditScope: HTMLButtonElement;
  btnBrush: HTMLButtonElement;
  btnFeel: HTMLButtonElement;
  btnFill: HTMLButtonElement;
  sequencerGrid: HTMLElement;
  overlayTitle: HTMLElement;
  overlayLevelup: HTMLElement;
  overlayDiscography: HTMLElement;
  overlayPause: HTMLElement;
  overlayGameover: HTMLElement;
}

export class BeatSurvivorGame implements UpgradeGameBridge {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  audio: BeatAudioEngine;
  dom: DomRefs;

  state: GamePhase = 'title';
  homeTab: HomeTabId = 'play';
  sandboxMode = false;
  bpm = 112;
  feel: FeelId = 'rock';
  swing = 0.0;
  activeBar4Fill: Bar4FillId = 'none';
  viewBar: number | null = null;
  editScope: EditScope = 'all';
  editBrush: BrushValue = '1';
  lastRenderedBar = 0;

  tracks: TrackMap = createInitialLoadout();

  width = 800;
  height = 600;
  activeStep = 0;
  activeBar = 0;
  activeStepAudioTime = 0;
  activeStepDur = 0.25;
  stepFlash: number[] = new Array<number>(STEPS_PER_BAR).fill(0);
  beatPulse = 0;
  kickPulse = 0;
  screenShake = 0;

  mouse = { x: 0, y: 0, clientX: 0, clientY: 0, down: false, active: false };
  pendingTap: TimedTap | null = null;
  recentUntimedCymbals: RecentUntimedCymbal[] = [];
  aimTouchId: number | null = null;

  player: PlayerState = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    radius: 15,
    speed: 0,
    hp: 100,
    maxHp: 100,
    invulnTimer: 0,
    hitFlash: 0,
    facingAngle: 0,
    globalDamageMult: 1.0
  };

  enemies: Enemy[] = [];
  projectiles: Projectile[] = [];
  shockwaves: Shockwave[] = [];
  slashes: SlashVfx[] = [];
  crescentWaves: CrescentWave[] = [];
  grenades: Grenade[] = [];
  suspendedShards: SuspendedShard[] = [];
  clampJaws: ClampJaw[] = [];
  clampShards: ClampShard[] = [];
  chokeTrails: ChokeTrail[] = [];
  hitRings: HitRing[] = [];
  ricochetBeams: RicochetBeam[] = [];
  particles: Particle[] = [];
  floatingTexts: FloatingText[] = [];

  elapsedTime = 0;
  kills = 0;
  bonusesWon = 0;
  pendingBonusQueue: RarityId[] = [];
  starterRollIndex = 0;
  spawnTimer = 0;
  bonusSpawnTimer = 2.6;

  pendingChoices: UpgradeCard[] = [];
  activeBonusRarity: RarityId | null = null;
  freestyleCard: UpgradeCard | null = null;

  discoveredGrooves: Set<string>;
  careerStats: CareerStats;
  runDiscoveredGrooves = new Set<string>();
  toastTimer: number | null = null;
  stateBeforeDiscography: GamePhase | null = null;
  lastFrameTime = 0;

  constructor() {
    const appRoot = document.getElementById('app');
    if (!appRoot) throw new Error('Missing #app mount root');
    mountAppShell(appRoot);

    this.canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Could not initialize 2D context');
    this.ctx = ctx;

    this.audio = new BeatAudioEngine();
    this.audio.onScheduleStep = (step, bar, time, stepDur) =>
      this._onAudioScheduleStep(step, bar, time, stepDur);

    this.discoveredGrooves = loadDiscoveredGrooves();
    this.careerStats = this._loadCareerStats();

    this.dom = this._bindDom();
    this._bindEvents();
    this._resize();
    this._resetRunState();
    this._refreshHomeHub();
    this._renderSequencerUI();

    const params = new URLSearchParams(window.location.search);
    if (params.get('mode') === 'lab') {
      this.startGame(true);
    }

    this.lastFrameTime = performance.now();
    requestAnimationFrame((t) => this._frame(t));
  }

  private _loadCareerStats(): CareerStats {
    try {
      const raw = localStorage.getItem('beatSurvivor_stats_v1');
      const parsed = raw ? (JSON.parse(raw) as Partial<CareerStats>) : null;
      return {
        runsPlayed: Number(parsed?.runsPlayed) || 0,
        bestTimeSec: Number(parsed?.bestTimeSec) || 0,
        bestKills: Number(parsed?.bestKills) || 0
      };
    } catch {
      return { runsPlayed: 0, bestTimeSec: 0, bestKills: 0 };
    }
  }

  private _saveCareerStats(): void {
    try {
      localStorage.setItem('beatSurvivor_stats_v1', JSON.stringify(this.careerStats));
    } catch {
      // Ignore storage errors
    }
  }

  private _recordRunProgress(incrementRunCount = false): void {
    if (this.sandboxMode) return;
    let changed = false;
    if (incrementRunCount) {
      this.careerStats.runsPlayed += 1;
      changed = true;
    }
    if (this.elapsedTime > this.careerStats.bestTimeSec) {
      this.careerStats.bestTimeSec = Math.floor(this.elapsedTime);
      changed = true;
    }
    if (this.kills > this.careerStats.bestKills) {
      this.careerStats.bestKills = this.kills;
      changed = true;
    }
    if (changed) this._saveCareerStats();
  }

  private _bindDom(): DomRefs {
    const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
    return {
      hpFill: byId('hp-fill'),
      hpText: byId('hp-text'),
      bonusStatus: byId('bonus-status'),
      bonusesBadge: byId('bonuses-badge'),
      timerText: byId('timer-text'),
      killsText: byId('kills-text'),
      bpmText: byId('bpm-text'),
      bpmDown: byId<HTMLButtonElement>('bpm-down'),
      bpmUp: byId<HTMLButtonElement>('bpm-up'),
      btnHome: byId<HTMLButtonElement>('btn-home'),
      btnMute: byId<HTMLButtonElement>('btn-mute'),
      btnSandbox: byId<HTMLButtonElement>('btn-sandbox'),
      btnDiscography: byId<HTMLButtonElement>('btn-discography'),
      btnPause: byId<HTMLButtonElement>('btn-pause'),
      sandboxBanner: byId('sandbox-banner'),
      grooveToast: byId('groove-toast'),
      phraseBarDots: document.querySelectorAll<HTMLButtonElement>('.bar-pip'),
      btnBarAuto: byId<HTMLButtonElement>('btn-bar-auto'),
      btnEditScope: byId<HTMLButtonElement>('btn-edit-scope'),
      btnBrush: byId<HTMLButtonElement>('btn-brush'),
      btnFeel: byId<HTMLButtonElement>('btn-feel'),
      btnFill: byId<HTMLButtonElement>('btn-fill'),
      sequencerGrid: byId('sequencer-grid'),
      overlayTitle: byId('overlay-title'),
      overlayLevelup: byId('overlay-levelup'),
      overlayDiscography: byId('overlay-discography'),
      overlayPause: byId('overlay-pause'),
      overlayGameover: byId('overlay-gameover')
    };
  }

  private _bindEvents(): void {
    window.addEventListener('resize', () => this._resize());
    if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
      const ro = new ResizeObserver(() => this._syncCanvasSize());
      ro.observe(this.canvas.parentElement);
    }

    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (code === 'Space') {
        e.preventDefault();
        if (this.state === 'playing') this.pauseGame();
        else if (this.state === 'paused') this.resumeGame();
      } else if (code === 'KeyM') {
        this._toggleMute();
      }
    });

    // Track cursor across the full window and normalize against live canvas rect (zero vertical drift!)
    window.addEventListener('mousemove', (e) => {
      this._updatePointerFromClient(e.clientX, e.clientY);
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) {
        const pt = this._updatePointerFromClient(e.clientX, e.clientY);
        this.mouse.down = true;
        if (this.state === 'playing') {
          this._registerCymbalTap(pt.x, pt.y);
        }
      }
    });

    window.addEventListener('mouseup', () => {
      this.mouse.down = false;
    });

    // Full-screen 1-finger touch control: touch/drag ANYWHERE (360°) to aim, tap on Cymbal beat for depth + +25% DMG!
    this.canvas.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        for (const touch of Array.from(e.changedTouches)) {
          this.aimTouchId = touch.identifier;
          const pt = this._updatePointerFromClient(touch.clientX, touch.clientY);
          if (this.state === 'playing') {
            this._registerCymbalTap(pt.x, pt.y);
          }
        }
      },
      { passive: false }
    );

    this.canvas.addEventListener(
      'touchmove',
      (e) => {
        e.preventDefault();
        for (const touch of Array.from(e.changedTouches)) {
          if (this.aimTouchId === null || touch.identifier === this.aimTouchId) {
            this.aimTouchId = touch.identifier;
            this._updatePointerFromClient(touch.clientX, touch.clientY);
          }
        }
      },
      { passive: false }
    );

    const endTouch = (e: TouchEvent) => {
      for (const touch of Array.from(e.changedTouches)) {
        if (touch.identifier === this.aimTouchId) {
          this.aimTouchId = null;
        }
      }
    };
    this.canvas.addEventListener('touchend', endTouch);
    this.canvas.addEventListener('touchcancel', endTouch);

    this.dom.btnHome.addEventListener('click', () => this.goHome());
    this.dom.btnPause.addEventListener('click', () => {
      if (this.state === 'playing') this.pauseGame();
      else if (this.state === 'paused') this.resumeGame();
    });
    this.dom.btnMute.addEventListener('click', () => this._toggleMute());
    this.dom.btnSandbox.addEventListener('click', () => this._setSandboxMode(!this.sandboxMode));
    this.dom.btnDiscography.addEventListener('click', () => this._openDiscography());

    this.dom.bpmDown.addEventListener('click', () => {
      if (!this.sandboxMode) return;
      this.setBpm(this.bpm - 6);
    });
    this.dom.bpmUp.addEventListener('click', () => {
      if (!this.sandboxMode) return;
      this.setBpm(this.bpm + 6);
    });

    this.dom.phraseBarDots.forEach((btn, idx) => {
      btn.addEventListener('click', () => {
        this.viewBar = idx;
        if (this.sandboxMode) this.editScope = 'bar';
        this._updateMeterStrip();
        this._renderSequencerUI();
      });
    });

    this.dom.btnBarAuto.addEventListener('click', () => {
      this.viewBar = null;
      if (this.sandboxMode) this.editScope = 'all';
      this._updateMeterStrip();
      this._renderSequencerUI();
    });

    this.dom.btnEditScope.addEventListener('click', () => {
      if (!this.sandboxMode) return;
      this.editScope = this.editScope === 'all' ? 'bar' : 'all';
      if (this.editScope === 'bar' && this.viewBar === null) {
        this.viewBar = this.activeBar;
      }
      this._updateMeterStrip();
    });

    this.dom.btnBrush.addEventListener('click', () => {
      if (!this.sandboxMode) return;
      const idx = (BRUSH_CYCLE.indexOf(this.editBrush) + 1) % BRUSH_CYCLE.length;
      this.editBrush = BRUSH_CYCLE[idx];
      this._updateMeterStrip();
    });

    this.dom.btnFeel.addEventListener('click', () => {
      if (!this.sandboxMode) return;
      const idx = (FEEL_CYCLE.indexOf(this.feel) + 1) % FEEL_CYCLE.length;
      const nextFeel = FEEL_CYCLE[idx];
      this.setFeel(nextFeel);

      if (nextFeel === 'swing') {
        for (let b = 0; b < BARS_PER_PHRASE; b++) {
          this.tracks.ride.bars[b] = ['b', null, '1', '1', '1', null, '1', '1'];
          this.tracks.hihat.bars[b] = [null, null, 'p', null, null, null, 'p', 'o'];
          this.tracks.snare.bars[b] = [null, null, '1', null, null, null, '1', null];
        }
      } else if (nextFeel === 'funk') {
        for (let b = 0; b < BARS_PER_PHRASE; b++) {
          this.tracks.ride.bars[b].fill(null);
          this.tracks.hihat.bars[b] = ['c', 'o', 'p', 'c', 'c', 'c2', 'c', 'o'];
          this.tracks.snare.bars[b] = [null, 'g', '1', 'g', null, 'g', '1', null];
        }
      } else {
        for (let b = 0; b < BARS_PER_PHRASE; b++) {
          this.tracks.ride.bars[b].fill(null);
          this.tracks.hihat.bars[b] = ['c', 'c', 'c', 'o', 'p', 'c', 'c', 'o'];
          this.tracks.snare.bars[b] = [null, null, '1', null, null, null, '1', null];
        }
      }
      if (this.activeBar4Fill !== 'none') {
        applyBar4FillPreset(this.tracks, this.activeBar4Fill);
      }
      this._updateMeterStrip();
      this._renderSequencerUI();
    });

    this.dom.btnFill.addEventListener('click', () => {
      if (!this.sandboxMode) return;
      const idx = (FILL_CYCLE.indexOf(this.activeBar4Fill) + 1) % FILL_CYCLE.length;
      this.applyBar4Fill(FILL_CYCLE[idx]);
      this._updateMeterStrip();
      this._renderSequencerUI();
    });
  }

  private _updatePointerFromClient(clientX: number, clientY: number): { x: number; y: number } {
    this._syncCanvasSize();
    const rect = this.canvas.getBoundingClientRect();
    const x = rect.width > 0 ? ((clientX - rect.left) / rect.width) * this.width : this.width / 2;
    const y = rect.height > 0 ? ((clientY - rect.top) / rect.height) * this.height : this.height / 2;
    this.mouse.clientX = clientX;
    this.mouse.clientY = clientY;
    this.mouse.x = x;
    this.mouse.y = y;
    this.mouse.active = true;
    this._getAimAngle();
    return { x, y };
  }

  private _syncCanvasSize(force = false): void {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(parent.clientWidth));
    const h = Math.max(1, Math.round(parent.clientHeight));
    const targetBufW = Math.floor(w * dpr);
    const targetBufH = Math.floor(h * dpr);
    if (!force && this.width === w && this.height === h && this.canvas.width === targetBufW && this.canvas.height === targetBufH) {
      return;
    }
    this.width = w;
    this.height = h;
    this.canvas.width = targetBufW;
    this.canvas.height = targetBufH;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (this.mouse.active) {
      const rect = this.canvas.getBoundingClientRect();
      this.mouse.x = rect.width > 0 ? ((this.mouse.clientX - rect.left) / rect.width) * w : w / 2;
      this.mouse.y = rect.height > 0 ? ((this.mouse.clientY - rect.top) / rect.height) * h : h / 2;
      this._getAimAngle();
    }
  }

  private _resize(): void {
    this._syncCanvasSize(true);
    if (this.tracks) this._renderSequencerUI();
  }

  setFeel(feelId: FeelId): void {
    const preset = FEEL_PRESETS[feelId] ?? FEEL_PRESETS.rock;
    this.feel = preset.id;
    this.swing = preset.swing;
    this.audio.setSwing(preset.swing);
    this._updateMeterStrip();
  }

  setSwingAmount(amount: number): void {
    this.swing = Math.max(0, Math.min(0.66, amount));
    this.audio.setSwing(this.swing);
    if (this.swing >= 0.45) this.feel = 'swing';
    else if (this.swing >= 0.18) this.feel = 'funk';
    else this.feel = 'rock';
    this._updateMeterStrip();
  }

  applyBar4Fill(fillId: Bar4FillId): void {
    this.activeBar4Fill = fillId || 'none';
    applyBar4FillPreset(this.tracks, this.activeBar4Fill);
  }

  private _resetRunState(): void {
    this.bpm = 112;
    this.audio.setBpm(this.bpm);
    this.feel = 'rock';
    this.swing = 0.0;
    this.audio.setSwing(0.0);
    this.activeBar4Fill = 'none';
    this.viewBar = null;
    this.editScope = 'all';
    this.editBrush = '1';
    this.lastRenderedBar = 0;
    this.tracks = createInitialLoadout(!this.sandboxMode);

    if (this.sandboxMode) {
      for (const id of WEAPON_ORDER) {
        this.tracks[id].unlocked = true;
      }
      this.tracks.snare.rimUnlocked = true;
      for (let b = 0; b < BARS_PER_PHRASE; b++) {
        this.tracks.kick.bars[b] = ['1', null, null, null, '1', '1', null, null];
        this.tracks.snare.bars[b] = [null, null, '1', null, null, null, '1', null];
        this.tracks.hihat.bars[b] = ['c', 'c', 'c', 'o', 'p', 'c', 'c', 'o'];
        this.tracks.ride.bars[b].fill(null);
      }
      this.tracks.crash.bars[0][0] = '1';
      this.tracks.china.bars[0][4] = '1';
      this.tracks.china.bars[2][4] = '1';
      this.tracks.snare.bars[1][1] = 'r';
      this.tracks.snare.bars[1][5] = 'r2';
      this.tracks.splash.bars[2][6] = '1';
      this.applyBar4Fill('toms');
    }

    this.player = {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 15,
      speed: 0,
      hp: 100,
      maxHp: 100,
      invulnTimer: 0,
      hitFlash: 0,
      facingAngle: 0,
      globalDamageMult: 1.0
    };

    this.enemies = [];
    this.projectiles = [];
    this.shockwaves = [];
    this.slashes = [];
    this.crescentWaves = [];
    this.grenades = [];
    this.suspendedShards = [];
    this.clampJaws = [];
    this.clampShards = [];
    this.chokeTrails = [];
    this.hitRings = [];
    this.ricochetBeams = [];
    this.particles = [];
    this.floatingTexts = [];
    this.pendingTap = null;
    this.recentUntimedCymbals = [];

    this.elapsedTime = 0;
    this.kills = 0;
    this.bonusesWon = 0;
    this.pendingBonusQueue = [];
    this.starterRollIndex = 0;
    this.runDiscoveredGrooves = new Set();
    this.spawnTimer = 1.6;
    this.bonusSpawnTimer = 2.8;
    this.activeStep = 0;
    this.activeBar = 0;
    this.stepFlash.fill(0);
    this.beatPulse = 0;
    this.kickPulse = 0;
    this.screenShake = 0;

    this._updateHud();
    this._updateMeterStrip();
    this._updateDiscographyBadge();
    this._renderSequencerUI();
  }

  private _setSandboxMode(enabled: boolean): void {
    this.sandboxMode = enabled;
    this.dom.btnSandbox.classList.toggle('active', enabled);
    this.dom.btnSandbox.textContent = enabled ? 'Lab: ON' : 'Beat Lab';
    this.dom.sandboxBanner.classList.toggle('hidden', !enabled);
    this.dom.bpmDown.classList.toggle('hidden', !enabled);
    this.dom.bpmUp.classList.toggle('hidden', !enabled);
    this.dom.btnEditScope.classList.toggle('hidden', !enabled);
    this.dom.btnBrush.classList.toggle('hidden', !enabled);
    this.dom.btnFeel.classList.toggle('clickable', enabled);
    this.dom.btnFill.classList.toggle('clickable', enabled);

    if (enabled) {
      for (const id of WEAPON_ORDER) {
        this.tracks[id].unlocked = true;
      }
      this.tracks.snare.rimUnlocked = true;
    }
    this._updateMeterStrip();
    this._renderSequencerUI();
  }

  startGame(sandbox = false): void {
    this._setSandboxMode(sandbox);
    this._resetRunState();
    if (!sandbox) {
      this._recordRunProgress(true);
    }
    this._hideAllOverlays();
    this.audio.start();
    this.activeStepAudioTime = this.audio.ctx?.currentTime ?? 0;
    this.activeStepDur = this.audio.getStepDuration(0);

    if (sandbox) {
      this.state = 'playing';
      this._spawnEnemy('swarmer');
    } else {
      // Launch 3-Roll Starter Beat Draft so player builds their 3-element low-level starter kit!
      this.starterRollIndex = 0;
      this._openStarterRoll(0);
    }
  }

  goHome(): void {
    if (this.state === 'playing' || this.state === 'paused' || this.state === 'bonus') {
      this._recordRunProgress(false);
    }
    this.audio.stop();
    this.state = 'title';
    this._hideAllOverlays();
    this._refreshHomeHub();
    this.dom.overlayTitle.classList.remove('hidden');
  }

  private _refreshHomeHub(): void {
    renderHomeHub(this.dom.overlayTitle, {
      careerStats: this.careerStats,
      discoveredGrooves: this.discoveredGrooves,
      activeTab: this.homeTab,
      onStartRun: () => this.startGame(false),
      onStartSandbox: () => this.startGame(true),
      onSelectTab: (tab) => {
        this.homeTab = tab;
        this._refreshHomeHub();
      }
    });
  }

  pauseGame(): void {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.audio.pause();
    renderPauseModal(this.dom.overlayPause, {
      onResume: () => this.resumeGame(),
      onRestart: () => this.startGame(this.sandboxMode),
      onHome: () => this.goHome()
    });
    this.dom.overlayPause.classList.remove('hidden');
  }

  resumeGame(): void {
    if (this.state !== 'paused') return;
    this.dom.overlayPause.classList.add('hidden');
    this.state = 'playing';
    this.audio.resume();
    this.activeStepAudioTime = this.audio.ctx?.currentTime ?? 0;
  }

  private _hideAllOverlays(): void {
    this.dom.overlayTitle.classList.add('hidden');
    this.dom.overlayLevelup.classList.add('hidden');
    this.dom.overlayPause.classList.add('hidden');
    this.dom.overlayGameover.classList.add('hidden');
    this.dom.overlayDiscography.classList.add('hidden');
  }

  private _toggleMute(): void {
    const next = !this.audio.muted;
    this.audio.setMuted(next);
    this.dom.btnMute.textContent = next ? 'Muted' : 'Sound';
    this.dom.btnMute.classList.toggle('muted', next);
  }

  setBpm(newBpm: number): void {
    this.bpm = Math.max(72, Math.min(185, Math.round(newBpm)));
    this.audio.setBpm(this.bpm);
    this.dom.bpmText.textContent = `${this.bpm} BPM`;
  }

  private _onAudioScheduleStep(step: number, bar: number, _time: number, stepDur: number): ScheduledHit[] {
    const hits: ScheduledHit[] = [];
    const onBeat = isOnBeat(step);

    // 1. Automatic 1-beat lookahead for Splash Grenade lobs
    const lookStep = (step + 2) % STEPS_PER_BAR;
    const lookBar = step + 2 >= STEPS_PER_BAR ? (bar + 1) % BARS_PER_PHRASE : bar;
    const splashTrack = this.tracks.splash;
    if (splashTrack.unlocked && !splashTrack.muted && isCellActive(splashTrack.bars[lookBar][lookStep])) {
      const nextStepDur = this.audio.getStepDuration((step + 1) % STEPS_PER_BAR);
      hits.push({
        type: 'splash_lob',
        silent: true,
        offsetSec: 0,
        isSubBeat: false,
        travelTime: stepDur + nextStepDur,
        level: splashTrack.level
      });
    }

    // 2. Read every unlocked drum strictly from track.bars[bar][step]
    for (const id of WEAPON_ORDER) {
      const track = this.tracks[id];
      if (!track.unlocked || track.muted) continue;
      const val = track.bars[bar][step];
      if (!isCellActive(val)) continue;

      const isFlair = isBarSpecificCell(track, bar, step);
      let baseVel = onBeat ? 0.96 : 0.78;
      if (step === 0) baseVel = 1.0;
      if (id === 'snare' && (step === 2 || step === 6)) baseVel = 1.05;
      if (id === 'ride' && this.feel === 'swing' && (step === 3 || step === 7)) baseVel = 0.72;

      if (id === 'hihat') {
        if (val === 'c2') {
          hits.push({
            type: 'hihat',
            variant: 'closed',
            vel: onBeat ? 0.92 : 0.72,
            level: track.level,
            offsetSec: 0,
            isSubBeat: false,
            subIndex: 0,
            subCount: 2,
            isFill: isFlair
          });
          hits.push({
            type: 'hihat',
            variant: 'closed',
            vel: 0.64,
            level: track.level,
            offsetSec: stepDur * 0.5,
            isSubBeat: true,
            subIndex: 1,
            subCount: 2,
            isFill: isFlair
          });
        } else {
          const variant = val === 'o' ? 'open' : val === 'p' ? 'pedal' : 'closed';
          const vel = val === 'o' ? 0.98 : val === 'p' ? 1.0 : onBeat ? 0.92 : 0.68;
          hits.push({
            type: 'hihat',
            variant,
            vel,
            level: track.level,
            offsetSec: 0,
            isSubBeat: false,
            subIndex: 0,
            subCount: 1,
            isFill: isFlair
          });
        }
        continue;
      }

      if (id === 'snare' && (val === 'r' || val === 'r2')) {
        hits.push({
          type: 'snare',
          variant: 'rim',
          vel: Math.min(1.1, baseVel * 1.04),
          level: track.level,
          offsetSec: 0,
          isSubBeat: false,
          subIndex: 0,
          subCount: val === 'r2' ? 2 : 1,
          isFill: isFlair || val === 'r2',
          isGhost: false
        });
        if (val === 'r2') {
          hits.push({
            type: 'snare',
            variant: 'rim',
            vel: baseVel * 0.92,
            level: track.level,
            offsetSec: stepDur * 0.5,
            isSubBeat: true,
            subIndex: 1,
            subCount: 2,
            isFill: true,
            isGhost: false
          });
        }
        continue;
      }

      if (id === 'ride' && (val === 'b' || val === 'b2')) {
        hits.push({
          type: 'ride',
          variant: 'bell',
          vel: Math.min(1.08, baseVel * 1.04),
          level: track.level,
          offsetSec: 0,
          isSubBeat: false,
          subIndex: 0,
          subCount: val === 'b2' ? 2 : 1,
          isFill: isFlair || val === 'b2',
          isGhost: false
        });
        if (val === 'b2') {
          hits.push({
            type: 'ride',
            variant: 'bell',
            vel: baseVel * 0.9,
            level: track.level,
            offsetSec: stepDur * 0.5,
            isSubBeat: true,
            subIndex: 1,
            subCount: 2,
            isFill: true,
            isGhost: false
          });
        }
        continue;
      }

      if (val === '1') {
        hits.push({
          type: id,
          vel: baseVel,
          level: track.level,
          offsetSec: 0,
          isSubBeat: false,
          subIndex: 0,
          subCount: 1,
          isFill: isFlair,
          isGhost: false
        });
      } else if (val === '2') {
        hits.push({
          type: id,
          vel: baseVel,
          level: track.level,
          offsetSec: 0,
          isSubBeat: false,
          subIndex: 0,
          subCount: 2,
          isFill: true,
          isGhost: false
        });
        hits.push({
          type: id,
          vel: baseVel * 0.88,
          level: track.level,
          offsetSec: stepDur * 0.5,
          isSubBeat: true,
          subIndex: 1,
          subCount: 2,
          isFill: true,
          isGhost: false
        });
      } else if (val === '3') {
        for (let k = 0; k < 3; k++) {
          hits.push({
            type: id,
            vel: baseVel * (0.86 + k * 0.1),
            level: track.level,
            offsetSec: (stepDur * k) / 3,
            isSubBeat: k > 0,
            subIndex: k,
            subCount: 3,
            isFill: true,
            isGhost: false
          });
        }
      } else if (val === 'f') {
        hits.push({
          type: id,
          vel: baseVel * 0.52,
          level: track.level,
          offsetSec: 0,
          isSubBeat: false,
          subIndex: 0,
          subCount: 2,
          isFill: true,
          isGhost: true
        });
        hits.push({
          type: id,
          vel: Math.min(1.2, baseVel * 1.12),
          level: track.level,
          offsetSec: 0.024,
          isSubBeat: true,
          subIndex: 1,
          subCount: 2,
          isFill: true,
          isGhost: false
        });
      } else if (val === 'g') {
        hits.push({
          type: id,
          vel: 0.44,
          level: track.level,
          offsetSec: stepDur * 0.5,
          isSubBeat: true,
          subIndex: 1,
          subCount: 2,
          isFill: isFlair,
          isGhost: true
        });
      } else if (val === '1g') {
        hits.push({
          type: id,
          vel: baseVel,
          level: track.level,
          offsetSec: 0,
          isSubBeat: false,
          subIndex: 0,
          subCount: 2,
          isFill: isFlair,
          isGhost: false
        });
        hits.push({
          type: id,
          vel: 0.44,
          level: track.level,
          offsetSec: stepDur * 0.5,
          isSubBeat: true,
          subIndex: 1,
          subCount: 2,
          isFill: isFlair,
          isGhost: true
        });
      }
    }

    return hits;
  }

  private _onBeatStepTriggered(event: AudioStepEvent): void {
    const { step, bar, time, stepDur, triggers, isSubBeat } = event;

    if (!isSubBeat) {
      this.activeStep = step;
      this.activeBar = bar;
      this.activeStepAudioTime = time;
      this.activeStepDur = stepDur;
      this.stepFlash[step] = 1.0;

      if (isOnBeat(step)) {
        this.beatPulse = step === 0 ? 1.0 : 0.62;
        for (const e of this.enemies) {
          if (e.kind === 'dasher') {
            e.dashBoost = 1.75;
          }
        }
      }

      if (this.viewBar === null && bar !== this.lastRenderedBar) {
        this._renderSequencerUI();
      } else {
        this._highlightSequencerColumn(step, bar);
      }
    }

    const displayBar = this.viewBar !== null ? this.viewBar : this.activeBar;
    if (displayBar === bar && triggers.length > 0) {
      for (const trig of triggers) {
        if (trig.silent) continue;
        this._flashRatchetBar(trig.type, step, trig.subIndex ?? 0);
      }
    }

    const onBeat = isOnBeat(step) && !isSubBeat;
    for (const trig of triggers) {
      this._fireWeapon(trig.type, trig.level ?? 1, onBeat, trig);
    }
  }

  private _getWeaponDamageMult(id: WeaponId): number {
    return (1 + (this.tracks[id]?.damageBonus ?? 0)) * this.player.globalDamageMult;
  }

  private _registerCymbalTap(screenX: number, screenY: number): void {
    const p = this.player;
    const dx = screenX - this.width / 2;
    const dy = screenY - this.height / 2;
    const rawDist = Math.hypot(dx, dy);
    const angle = rawDist > 4 ? Math.atan2(dy, dx) : p.facingAngle;
    const maxDepth = Math.min(340, Math.max(195, Math.min(this.width, this.height) * 0.45));
    const depth = Math.max(72, Math.min(maxDepth, rawDist || DEFAULT_CYMBAL_DEPTH));
    const worldX = p.x + Math.cos(angle) * depth;
    const worldY = p.y + Math.sin(angle) * depth;
    const now = performance.now();

    const tap: TimedTap = {
      perfTime: now,
      x: worldX,
      y: worldY,
      angle,
      depth,
      consumedBy: new Set()
    };

    // Check late-tap grace window (tapped up to 145ms AFTER an untimed cymbal fired!)
    let redeemedAny = false;
    for (const rec of this.recentUntimedCymbals) {
      if (rec.redeemed || now - rec.perfTime > CYMBAL_TAP_LATE_MS) continue;
      rec.redeemed = true;
      tap.consumedBy.add(rec.id);
      redeemedAny = true;

      if (rec.id === 'china' && rec.crescentRef) {
        const cw = rec.crescentRef;
        const startOffset = 24;
        const newPeak = Math.max(48, depth - startOffset);
        const newTotal = newPeak + Math.max(120, newPeak * 0.85);
        const spd = Math.hypot(cw.vx, cw.vy) || 370;
        cw.peakTravel = newPeak;
        cw.totalTravel = Math.max(cw.traveled + 90, newTotal);
        cw.maxLife = cw.totalTravel / spd;
        cw.life = Math.max(cw.life, (cw.totalTravel - cw.traveled) / spd);
        cw.damage *= CYMBAL_TIMED_BONUS;
        cw.burnDps *= CYMBAL_TIMED_BONUS;
      } else if (rec.id === 'ride' && rec.rideRefs) {
        for (const proj of rec.rideRefs) {
          proj.damage *= CYMBAL_TIMED_BONUS;
        }
      } else if (rec.id === 'crash') {
        // Trigger a bonus +25% stretched echo cleave toward the tap point
        this._executeCrashCleave(rec.level, rec.accentMult, tap, true);
      } else if (rec.id === 'splash') {
        // Trigger a resonant +25% bonus pulse right at the tap spot
        const def = WEAPON_DEFS.splash;
        const blastRadius = (def.blastRadius ?? 110) * (1 + (rec.level - 1) * 0.1) * 0.85;
        const bonusDmg =
          def.baseDamage *
          (1 + (rec.level - 1) * 0.14) *
          this._getWeaponDamageMult('splash') *
          rec.accentMult *
          0.35;
        this._explodeGrenade(
          { targetX: worldX, targetY: worldY, blastRadius, damage: bonusDmg, color: '#ffe066' },
          1.0,
          true
        );
      }

      this._showTimedCymbalFeedback(worldX, worldY, rec.id.toUpperCase());
    }

    this.pendingTap = tap;

    // Tactile tap ripple so the player sees their click/tap cleanly (gold if timed!)
    this.hitRings.push({
      x: worldX,
      y: worldY,
      radius: 6,
      maxRadius: redeemedAny ? 34 : 20,
      color: redeemedAny ? '#ffe066' : 'rgba(0, 229, 255, 0.55)',
      life: redeemedAny ? 0.28 : 0.18,
      maxLife: redeemedAny ? 0.28 : 0.18,
      lineWidth: redeemedAny ? 3.2 : 1.6
    });
  }

  private _consumeTimedTap(id: 'crash' | 'china' | 'splash' | 'ride'): TimedTap | null {
    const tap = this.pendingTap;
    if (!tap) return null;
    const age = performance.now() - tap.perfTime;
    if (age > CYMBAL_TAP_EARLY_MS || tap.consumedBy.has(id)) return null;
    tap.consumedBy.add(id);
    return tap;
  }

  private _showTimedCymbalFeedback(x: number, y: number, label: string): void {
    this.hitRings.push({
      x,
      y,
      radius: 10,
      maxRadius: 42,
      color: '#ffe066',
      life: 0.3,
      maxLife: 0.3,
      lineWidth: 3.4
    });
    this.floatingTexts.push({
      x,
      y: y - 28,
      text: `${label} +25%!`,
      color: '#ffe066',
      life: 0.55,
      maxLife: 0.55
    });
  }

  private _executeCrashCleave(
    level: number,
    accentMult: number,
    timedTap: TimedTap | null,
    isBonusEcho = false
  ): void {
    const p = this.player;
    const def = WEAPON_DEFS.crash;
    const R0 = (def.baseRange ?? 165) * (1 + (level - 1) * 0.08);
    const arc0 = Math.min(Math.PI * 1.4, (def.arcRadians ?? Math.PI * 1.05) * (1 + (level - 1) * 0.06));
    const baseDmg =
      def.baseDamage * (1 + (level - 1) * 0.14) * this._getWeaponDamageMult('crash') * accentMult;

    let range = R0;
    let arc = arc0;
    let dmg = baseDmg;
    let angle = this._getAimAngle();

    if (timedTap) {
      // Stretch/shrink Crash reach to tap depth while keeping sector integral (dmg * R^2 * arc) constant!
      angle = timedTap.angle;
      range = Math.max(95, Math.min(280, timedTap.depth));
      const stretchRatio = range / R0;
      arc = Math.max(Math.PI * 0.45, Math.min(Math.PI * 1.65, arc0 / stretchRatio));
      const integralMult = Math.max(0.55, Math.min(1.6, (R0 * R0 * arc0) / (range * range * arc)));
      dmg = baseDmg * integralMult * (isBonusEcho ? 0.35 : CYMBAL_TIMED_BONUS);
    }

    this.screenShake = Math.max(this.screenShake, timedTap ? 6.5 : 5.2);
    this.slashes.push({
      x: p.x,
      y: p.y,
      angle,
      arc,
      range,
      color: timedTap ? '#fff099' : def.color,
      life: 0.32,
      maxLife: 0.32
    });

    for (const e of this.enemies) {
      if (e.dead) continue;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist > range + e.radius) continue;
      const angToEnemy = Math.atan2(dy, dx);
      const diff = Math.abs(this._normalizeAngle(angToEnemy - angle));
      if (diff <= arc * 0.55 || dist < 34) {
        this._damageEnemy(e, dmg, timedTap ? '#ffe066' : def.color);
        const nx = dist > 0.01 ? dx / dist : 1;
        const ny = dist > 0.01 ? dy / dist : 0;
        e.kbX += nx * 80;
        e.kbY += ny * 80;
      }
    }
  }

  private _fireWeapon(id: InstrumentAudioType, level: number, onBeat: boolean, trig: ScheduledHit): void {
    const p = this.player;

    if (id === 'splash_lob') {
      this._lobSplashGrenade(level, trig.travelTime ?? 0.5);
      return;
    }

    if (id === 'rim') return;
    const def = WEAPON_DEFS[id];
    if (!def) return;

    let styleMult = 1.0;
    if (this.feel === 'rock' && onBeat) styleMult = 1.16;
    if (this.feel === 'swing' && !onBeat) styleMult = 1.22;
    if (trig.isGhost) styleMult = 0.55;
    if (trig.isFill) styleMult = 0.88;
    const accentMult = (onBeat ? 1.08 : 0.96) * styleMult;

    // 1. BASS KICK — 0-DMG Energy-Budget 300° Rear Pushback
    // Back-60° (1.0) > Side-Back-60°s (0.65) > Front-Side-60°s (0.32) > Front-60° (0.0)
    // Fixed energy pool concentrates on 1 lone enemy or divides evenly across a crowd!
    if (id === 'kick') {
      const radius = (def.baseRadius ?? 152) * (1 + (level - 1) * 0.09) * (onBeat ? 1.03 : 0.96);
      const totalEnergy =
        (def.knockback ?? 235) *
        (1 + (this.tracks.kick.damageBonus ?? 0)) *
        (1 + (level - 1) * 0.14) *
        (onBeat ? 1.05 : 0.92);
      const aimAngle = this._getAimAngle();
      const rearAngle = aimAngle + Math.PI;

      this.kickPulse = 1.0;
      this.screenShake = Math.max(this.screenShake, onBeat ? 3.8 : 2.2);

      for (let r = 0; r < 3; r++) {
        this.shockwaves.push({
          x: p.x,
          y: p.y,
          radius: 18 - r * 14,
          maxRadius: radius - r * 14,
          color: r === 0 ? '#ff6a3d' : '#ff3d1f',
          alpha: 1 - r * 0.22,
          baseAlpha: 1 - r * 0.22,
          thick: r === 0,
          rearAngle
        });
      }

      const BACK_60 = Math.PI / 6; // 0°..30° from rear
      const SIDE_BACK_END = Math.PI / 2; // 30°..90° from rear
      const FRONT_SIDE_END = (5 * Math.PI) / 6; // 90°..150° from rear (leaves Front 60° = 0!)

      const targets: Array<{ e: Enemy; nx: number; ny: number; weight: number }> = [];
      let totalWeight = 0;

      for (const e of this.enemies) {
        if (e.dead) continue;
        const dx = e.x - p.x;
        const dy = e.y - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 0.01 || dist > radius + e.radius) continue;

        const angToEnemy = Math.atan2(dy, dx);
        const angleFromRear = Math.abs(this._normalizeAngle(angToEnemy - rearAngle));
        if (angleFromRear > FRONT_SIDE_END) continue; // Front 60° = strictly NONE!

        const weight =
          angleFromRear <= BACK_60 ? 1.0 : angleFromRear <= SIDE_BACK_END ? 0.65 : 0.32;
        targets.push({ e, nx: dx / dist, ny: dy / dist, weight });
        totalWeight += weight;
      }

      const energyDenom = Math.max(1.0, totalWeight);
      for (const { e, nx, ny, weight } of targets) {
        const resist = e.kind === 'bonus' ? 0.2 : e.kind === 'brute' ? 0.55 : 0.92;
        const share = (totalEnergy * weight) / energyDenom;
        const impulse = Math.min(265, share) * resist;
        e.kbX += nx * impulse;
        e.kbY += ny * impulse;

        this.hitRings.push({
          x: e.x,
          y: e.y,
          radius: e.radius * 0.8,
          maxRadius: e.radius + (weight >= 1.0 ? 18 : weight >= 0.65 ? 12 : 8),
          color:
            weight >= 1.0
              ? '#ff9a5c'
              : weight >= 0.65
                ? 'rgba(255, 115, 65, 0.7)'
                : 'rgba(255, 115, 65, 0.38)',
          life: 0.16,
          maxLife: 0.16,
          lineWidth: weight >= 1.0 ? 2.6 : weight >= 0.65 ? 1.8 : 1.2
        });
      }
      return;
    }

    // 2. SNARE — Normal Bolt · Wide Ghost Pulse · Tight Rimshot Shrapnel Spray
    if (id === 'snare') {
      const baseAngle = this._getAimAngle();
      const dmgMult = this._getWeaponDamageMult('snare');

      if (trig.variant === 'rim') {
        const pellets = (def.rimPelletCount ?? 5) + (level - 1);
        const pelletDmg = (def.rimPelletDamage ?? 12) * (1 + (level - 1) * 0.14) * dmgMult * accentMult;
        const rimSpread = def.rimSpread ?? 0.24;
        const rimSpeed = def.rimSpeed ?? 760;
        const rimLife = def.rimLife ?? 0.78;
        this.screenShake = Math.max(this.screenShake, 2.8);

        for (let k = 0; k < 5; k++) {
          const sa = baseAngle + (Math.random() - 0.5) * 0.5;
          const spd = 95 + Math.random() * 140;
          this._spawnParticle(
            p.x + Math.cos(baseAngle) * 20,
            p.y + Math.sin(baseAngle) * 20,
            Math.cos(sa) * spd,
            Math.sin(sa) * spd,
            k % 2 === 0 ? '#ffffff' : '#7be8ff',
            2.4,
            0.2
          );
        }

        for (let i = 0; i < pellets; i++) {
          const frac = pellets > 1 ? i / (pellets - 1) - 0.5 : 0;
          const angle = baseAngle + frac * rimSpread + (Math.random() - 0.5) * 0.045;
          const spd = rimSpeed * (0.93 + Math.random() * 0.14);
          this.projectiles.push({
            kind: 'snare_rim_shard',
            x: p.x + Math.cos(angle) * 22,
            y: p.y + Math.sin(angle) * 22,
            vx: Math.cos(angle) * spd,
            vy: Math.sin(angle) * spd,
            radius: 4.0,
            damage: pelletDmg,
            pierce: 1,
            hitSet: new Set(),
            color: i % 2 === 0 ? '#a8f4ff' : '#00e5ff',
            life: rimLife
          });
        }
        return;
      }

      if (trig.isGhost) {
        const dmg = (def.ghostDamage ?? 15) * (1 + (level - 1) * 0.14) * dmgMult;
        const radius = (def.ghostRadius ?? 13.5) + (level - 1) * 1.2;
        const ghostSpeed = def.ghostSpeed ?? 430;
        const angle = baseAngle + (Math.random() - 0.5) * 0.06;
        this.projectiles.push({
          kind: 'snare_ghost',
          x: p.x + Math.cos(angle) * 22,
          y: p.y + Math.sin(angle) * 22,
          vx: Math.cos(angle) * ghostSpeed,
          vy: Math.sin(angle) * ghostSpeed,
          radius,
          damage: dmg,
          pierce: Infinity,
          hitSet: new Set(),
          color: '#7ef3ff',
          life: 1.35
        });
        return;
      }

      // Always fire a single crisp piercing bolt dead-center down your aim line
      const dmg = def.baseDamage * (1 + (level - 1) * 0.18) * dmgMult * accentMult;
      const spd = def.projectileSpeed ?? 660;
      this.projectiles.push({
        kind: 'snare',
        x: p.x + Math.cos(baseAngle) * 20,
        y: p.y + Math.sin(baseAngle) * 20,
        vx: Math.cos(baseAngle) * spd,
        vy: Math.sin(baseAngle) * spd,
        radius: (onBeat ? 6 : 5) + Math.min(4, (level - 1) * 0.9),
        damage: dmg,
        pierce: Infinity,
        hitSet: new Set(),
        color: def.color,
        life: 1.5
      });
      return;
    }

    // 3. HI-HAT — Concentric Rings d & 2d (0 Freezing, 0 Pushback, Toned-Down Early Open Shrapnel)
    if (id === 'hihat') {
      const variant = trig.variant ?? 'closed';
      const angle = this._getAimAngle();
      const { innerR, outerR } = this._getHiHatRadii(level);
      const spd = def.projectileSpeed ?? 480;
      const dmgMult = this._getWeaponDamageMult('hihat');

      if (variant === 'open') {
        const shardCount = (def.openShardCount ?? 12) + (level - 1) * 2;
        const shardDmg = def.baseDamage * (1 + (level - 1) * 0.14) * dmgMult * accentMult;
        const maxLife = Math.max(0.24, (outerR - 14) / spd);

        for (let i = 0; i < shardCount; i++) {
          const ang = angle + (i / shardCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.08;
          this.projectiles.push({
            kind: 'hat_shard',
            x: p.x + Math.cos(ang) * 16,
            y: p.y + Math.sin(ang) * 16,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            originX: p.x,
            originY: p.y,
            maxRange: outerR,
            radius: 3.6,
            damage: shardDmg,
            pierce: 0,
            hitSet: new Set(),
            color: '#a8ffee',
            life: maxLife
          });
        }

        // Leave subtle diffuse open shimmer out toward 2d (visual + light graze, ready to contract 2d → d)
        this.suspendedShards = [];
        const shimmerCount = 12;
        for (let i = 0; i < shimmerCount; i++) {
          const ang = angle + (i / shimmerCount) * Math.PI * 2 + 0.14;
          const targetR = innerR + (0.35 + (i % 3) * 0.3) * innerR;
          this.suspendedShards.push({
            ang,
            r: innerR * 0.5,
            targetR: Math.min(outerR, targetR),
            x: p.x + Math.cos(ang) * (innerR * 0.5),
            y: p.y + Math.sin(ang) * (innerR * 0.5),
            spin: ang,
            life: 0.68,
            tickTimer: 0.34,
            dmg: def.baseDamage * 0.22 * (1 + (level - 1) * 0.12) * dmgMult
          });
        }
      } else if (variant === 'pedal') {
        const shardCount = (def.shardCount ?? 12) + (level - 1) * 2;
        const shardDmg = def.baseDamage * 1.15 * (1 + (level - 1) * 0.14) * dmgMult * accentMult;
        const bandLife = Math.max(0.16, (outerR - innerR + 10) / spd);

        this.clampJaws.push({
          mode: 'ring_line',
          radius: innerR,
          startRadius: innerR,
          targetRadius: innerR + 5,
          angle,
          life: 0.16,
          maxLife: 0.16,
          strong: false
        });

        for (let i = 0; i < shardCount; i++) {
          const ang = angle + (i / shardCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.08;
          this.projectiles.push({
            kind: 'hat_shard',
            x: p.x + Math.cos(ang) * innerR,
            y: p.y + Math.sin(ang) * innerR,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            originX: p.x,
            originY: p.y,
            maxRange: outerR,
            radius: 3.8,
            damage: shardDmg,
            pierce: 0,
            hitSet: new Set(),
            color: '#d6fff8',
            life: bandLife
          });
        }

        if (this.suspendedShards.length > 0) {
          this._triggerHiHatOpenCloseClamp(level, accentMult);
        }
      } else {
        this.clampJaws.push({
          mode: 'ring_line',
          radius: innerR + 4,
          startRadius: innerR + 4,
          targetRadius: innerR,
          angle,
          life: 0.22,
          maxLife: 0.22,
          strong: false
        });

        const ringDmg = (def.clampDamage ?? 16) * (1 + (level - 1) * 0.14) * dmgMult * accentMult;
        for (const e of this.enemies) {
          if (e.dead) continue;
          const dist = Math.hypot(e.x - p.x, e.y - p.y);
          if (Math.abs(dist - innerR) <= 22 + e.radius) {
            this._damageEnemy(e, ringDmg, '#a8ffee');
          }
        }

        if (this.suspendedShards.length > 0) {
          this._triggerHiHatOpenCloseClamp(level, accentMult);
        }
      }
      return;
    }

    // 4. RIDE CYMBAL — Bow (Wide Frost Fan) vs. Bell (Tight Crystal Focus) · +25% On-Beat Tap!
    if (id === 'ride') {
      const isBell = trig.variant === 'bell';
      const timedTap = this._consumeTimedTap('ride');
      const timedMult = timedTap ? CYMBAL_TIMED_BONUS : 1.0;
      const count = (def.dartCount ?? 3) + Math.floor((level - 1) / 2);
      const dmg =
        def.baseDamage *
        (isBell ? (def.bellDamageMult ?? 1.18) : 1.0) *
        (1 + (level - 1) * 0.14) *
        this._getWeaponDamageMult('ride') *
        accentMult *
        timedMult;
      const spd = isBell ? (def.bellSpeed ?? 650) : (def.projectileSpeed ?? 520);
      const baseAngle = timedTap ? timedTap.angle : this._getAimAngle();
      const spread = isBell ? (def.bellSpread ?? 0.065) : (def.bowSpread ?? 0.3);

      if (isBell || timedTap) {
        for (let k = 0; k < 4; k++) {
          const sa = baseAngle + (Math.random() - 0.5) * 0.4;
          const pSpd = 70 + Math.random() * 110;
          this._spawnParticle(
            p.x + Math.cos(baseAngle) * 20,
            p.y + Math.sin(baseAngle) * 20,
            Math.cos(sa) * pSpd,
            Math.sin(sa) * pSpd,
            timedTap ? '#ffe066' : k % 2 === 0 ? '#ffffff' : '#a8f4ff',
            2.4,
            0.22
          );
        }
      }

      const spawnedVolley: Projectile[] = [];
      for (let i = 0; i < count; i++) {
        const offset = (i - (count - 1) / 2) * spread;
        const angle = baseAngle + offset;
        const proj: Projectile = {
          kind: isBell ? 'ride_bell' : 'ride_frost',
          x: p.x + Math.cos(angle) * 18,
          y: p.y + Math.sin(angle) * 18,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          radius: isBell ? 5.2 : 5.5,
          damage: dmg,
          pierce: 1,
          hitSet: new Set(),
          color: timedTap ? '#ffe899' : isBell ? '#e2fcff' : def.color,
          life: isBell ? 1.15 : 1.25
        };
        this.projectiles.push(proj);
        spawnedVolley.push(proj);
      }

      if (timedTap) {
        this._showTimedCymbalFeedback(timedTap.x, timedTap.y, isBell ? 'BELL' : 'RIDE');
      } else {
        this.recentUntimedCymbals.push({
          id: 'ride',
          perfTime: performance.now(),
          level,
          accentMult,
          redeemed: false,
          rideRefs: spawnedVolley
        });
      }
      return;
    }

    // 5. CRASH CYMBAL — Constant-Integral Stretchable Melee Cleave · +25% On-Beat Tap!
    if (id === 'crash') {
      const timedTap = this._consumeTimedTap('crash');
      this._executeCrashCleave(level, accentMult, timedTap, false);
      if (timedTap) {
        this._showTimedCymbalFeedback(timedTap.x, timedTap.y, 'CRASH');
      } else {
        this.recentUntimedCymbals.push({
          id: 'crash',
          perfTime: performance.now(),
          level,
          accentMult,
          redeemed: false
        });
      }
      return;
    }

    // 6. CHINA CYMBAL — Tap-Placed Depth-Peaking Flame Arc · +25% On-Beat Tap!
    if (id === 'china') {
      const timedTap = this._consumeTimedTap('china');
      const timedMult = timedTap ? CYMBAL_TIMED_BONUS : 1.0;
      const angle = timedTap ? timedTap.angle : this._getAimAngle();
      const peakDist = timedTap ? timedTap.depth : DEFAULT_CYMBAL_DEPTH;
      const dmgMult = this._getWeaponDamageMult('china');
      const dmg = def.baseDamage * (1 + (level - 1) * 0.14) * dmgMult * accentMult * timedMult;
      const burnDps = (def.burnDps ?? 20) * (1 + (level - 1) * 0.16) * dmgMult * accentMult * timedMult;
      const burnDuration = (def.burnDuration ?? 3.2) + (level - 1) * 0.35;
      const waveSpeed = def.waveSpeed ?? 370;
      const maxWidth = (def.waveWidth ?? 142) * (1 + (level - 1) * 0.1);
      const maxHalfWidth = maxWidth * 0.5;
      const startOffset = 24;
      const peakTravel = Math.max(48, peakDist - startOffset);
      const totalTravel = peakTravel + Math.max(120, peakTravel * 0.85);
      const life = totalTravel / waveSpeed;
      this.screenShake = Math.max(this.screenShake, timedTap ? 5.6 : 4.2);

      const wave: CrescentWave = {
        x: p.x + Math.cos(angle) * startOffset,
        y: p.y + Math.sin(angle) * startOffset,
        vx: Math.cos(angle) * waveSpeed,
        vy: Math.sin(angle) * waveSpeed,
        angle,
        traveled: 0,
        peakTravel,
        totalTravel,
        maxHalfWidth,
        halfWidth: maxHalfWidth * 0.32,
        bloom: 0,
        damage: dmg,
        burnDps,
        burnDuration,
        color: def.color,
        hitSet: new Set(),
        emberTimer: 0,
        life,
        maxLife: life
      };
      this.crescentWaves.push(wave);

      if (timedTap) {
        this._showTimedCymbalFeedback(timedTap.x, timedTap.y, 'CHINA');
      } else {
        this.recentUntimedCymbals.push({
          id: 'china',
          perfTime: performance.now(),
          level,
          accentMult,
          redeemed: false,
          crescentRef: wave
        });
      }
      return;
    }

    // 7. SPLASH GRENADE — Tap ON the Splash Beat to Snap & Detonate at Cursor (+25%!)
    if (id === 'splash') {
      const timedTap = this._consumeTimedTap('splash');
      this._detonateSplashGrenades(level, accentMult, timedTap);
      if (timedTap) {
        this._showTimedCymbalFeedback(timedTap.x, timedTap.y, 'SPLASH');
      } else {
        this.recentUntimedCymbals.push({
          id: 'splash',
          perfTime: performance.now(),
          level,
          accentMult,
          redeemed: false
        });
      }
      return;
    }

    // 8. HIGH TOM — Ultra-Fast Pinball Ricochet
    if (id === 'hitom') {
      const dmg = def.baseDamage * (1 + (level - 1) * 0.14) * this._getWeaponDamageMult('hitom') * accentMult;
      const bounces = (def.bounces ?? 7) + (level - 1);
      const spd = def.projectileSpeed ?? 690;
      const angle = this._getAimAngle() + (trig.isFill ? (Math.random() - 0.5) * 0.22 : 0);

      this.projectiles.push({
        kind: 'hitom',
        x: p.x + Math.cos(angle) * 20,
        y: p.y + Math.sin(angle) * 20,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        radius: 7.5,
        damage: dmg,
        knockback: def.knockback ?? 32,
        bouncesLeft: bounces,
        lastHit: null,
        hitSet: new Set(),
        color: def.color,
        life: 2.3
      });
      return;
    }

    // 9. MID TOM — Splitting Ricochet
    if (id === 'midtom') {
      const dmg = def.baseDamage * (1 + (level - 1) * 0.14) * this._getWeaponDamageMult('midtom') * accentMult;
      const bounces = (def.bounces ?? 4) + (level - 1);
      const spd = def.projectileSpeed ?? 470;
      const angle = this._getAimAngle() + (trig.isFill ? (Math.random() - 0.5) * 0.22 : 0);

      this.projectiles.push({
        kind: 'midtom',
        x: p.x + Math.cos(angle) * 20,
        y: p.y + Math.sin(angle) * 20,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        radius: 9.5,
        damage: dmg,
        knockback: def.knockback ?? 115,
        bouncesLeft: bounces,
        canSplit: true,
        lastHit: null,
        hitSet: new Set(),
        color: def.color,
        life: 2.3
      });
      return;
    }

    // 10. FLOOR TOM — Slow Heavy Pushback Cannonball
    if (id === 'lotom') {
      const dmgMult = this._getWeaponDamageMult('lotom');
      const dmg = def.baseDamage * (1 + (level - 1) * 0.15) * dmgMult * accentMult;
      const quakeDmg = (def.quakeDamage ?? 26) * (1 + (level - 1) * 0.15) * dmgMult * accentMult;
      const quakeRadius = (def.quakeRadius ?? 82) * (1 + (level - 1) * 0.1);
      const bounces = (def.bounces ?? 3) + (level - 1);
      const spd = def.projectileSpeed ?? 295;
      const angle = this._getAimAngle() + (trig.isFill ? (Math.random() - 0.5) * 0.25 : 0);

      this.projectiles.push({
        kind: 'lotom',
        x: p.x + Math.cos(angle) * 22,
        y: p.y + Math.sin(angle) * 22,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        radius: 13,
        damage: dmg,
        knockback: def.knockback ?? 265,
        quakeDamage: quakeDmg,
        quakeRadius,
        quakeKnockback: def.quakeKnockback ?? 185,
        bouncesLeft: bounces,
        lastHit: null,
        hitSet: new Set(),
        color: def.color,
        life: 2.8
      });
    }
  }

  private _getHiHatRadii(level = this.tracks.hihat.level): { innerR: number; outerR: number } {
    const def = WEAPON_DEFS.hihat;
    const innerR = (def.clampRadius ?? 78) * (1 + (level - 1) * 0.08);
    return { innerR, outerR: innerR * 2 };
  }

  private _triggerHiHatOpenCloseClamp(level: number, accentMult: number): void {
    const p = this.player;
    const def = WEAPON_DEFS.hihat;
    const { innerR, outerR } = this._getHiHatRadii(level);

    // Contract all ringing Open Hi-Hat shards (out up to 2d) sharply inward onto ring d!
    for (const sh of this.suspendedShards) {
      const startR = Math.max(innerR + 18, Math.min(outerR, sh.r));
      this.clampShards.push({
        ang: sh.ang,
        startR,
        targetR: innerR,
        r: startR,
        life: 0.19,
        maxLife: 0.19
      });
      this.chokeTrails.push({
        x1: p.x + Math.cos(sh.ang) * startR,
        y1: p.y + Math.sin(sh.ang) * startR,
        x2: p.x + Math.cos(sh.ang) * innerR,
        y2: p.y + Math.sin(sh.ang) * innerR,
        life: 0.21,
        maxLife: 0.21
      });
    }
    this.suspendedShards = [];

    // Bright reinforced ring flash at inner diameter d as the 2d diffusion collapses onto it
    this.clampJaws.push({
      mode: 'ring_line',
      radius: innerR + 12,
      startRadius: innerR + 12,
      targetRadius: innerR,
      angle: this._getAimAngle(),
      life: 0.24,
      maxLife: 0.24,
      strong: true
    });

    const clampDmg =
      (def.clampDamage ?? 16) * 0.9 * (1 + (level - 1) * 0.14) * this._getWeaponDamageMult('hihat') * accentMult;
    this.screenShake = Math.max(this.screenShake, 2.0);

    // Contraction damage across the d..2d band — ZERO freezing/rooting, ZERO pushback!
    let hitAny = false;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const dist = Math.hypot(e.x - p.x, e.y - p.y);
      if (dist >= innerR - e.radius - 12 && dist <= outerR + e.radius) {
        hitAny = true;
        this._damageEnemy(e, clampDmg, '#d6fff8');
      }
    }

    if (hitAny) {
      this.floatingTexts.push({
        x: p.x,
        y: p.y - 68,
        text: 'CHK!',
        color: '#d6fff8',
        life: 0.36,
        maxLife: 0.36
      });
    }
  }

  private _lobSplashGrenade(level: number, travelTime: number): void {
    const p = this.player;
    const def = WEAPON_DEFS.splash;
    const angle = this._getAimAngle();
    const dist = DEFAULT_CYMBAL_DEPTH;
    this.grenades.push({
      startX: p.x,
      startY: p.y,
      targetX: p.x + Math.cos(angle) * dist,
      targetY: p.y + Math.sin(angle) * dist,
      x: p.x,
      y: p.y,
      elapsed: 0,
      duration: Math.max(0.28, travelTime),
      blastRadius: (def.blastRadius ?? 110) * (1 + (level - 1) * 0.1),
      damage: def.baseDamage * (1 + (level - 1) * 0.14) * this._getWeaponDamageMult('splash'),
      color: def.color
    });
  }

  private _detonateSplashGrenades(level: number, accentMult: number, timedTap: TimedTap | null): void {
    const timedMult = timedTap ? CYMBAL_TIMED_BONUS : 1.0;
    let detonated = false;
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      if (g.elapsed >= g.duration * 0.5) {
        if (timedTap) {
          this.ricochetBeams.push({
            x1: g.x,
            y1: g.y,
            x2: timedTap.x,
            y2: timedTap.y,
            color: '#ffe066',
            life: 0.24,
            maxLife: 0.24
          });
          g.targetX = timedTap.x;
          g.targetY = timedTap.y;
          g.color = '#ffe066';
        }
        this._explodeGrenade(g, accentMult * timedMult, Boolean(timedTap));
        this.grenades.splice(i, 1);
        detonated = true;
      }
    }
    if (!detonated) {
      const p = this.player;
      const def = WEAPON_DEFS.splash;
      const angle = timedTap ? timedTap.angle : this._getAimAngle();
      const targetX = timedTap ? timedTap.x : p.x + Math.cos(angle) * DEFAULT_CYMBAL_DEPTH;
      const targetY = timedTap ? timedTap.y : p.y + Math.sin(angle) * DEFAULT_CYMBAL_DEPTH;
      this._explodeGrenade(
        {
          targetX,
          targetY,
          blastRadius: (def.blastRadius ?? 110) * (1 + (level - 1) * 0.1),
          damage: def.baseDamage * (1 + (level - 1) * 0.14) * this._getWeaponDamageMult('splash'),
          color: timedTap ? '#ffe066' : def.color
        },
        accentMult * timedMult,
        Boolean(timedTap)
      );
    }
  }

  private _explodeGrenade(
    g: Pick<Grenade, 'targetX' | 'targetY' | 'blastRadius' | 'damage' | 'color'>,
    accentMult = 1.0,
    isTimed = false
  ): void {
    this.screenShake = Math.max(this.screenShake, isTimed ? 7.8 : 6.4);
    this.shockwaves.push({
      x: g.targetX,
      y: g.targetY,
      radius: 12,
      maxRadius: g.blastRadius,
      color: g.color,
      alpha: 1,
      baseAlpha: 1,
      thick: true
    });

    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 75 + Math.random() * 185;
      this._spawnParticle(
        g.targetX,
        g.targetY,
        Math.cos(a) * spd,
        Math.sin(a) * spd,
        i % 2 === 0 ? '#ffffff' : g.color,
        3.5,
        0.38
      );
    }

    for (const e of this.enemies) {
      if (e.dead) continue;
      const dx = e.x - g.targetX;
      const dy = e.y - g.targetY;
      const dist = Math.hypot(dx, dy);
      if (dist <= g.blastRadius + e.radius) {
        this._damageEnemy(e, g.damage * accentMult, g.color);
        const nx = dist > 0.01 ? dx / dist : 1;
        const ny = dist > 0.01 ? dy / dist : 0;
        e.kbX += nx * 85;
        e.kbY += ny * 85;
      }
    }

    this.floatingTexts.push({
      x: g.targetX,
      y: g.targetY - 24,
      text: isTimed ? 'BOOM! +25%' : 'BOOM!',
      color: isTimed ? '#ffe066' : '#ff9be0',
      life: 0.48,
      maxLife: 0.48
    });
  }

  private _getAimAngle(): number {
    const p = this.player;
    if (this.mouse.active) {
      const dx = this.mouse.x - this.width / 2;
      const dy = this.mouse.y - this.height / 2;
      const dist = Math.hypot(dx, dy);
      if (dist > 4) {
        p.facingAngle = Math.atan2(dy, dx);
      }
    }
    return p.facingAngle;
  }

  private _getNearestEnemies(
    count: number,
    fromX = this.player.x,
    fromY = this.player.y,
    excludeSet: Set<Enemy> | null = null,
    maxDist = Infinity
  ): Enemy[] {
    const maxD2 = maxDist * maxDist;
    const scored: Array<{ e: Enemy; d2: number }> = [];
    for (const e of this.enemies) {
      if (e.dead || (excludeSet && excludeSet.has(e))) continue;
      const d2 = (e.x - fromX) ** 2 + (e.y - fromY) ** 2;
      if (d2 <= maxD2) {
        scored.push({ e, d2 });
      }
    }
    scored.sort((a, b) => a.d2 - b.d2);
    return scored.slice(0, count).map((s) => s.e);
  }

  private _normalizeAngle(a: number): number {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  private _getActiveBonusEnemies(): Enemy[] {
    return this.enemies.filter((e) => !e.dead && e.kind === 'bonus');
  }

  private _pickNextBonusRarity(): RarityId {
    const roll = Math.random();
    const prog = this.bonusesWon + Math.floor(this.elapsedTime / 45);
    if (prog < 2) {
      return roll < 0.72 ? 'common' : 'uncommon';
    }
    if (prog < 5) {
      if (roll < 0.28) return 'common';
      if (roll < 0.76) return 'uncommon';
      return 'rare';
    }
    if (prog < 9) {
      if (roll < 0.14) return 'uncommon';
      if (roll < 0.56) return 'rare';
      if (roll < 0.88) return 'epic';
      return 'legendary';
    }
    if (roll < 0.16) return 'rare';
    if (roll < 0.58) return 'epic';
    return 'legendary';
  }

  private _spawnStaggeredBonus(): void {
    const rarity = this._pickNextBonusRarity();
    const active = this._getActiveBonusEnemies();
    let angle = Math.random() * Math.PI * 2;
    if (active.length > 0) {
      let bestAngle = angle;
      let bestMinDiff = -1;
      for (let attempt = 0; attempt < 8; attempt++) {
        const cand = Math.random() * Math.PI * 2;
        let minDiff = Math.PI;
        for (const b of active) {
          const bAng = Math.atan2(b.y - this.player.y, b.x - this.player.x);
          minDiff = Math.min(minDiff, Math.abs(this._normalizeAngle(cand - bAng)));
        }
        if (minDiff > bestMinDiff) {
          bestMinDiff = minDiff;
          bestAngle = cand;
        }
      }
      angle = bestAngle;
    }
    this._spawnEnemy('bonus', rarity, angle);
  }

  private _spawnEnemy(
    forcedKind: EnemyKind | null = null,
    bonusRarityId: RarityId | null = null,
    forcedAngle: number | null = null
  ): void {
    const p = this.player;
    const angle = forcedAngle !== null ? forcedAngle : Math.random() * Math.PI * 2;

    const halfW = this.width * 0.5;
    const halfH = this.height * 0.5;
    const edgeDist = Math.hypot(halfW * Math.cos(angle), halfH * Math.sin(angle));

    const activeBonusCount = forcedKind === 'bonus' ? this._getActiveBonusEnemies().length : 0;
    const minDim = Math.min(this.width, this.height);
    const baseOrbitR = Math.max(158, Math.min(238, minDim * 0.37));
    const orbitRadius = baseOrbitR + ((activeBonusCount % 3) - 1) * 24;
    const orbitDir = activeBonusCount % 2 === 0 ? 1 : -1;
    const orbitSpeed = 0.24 + (activeBonusCount % 3) * 0.05;
    const maxExpireTimer = this.bonusesWon === 0 ? 21.0 : this.bonusesWon === 1 ? 18.0 : 15.5;

    const spawnDist = forcedKind === 'bonus' ? orbitRadius + 46 : Math.max(370, edgeDist + 75);

    const x = p.x + Math.cos(angle) * spawnDist;
    const y = p.y + Math.sin(angle) * spawnDist;

    const mins = this.elapsedTime / 60;
    // Pure-stationary simulator-tuned difficulty curve (readable speeds, tight starter parity, real 3–5m skill ramp!)
    const hpScale = 1 + mins * 0.54 + Math.pow(mins, 1.9) * 0.39 + this.bonusesWon * 0.12;

    let kind: EnemyKind;
    if (forcedKind) {
      kind = forcedKind;
    } else {
      const roll = Math.random();
      if (this.elapsedTime > 67 && roll < 0.26) kind = 'dasher';
      else if (this.elapsedTime > 52 && roll < 0.5) kind = 'brute';
      else kind = 'swarmer';
    }

    const rarityDef = kind === 'bonus' ? RARITY_TIERS[bonusRarityId ?? 'common'] : null;
    const baseBonusHp = 71 + this.bonusesWon * 46 + mins * 42;
    const bonusHp = rarityDef ? baseBonusHp * rarityDef.hpMult : baseBonusHp;

    const configs: Record<EnemyKind, { radius: number; hp: number; speed: number; damage: number; color: string }> = {
      swarmer: { radius: 15, hp: 64 * hpScale, speed: 20 + Math.min(26, mins * 5.5), damage: 10, color: '#ff3b7f' },
      brute: { radius: 23, hp: 162 * hpScale, speed: 14 + Math.min(18, mins * 3.75), damage: 28, color: '#ff6b4a' },
      dasher: { radius: 16, hp: 145 * hpScale, speed: 21 + Math.min(24, mins * 4.9), damage: 16, color: '#ff9e44' },
      bonus: {
        radius: 25,
        hp: bonusHp,
        speed: 0,
        damage: 0,
        color: rarityDef ? rarityDef.color : '#e6edf7'
      }
    };

    const c = configs[kind];
    this.enemies.push({
      kind,
      bonusRarity: rarityDef ? rarityDef.id : null,
      bonusLabel: rarityDef ? rarityDef.shortLabel : '★ COMMON',
      x,
      y,
      kbX: 0,
      kbY: 0,
      radius: c.radius,
      hp: c.hp,
      maxHp: c.hp,
      speed: c.speed,
      damage: c.damage,
      color: c.color,
      hitFlash: 0,
      dashBoost: 1,
      chillTimer: 0,
      chillStacks: 0,
      freezeTimer: 0,
      rootTimer: 0,
      burnTimer: 0,
      burnDps: 0,
      burnTickTimer: 0,
      spin: Math.random() * Math.PI * 2,
      dead: false,
      ...(kind === 'bonus'
        ? {
            orbitRadius,
            orbitAngle: angle,
            orbitDir,
            orbitSpeed,
            expireTimer: maxExpireTimer,
            maxExpireTimer
          }
        : {})
    });

    if (kind === 'bonus' && rarityDef) {
      this.floatingTexts.push({
        x,
        y: y - 34,
        text: `${rarityDef.shortLabel}!`,
        color: rarityDef.color,
        life: 1.4,
        maxLife: 1.4
      });
    }
  }

  private _damageEnemy(enemy: Enemy, amount: number, color: string, isDot = false): void {
    if (enemy.dead) return;
    enemy.hp -= amount;
    if (!isDot) {
      enemy.hitFlash = 1.0;

      this.hitRings.push({
        x: enemy.x,
        y: enemy.y,
        radius: enemy.radius * 0.75,
        maxRadius: enemy.radius + (enemy.kind === 'bonus' ? 28 : 14),
        color: enemy.kind === 'bonus' ? '#ffffff' : color,
        life: 0.22,
        maxLife: 0.22,
        lineWidth: enemy.kind === 'bonus' ? 4 : 2.2
      });
    }

    this.floatingTexts.push({
      x: enemy.x + (Math.random() - 0.5) * 14,
      y: enemy.y - enemy.radius - (enemy.kind === 'bonus' ? 24 : 8),
      text: Math.max(1, Math.round(amount)).toString(),
      color: isDot ? '#ffae42' : enemy.kind === 'bonus' ? '#ffffff' : color,
      life: isDot ? 0.36 : 0.46,
      maxLife: isDot ? 0.36 : 0.46
    });

    const sparkCount = isDot ? 2 : enemy.kind === 'bonus' ? 7 : 3;
    for (let i = 0; i < sparkCount; i++) {
      const a = isDot ? -Math.PI / 2 + (Math.random() - 0.5) * 1.1 : Math.random() * Math.PI * 2;
      const spd = isDot ? 35 + Math.random() * 55 : 65 + Math.random() * 135;
      this._spawnParticle(
        enemy.x + (Math.random() - 0.5) * enemy.radius,
        enemy.y + (Math.random() - 0.5) * enemy.radius,
        Math.cos(a) * spd,
        Math.sin(a) * spd,
        isDot ? (i % 2 === 0 ? '#ff6e24' : '#ffe066') : enemy.kind === 'bonus' && i % 2 === 0 ? '#ffffff' : color,
        isDot ? 2.6 : enemy.kind === 'bonus' ? 3.2 : 2.4,
        isDot ? 0.32 : 0.24
      );
    }

    if (enemy.hp <= 0) {
      enemy.dead = true;
      this.kills++;

      const burstCount = enemy.kind === 'bonus' ? 28 : 8;
      for (let i = 0; i < burstCount; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 70 + Math.random() * 185;
        this._spawnParticle(enemy.x, enemy.y, Math.cos(a) * spd, Math.sin(a) * spd, enemy.color, 3.4, 0.38);
      }

      if (enemy.kind === 'bonus') {
        this.bonusesWon++;
        this.pendingBonusQueue.push(enemy.bonusRarity ?? 'common');
        const remaining = this._getActiveBonusEnemies().length;
        const pacedFloor = 9.4 + Math.min(8.0, this.bonusesWon * 0.55);
        if (remaining === 0) {
          this.bonusSpawnTimer = Math.max(pacedFloor, Math.min(this.bonusSpawnTimer, pacedFloor + 1.2));
        } else if (remaining < 3) {
          this.bonusSpawnTimer = Math.max(pacedFloor * 1.25, Math.min(this.bonusSpawnTimer, pacedFloor * 1.5));
        }
      }
    }
  }

  private _spawnParticle(x: number, y: number, vx: number, vy: number, color: string, size: number, life: number): void {
    if (this.particles.length > 260) return;
    this.particles.push({ x, y, vx, vy, color, size, life, maxLife: life });
  }

  private _frame(now: number): void {
    const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;
    this._syncCanvasSize();

    if (this.state === 'playing') {
      const dueEvents = this.audio.consumeDueEvents();
      for (const evt of dueEvents) {
        this._onBeatStepTriggered(evt);
      }
      this._update(dt);
    } else if (this.state === 'bonus' || this.state === 'starter') {
      // Keep the music & visual beat pulse grooving continuously through Starter Draft & Bonus picks (NO time limit!)
      this.beatPulse = Math.max(0, this.beatPulse - dt * 3.8);
      this.kickPulse = Math.max(0, this.kickPulse - dt * 4.5);
      for (let i = 0; i < STEPS_PER_BAR; i++) {
        this.stepFlash[i] = Math.max(0, this.stepFlash[i] - dt * 4.2);
      }
      const dueEvents = this.audio.consumeDueEvents();
      for (const evt of dueEvents) {
        this._onBeatStepDuringModal(evt);
      }
    }

    this._render();
    requestAnimationFrame((t) => this._frame(t));
  }

  private _onBeatStepDuringModal(event: AudioStepEvent): void {
    const { step, bar, time, stepDur, triggers, isSubBeat } = event;

    if (!isSubBeat) {
      this.activeStep = step;
      this.activeBar = bar;
      this.activeStepAudioTime = time;
      this.activeStepDur = stepDur;
      this.stepFlash[step] = 1.0;

      if (isOnBeat(step)) {
        this.beatPulse = step === 0 ? 1.0 : 0.62;
      }
      if (triggers.some((t) => t.type === 'kick')) {
        this.kickPulse = 0.85;
      }

      if (this.viewBar === null && bar !== this.lastRenderedBar) {
        this._renderSequencerUI();
      } else {
        this._highlightSequencerColumn(step, bar);
      }
    }

    const displayBar = this.viewBar !== null ? this.viewBar : this.activeBar;
    if (displayBar === bar && triggers.length > 0) {
      for (const trig of triggers) {
        if (trig.silent) continue;
        this._flashRatchetBar(trig.type, step, trig.subIndex ?? 0);
      }
    }
  }

  private _update(dt: number): void {
    this.elapsedTime += dt;
    const p = this.player;

    this.beatPulse = Math.max(0, this.beatPulse - dt * 3.8);
    this.kickPulse = Math.max(0, this.kickPulse - dt * 4.5);
    this.screenShake = Math.max(0, this.screenShake - dt * 26);
    for (let i = 0; i < STEPS_PER_BAR; i++) {
      this.stepFlash[i] = Math.max(0, this.stepFlash[i] - dt * 4.2);
    }

    // Hero is anchored at the center of the arena — pure aim & on-beat Cymbal timing!
    p.x = 0;
    p.y = 0;
    p.vx = 0;
    p.vy = 0;

    this._getAimAngle();

    if (p.invulnTimer > 0) p.invulnTimer -= dt;
    if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt * 5);

    const nowPerf = performance.now();
    for (let i = this.recentUntimedCymbals.length - 1; i >= 0; i--) {
      if (nowPerf - this.recentUntimedCymbals[i].perfTime > CYMBAL_TAP_LATE_MS + 40) {
        this.recentUntimedCymbals.splice(i, 1);
      }
    }

    const mins = this.elapsedTime / 60;
    const regularCount = this.enemies.filter((e) => !e.dead && e.kind !== 'bonus').length;
    const maxRegular = Math.min(44, 8 + Math.floor(this.elapsedTime / 7) + this.bonusesWon * 2);
    const spawnInterval = Math.max(0.52, 3.52 - mins * 0.47 - this.bonusesWon * 0.03);
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && regularCount < maxRegular) {
      this.spawnTimer = spawnInterval;
      const batchSize = mins >= 4.1 ? 3 : mins >= 2.3 ? 2 : 1;
      for (let b = 0; b < batchSize && regularCount + b < maxRegular; b++) {
        this._spawnEnemy();
      }
    }

    // Staggered rarity-colored Bonus Orbiters (paced cooldown for steady 8–14 upgrade progression)
    const activeBonusCount = this._getActiveBonusEnemies().length;
    if (activeBonusCount < 3) {
      this.bonusSpawnTimer -= dt;
      if (this.bonusSpawnTimer <= 0) {
        this._spawnStaggeredBonus();
        const extra = Math.min(8.5, this.bonusesWon * 0.55);
        this.bonusSpawnTimer =
          activeBonusCount === 0
            ? 10.4 + extra
            : 13.6 + extra * 1.25 + Math.min(5.0, this.bonusesWon * 0.45);
      }
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.dead) {
        this.enemies.splice(i, 1);
        continue;
      }

      e.hitFlash = Math.max(0, e.hitFlash - dt * 5.2);
      e.dashBoost = Math.max(1, e.dashBoost - dt * 3.5);
      if (e.freezeTimer > 0) e.freezeTimer -= dt;
      if (e.rootTimer > 0) e.rootTimer -= dt;
      if (e.chillTimer > 0) {
        e.chillTimer -= dt;
        if (e.chillTimer <= 0) e.chillStacks = 0;
      }

      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        e.burnTickTimer -= dt;
        if (Math.random() < dt * 11) {
          this._spawnParticle(
            e.x + (Math.random() - 0.5) * e.radius * 1.4,
            e.y + (Math.random() - 0.5) * e.radius,
            (Math.random() - 0.5) * 26,
            -42 - Math.random() * 48,
            Math.random() < 0.5 ? '#ff551a' : '#ffcf40',
            2.5,
            0.34
          );
        }
        if (e.burnTickTimer <= 0) {
          e.burnTickTimer = 0.35;
          this._damageEnemy(e, e.burnDps * 0.35, '#ff6e24', true);
          if (e.dead) {
            this.enemies.splice(i, 1);
            continue;
          }
        }
      }

      const isImmobilized = e.freezeTimer > 0 || e.rootTimer > 0;
      const chillMult = isImmobilized ? 0.0 : e.chillTimer > 0 ? 0.44 : 1.0;
      e.spin += dt * (e.kind === 'bonus' ? 1.8 : 0.6) * (e.freezeTimer > 0 ? 0.05 : 1);

      if (e.kind === 'bonus') {
        e.expireTimer = (e.expireTimer ?? 14.0) - dt;
        if (e.expireTimer <= 0) {
          for (let k = 0; k < 14; k++) {
            const a = (k / 14) * Math.PI * 2;
            const spd = 45 + Math.random() * 95;
            this._spawnParticle(e.x, e.y, Math.cos(a) * spd, Math.sin(a) * spd, e.color, 2.8, 0.36);
          }
          this.floatingTexts.push({
            x: e.x,
            y: e.y - 14,
            text: 'EXPIRED!',
            color: '#ff6b8b',
            life: 0.9,
            maxLife: 0.9
          });
          this.enemies.splice(i, 1);
          if (this._getActiveBonusEnemies().length === 0) {
            this.bonusSpawnTimer = Math.min(this.bonusSpawnTimer, 3.8);
          }
          continue;
        }

        const dir = e.orbitDir ?? 1;
        const spd = e.orbitSpeed ?? 0.55;
        e.orbitAngle = (e.orbitAngle ?? Math.atan2(e.y - p.y, e.x - p.x)) + dir * spd * dt * chillMult;
        const targetR = e.orbitRadius ?? 205;
        const tx = p.x + Math.cos(e.orbitAngle) * targetR;
        const ty = p.y + Math.sin(e.orbitAngle) * targetR;
        const pull = Math.min(1, dt * 4.5);
        e.x += (tx - e.x) * pull + e.kbX * dt;
        e.y += (ty - e.y) * pull + e.kbY * dt;
        e.kbX *= Math.pow(0.04, dt);
        e.kbY *= Math.pow(0.04, dt);
        continue;
      }

      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;

      const moveSpd = e.speed * e.dashBoost * chillMult;
      e.x += ((dx / dist) * moveSpd + e.kbX) * dt;
      e.y += ((dy / dist) * moveSpd + e.kbY) * dt;
      e.kbX *= Math.pow(0.04, dt);
      e.kbY *= Math.pow(0.04, dt);

      for (let j = i - 1; j >= Math.max(0, i - 12); j--) {
        const o = this.enemies[j];
        if (o.dead || o.kind === 'bonus') continue;
        const sdx = e.x - o.x;
        const sdy = e.y - o.y;
        const sdist = Math.hypot(sdx, sdy);
        const minDist = e.radius + o.radius;
        if (sdist > 0.01 && sdist < minDist) {
          const push = (minDist - sdist) * 0.35;
          const nx = sdx / sdist;
          const ny = sdy / sdist;
          e.x += nx * push;
          e.y += ny * push;
          o.x -= nx * push;
          o.y -= ny * push;
        }
      }

      if (dist < p.radius + e.radius - 2) {
        p.hp = Math.max(0, p.hp - e.damage);
        p.hitFlash = 1.0;
        this.screenShake = Math.max(this.screenShake, 6 + e.damage * 0.18);
        if (p.invulnTimer <= 0) {
          this.audio.playPlayerHit();
          p.invulnTimer = 0.08;
        }

        // Enemy expires immediately on impact after delivering its damage
        e.dead = true;
        this.hitRings.push({
          x: e.x,
          y: e.y,
          radius: e.radius * 0.5,
          maxRadius: e.radius + 26,
          color: '#ff3b5c',
          life: 0.24,
          maxLife: 0.24,
          lineWidth: 3.2
        });
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
          const spd = 75 + Math.random() * 145;
          this._spawnParticle(
            e.x,
            e.y,
            Math.cos(a) * spd,
            Math.sin(a) * spd,
            k % 2 === 0 ? e.color : '#ff3b5c',
            3.2,
            0.34
          );
        }
        this.floatingTexts.push({
          x: p.x + (Math.random() - 0.5) * 18,
          y: p.y - p.radius - 12,
          text: `-${e.damage} HP`,
          color: '#ff4b6e',
          life: 0.78,
          maxLife: 0.78
        });
        this.enemies.splice(i, 1);

        if (p.hp <= 0) {
          this._triggerGameOver();
          return;
        }
        continue;
      }
    }

    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.elapsed += dt;
      const t = Math.min(1, g.elapsed / g.duration);
      g.x = g.startX + (g.targetX - g.startX) * t;
      g.y = g.startY + (g.targetY - g.startY) * t;
      if (g.elapsed > g.duration * 1.45) {
        this._explodeGrenade(g, 1.0);
        this.grenades.splice(i, 1);
      }
    }

    for (let i = this.crescentWaves.length - 1; i >= 0; i--) {
      const cw = this.crescentWaves[i];
      const stepDist = Math.hypot(cw.vx * dt, cw.vy * dt);
      cw.x += cw.vx * dt;
      cw.y += cw.vy * dt;
      cw.traveled += stepDist;
      cw.life -= dt;
      if (cw.life <= 0 || cw.traveled >= cw.totalTravel) {
        this.crescentWaves.splice(i, 1);
        continue;
      }

      let scale: number;
      if (cw.traveled <= cw.peakTravel) {
        const u = Math.max(0, Math.min(1, cw.traveled / cw.peakTravel));
        scale = 0.32 + 0.68 * Math.sin(u * Math.PI * 0.5);
      } else {
        const v = Math.max(0, Math.min(1, (cw.traveled - cw.peakTravel) / Math.max(1, cw.totalTravel - cw.peakTravel)));
        scale = 1.0 - 0.78 * (v * v);
      }
      cw.halfWidth = cw.maxHalfWidth * scale;
      cw.bloom = Math.max(0, 1 - Math.abs(cw.traveled - cw.peakTravel) / 68);

      const perpX = -Math.sin(cw.angle);
      const perpY = Math.cos(cw.angle);
      cw.emberTimer -= dt;
      if (cw.emberTimer <= 0) {
        cw.emberTimer = 0.032;
        const offset = (Math.random() * 2 - 1) * cw.halfWidth * 0.9;
        this._spawnParticle(
          cw.x + perpX * offset,
          cw.y + perpY * offset,
          -cw.vx * 0.16 + (Math.random() - 0.5) * 40,
          -cw.vy * 0.16 + (Math.random() - 0.5) * 40,
          Math.random() < 0.5 ? '#ff4d1a' : '#ffcf40',
          3.1,
          0.32
        );
      }

      const ax = cw.x - perpX * cw.halfWidth;
      const ay = cw.y - perpY * cw.halfWidth;
      const bx = cw.x + perpX * cw.halfWidth;
      const by = cw.y + perpY * cw.halfWidth;
      const segDx = bx - ax;
      const segDy = by - ay;
      const segL2 = segDx * segDx + segDy * segDy || 1;

      for (const e of this.enemies) {
        if (e.dead || cw.hitSet.has(e)) continue;
        const t = Math.max(0, Math.min(1, ((e.x - ax) * segDx + (e.y - ay) * segDy) / segL2));
        const px = ax + segDx * t;
        const py = ay + segDy * t;
        if (Math.hypot(e.x - px, e.y - py) <= e.radius + 15) {
          cw.hitSet.add(e);
          this._damageEnemy(e, cw.damage, cw.color);
          e.burnTimer = Math.max(e.burnTimer, cw.burnDuration);
          e.burnDps = Math.max(e.burnDps, cw.burnDps);
          e.burnTickTimer = Math.min(e.burnTickTimer || 0.25, 0.25);
          e.kbX += Math.cos(cw.angle) * 65;
          e.kbY += Math.sin(cw.angle) * 65;
        }
      }
    }

    for (let i = this.suspendedShards.length - 1; i >= 0; i--) {
      const sh = this.suspendedShards[i];
      sh.life -= dt;
      sh.r += (sh.targetR - sh.r) * Math.min(1, dt * 14);
      sh.ang += dt * 1.45;
      sh.spin += dt * 12;
      sh.x = p.x + Math.cos(sh.ang) * sh.r;
      sh.y = p.y + Math.sin(sh.ang) * sh.r;

      sh.tickTimer -= dt;
      if (sh.tickTimer <= 0) {
        sh.tickTimer = 0.16;
        for (const e of this.enemies) {
          if (e.dead) continue;
          if (Math.hypot(e.x - sh.x, e.y - sh.y) <= e.radius + 14) {
            this._damageEnemy(e, sh.dmg, '#7efce0');
          }
        }
      }
      if (sh.life <= 0) this.suspendedShards.splice(i, 1);
    }

    for (let i = this.clampJaws.length - 1; i >= 0; i--) {
      const cj = this.clampJaws[i];
      cj.life -= dt;
      const t = Math.max(0, cj.life / cj.maxLife);
      // Both bracket & ring_line snap tightly onto targetRadius (never collapsing past the ring)
      cj.radius = cj.targetRadius + (cj.startRadius - cj.targetRadius) * t * t;
      if (cj.life <= 0) this.clampJaws.splice(i, 1);
    }

    for (let i = this.clampShards.length - 1; i >= 0; i--) {
      const cs = this.clampShards[i];
      cs.life -= dt;
      const progress = 1 - Math.max(0, cs.life / cs.maxLife);
      const ease = 1 - Math.pow(1 - progress, 3);
      cs.r = cs.startR + (cs.targetR - cs.startR) * ease;
      if (cs.life <= 0) this.clampShards.splice(i, 1);
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      proj.x += proj.vx * dt;
      proj.y += proj.vy * dt;
      proj.life -= dt;

      if (
        proj.maxRange !== undefined &&
        proj.originX !== undefined &&
        proj.originY !== undefined &&
        Math.hypot(proj.x - proj.originX, proj.y - proj.originY) >= proj.maxRange
      ) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (proj.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }

      const isTom = proj.kind === 'hitom' || proj.kind === 'midtom' || proj.kind === 'lotom';
      let consumed = false;

      for (const e of this.enemies) {
        if (e.dead) continue;
        if (isTom) {
          if (proj.lastHit === e) continue;
        } else if (proj.hitSet.has(e)) {
          continue;
        }

        const dist = Math.hypot(e.x - proj.x, e.y - proj.y);
        if (dist <= e.radius + proj.radius) {
          this._damageEnemy(e, proj.damage, proj.color);

          if (isTom && proj.knockback) {
            const pSpd = Math.hypot(proj.vx, proj.vy) || 1;
            const resist = e.kind === 'bonus' ? 0.35 : e.kind === 'brute' ? 0.55 : 1.0;
            e.kbX += (proj.vx / pSpd) * proj.knockback * resist;
            e.kbY += (proj.vy / pSpd) * proj.knockback * resist;
          }

          if (proj.kind === 'ride_frost' || proj.kind === 'ride_bell') {
            const rideDef = WEAPON_DEFS.ride;
            e.chillTimer = rideDef.chillDuration ?? 2.3;
            e.chillStacks = (e.chillStacks || 0) + 1;
            if (e.chillStacks >= 3) {
              e.freezeTimer = rideDef.freezeDuration ?? 1.45;
              e.chillStacks = 0;
              this.floatingTexts.push({
                x: e.x,
                y: e.y - e.radius - 20,
                text: 'FROZEN!',
                color: '#ccf8ff',
                life: 0.65,
                maxLife: 0.65
              });
            }
          }

          if (isTom && (proj.bouncesLeft ?? 0) > 0) {
            proj.bouncesLeft = (proj.bouncesLeft ?? 1) - 1;
            proj.lastHit = e;
            proj.hitSet.add(e);

            if (proj.kind === 'lotom') {
              const qRad = proj.quakeRadius ?? 82;
              const qDmg = proj.quakeDamage ?? 26;
              this.shockwaves.push({
                x: e.x,
                y: e.y,
                radius: 8,
                maxRadius: qRad,
                color: proj.color,
                alpha: 0.92,
                baseAlpha: 0.92,
                thick: false
              });
              for (const o of this.enemies) {
                if (o.dead || o === e) continue;
                const qdx = o.x - e.x;
                const qdy = o.y - e.y;
                const qdist = Math.hypot(qdx, qdy);
                if (qdist <= qRad + o.radius) {
                  this._damageEnemy(o, qDmg, proj.color);
                  const qnx = qdist > 0.01 ? qdx / qdist : 1;
                  const qny = qdist > 0.01 ? qdy / qdist : 0;
                  const qResist = o.kind === 'bonus' ? 0.35 : o.kind === 'brute' ? 0.55 : 1.0;
                  o.kbX += qnx * (proj.quakeKnockback ?? 185) * qResist;
                  o.kbY += qny * (proj.quakeKnockback ?? 185) * qResist;
                }
              }
            }

            if (proj.kind === 'midtom' && proj.canSplit) {
              proj.canSplit = false;
              const targets = this._getNearestEnemies(2, e.x, e.y, new Set([e]), 440);
              const spd = Math.hypot(proj.vx, proj.vy) * 1.04;

              if (targets[0]) {
                const a1 = Math.atan2(targets[0].y - proj.y, targets[0].x - proj.x);
                proj.vx = Math.cos(a1) * spd;
                proj.vy = Math.sin(a1) * spd;
                proj.radius = 7.5;
                proj.life = Math.max(proj.life, 1.05);
                this.ricochetBeams.push({
                  x1: e.x,
                  y1: e.y,
                  x2: targets[0].x,
                  y2: targets[0].y,
                  color: proj.color,
                  life: 0.28,
                  maxLife: 0.28
                });
              } else {
                consumed = true;
              }

              const splitTarget = targets[1] ?? targets[0];
              if (splitTarget) {
                const baseAng = Math.atan2(splitTarget.y - proj.y, splitTarget.x - proj.x);
                const a2 = targets[1] ? baseAng : baseAng + 0.45;
                this.projectiles.push({
                  kind: 'midtom',
                  x: e.x,
                  y: e.y,
                  vx: Math.cos(a2) * spd,
                  vy: Math.sin(a2) * spd,
                  radius: 7.5,
                  damage: proj.damage * 0.85,
                  knockback: (proj.knockback ?? 115) * 0.8,
                  bouncesLeft: proj.bouncesLeft,
                  canSplit: false,
                  lastHit: e,
                  hitSet: new Set([e]),
                  color: '#ff96ff',
                  life: 1.05
                });
                if (targets[1]) {
                  this.ricochetBeams.push({
                    x1: e.x,
                    y1: e.y,
                    x2: targets[1].x,
                    y2: targets[1].y,
                    color: '#ff96ff',
                    life: 0.28,
                    maxLife: 0.28
                  });
                }
              }
            } else {
              let nextTarget = this._getNearestEnemies(1, e.x, e.y, proj.hitSet, 440)[0];
              if (!nextTarget) {
                nextTarget = this._getNearestEnemies(1, e.x, e.y, new Set([e]), 440)[0];
              }
              if (nextTarget) {
                const ang = Math.atan2(nextTarget.y - proj.y, nextTarget.x - proj.x);
                const spd = Math.hypot(proj.vx, proj.vy) * 1.04;
                proj.vx = Math.cos(ang) * spd;
                proj.vy = Math.sin(ang) * spd;
                proj.life = Math.max(proj.life, 1.05);
                this.ricochetBeams.push({
                  x1: e.x,
                  y1: e.y,
                  x2: nextTarget.x,
                  y2: nextTarget.y,
                  color: proj.color,
                  life: 0.26,
                  maxLife: 0.26
                });
              } else {
                consumed = true;
              }
            }
          } else if ((proj.pierce ?? 0) > 0) {
            proj.hitSet.add(e);
            if (proj.pierce !== Infinity) {
              proj.pierce = (proj.pierce ?? 1) - 1;
            }
          } else {
            proj.hitSet.add(e);
            consumed = true;
          }
          if (consumed || isTom) break;
        }
      }

      if (consumed) {
        this.projectiles.splice(i, 1);
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.radius += (sw.maxRadius - sw.radius) * Math.min(1, dt * 10.5) + dt * 110;
      sw.alpha = Math.max(0, (1 - sw.radius / sw.maxRadius) * (sw.baseAlpha ?? 1));
      if (sw.radius >= sw.maxRadius) this.shockwaves.splice(i, 1);
    }

    for (let i = this.hitRings.length - 1; i >= 0; i--) {
      const hr = this.hitRings[i];
      hr.life -= dt;
      hr.radius += (hr.maxRadius - hr.radius) * Math.min(1, dt * 15);
      if (hr.life <= 0) this.hitRings.splice(i, 1);
    }

    for (let i = this.ricochetBeams.length - 1; i >= 0; i--) {
      this.ricochetBeams[i].life -= dt;
      if (this.ricochetBeams[i].life <= 0) this.ricochetBeams.splice(i, 1);
    }

    for (let i = this.chokeTrails.length - 1; i >= 0; i--) {
      this.chokeTrails[i].life -= dt;
      if (this.chokeTrails[i].life <= 0) this.chokeTrails.splice(i, 1);
    }

    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const sl = this.slashes[i];
      sl.x = p.x;
      sl.y = p.y;
      sl.life -= dt;
      if (sl.life <= 0) this.slashes.splice(i, 1);
    }

    if (this.pendingBonusQueue.length > 0) {
      const catId = this.pendingBonusQueue.shift()!;
      this._updateHud();
      this._triggerBonusModal(catId);
      return;
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.pow(0.15, dt);
      pt.vy *= Math.pow(0.15, dt);
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y -= 34 * dt;
      ft.life -= dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }

    this._updateHud();
  }

  private _openStarterRoll(rollIndex: number): void {
    this.state = 'starter';
    this.starterRollIndex = rollIndex;
    this.activeBonusRarity = rollIndex === 2 ? 'uncommon' : 'common';
    this.pendingChoices = generateStarterDraftChoices(this.tracks, rollIndex);
    this.freestyleCard = null;
    this._renderUpgradeOverlay();
    this.dom.overlayLevelup.classList.remove('hidden');
  }

  private _triggerBonusModal(bonusRarity: RarityId | null = null): void {
    this.state = 'bonus';
    // Keep the live groove rolling continuously — zero audio pause, zero pop-up SFX, NO time limit!
    this.activeBonusRarity = bonusRarity ?? 'common';
    this.pendingChoices = generateUpgradeChoices({
      tracks: this.tracks,
      bpm: this.bpm,
      player: this.player,
      swing: this.swing,
      feel: this.feel,
      activeBar4Fill: this.activeBar4Fill,
      bonusesWon: this.bonusesWon,
      bonusRarity: this.activeBonusRarity
    });
    this.freestyleCard = null;
    this._renderUpgradeOverlay();
    this.dom.overlayLevelup.classList.remove('hidden');
  }

  private _renderUpgradeOverlay(): void {
    const rarityDef = this.activeBonusRarity ? RARITY_TIERS[this.activeBonusRarity] : RARITY_TIERS.common;
    const isStarter = this.state === 'starter';
    renderUpgradeModal(this.dom.overlayLevelup, {
      isStarterDraft: isStarter,
      starterRollNumber: this.starterRollIndex + 1,
      starterRollTotal: 3,
      rarityLabel: rarityDef.shortLabel,
      rarityName: rarityDef.label,
      rarityColor: rarityDef.color,
      choices: this.pendingChoices,
      tracks: this.tracks,
      freestyleCard: this.freestyleCard,
      onSelectCard: (card) => {
        if (card.requiresStepPick) {
          this.freestyleCard = card;
          this._renderUpgradeOverlay();
        } else if (card.apply) {
          card.apply(this);
          this._finishUpgradePick();
        }
      },
      onPickFreestyleStep: (card, step) => {
        card.applyAtStep?.(this, step);
        this._finishUpgradePick();
      },
      onFreestyleBack: () => {
        this.freestyleCard = null;
        this._renderUpgradeOverlay();
      }
    });
  }

  private _finishUpgradePick(): void {
    this._checkDiscographyAchievements();
    this._updateMeterStrip();
    this._renderSequencerUI();
    this._updateHud();

    if (this.state === 'starter') {
      if (this.starterRollIndex < 2) {
        this._openStarterRoll(this.starterRollIndex + 1);
        return;
      }
      this.dom.overlayLevelup.classList.add('hidden');
      this.state = 'playing';
      this._spawnEnemy('swarmer');
      return;
    }

    this.dom.overlayLevelup.classList.add('hidden');
    this.state = 'playing';
  }

  private _getCurrentGrooveState(): GrooveState {
    return {
      tracks: this.tracks,
      swing: this.swing,
      bpm: this.bpm
    };
  }

  private _checkDiscographyAchievements(): void {
    const matched = evaluateGrooves(this._getCurrentGrooveState());
    if (matched.length === 0) return;

    const newlyUnlocked = [];
    for (const g of matched) {
      if (!this.sandboxMode && !this.discoveredGrooves.has(g.id)) {
        this.discoveredGrooves.add(g.id);
        this.runDiscoveredGrooves.add(g.id);
        newlyUnlocked.push(g);
      } else if (!this.sandboxMode && !this.runDiscoveredGrooves.has(g.id)) {
        this.runDiscoveredGrooves.add(g.id);
      }
    }

    if (newlyUnlocked.length > 0) {
      saveDiscoveredGrooves(this.discoveredGrooves);
      this._updateDiscographyBadge();
      const top = newlyUnlocked[0];
      const extra = newlyUnlocked.length > 1 ? ` (+${newlyUnlocked.length - 1} more!)` : '';
      this._showGrooveToast(
        `🏆 GROOVE DISCOVERED: ${top.name.toUpperCase()}${extra}`,
        `${this.discoveredGrooves.size} / ${DISCOGRAPHY.length} in Discography`
      );
    }
  }

  private _showGrooveToast(title: string, subtitle: string): void {
    const toast = this.dom.grooveToast;
    toast.innerHTML = `<strong>${title}</strong><span>${subtitle}</span>`;
    toast.classList.remove('hidden');
    toast.classList.add('show');
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      toast.classList.remove('show');
      window.setTimeout(() => toast.classList.add('hidden'), 260);
    }, 3400);
  }

  private _updateDiscographyBadge(): void {
    const count = this.discoveredGrooves.size;
    const total = DISCOGRAPHY.length;
    this.dom.btnDiscography.textContent = `Grooves ${count}/${total}`;
  }

  private _openDiscography(): void {
    this.stateBeforeDiscography = this.state;
    if (this.state === 'playing') {
      this.state = 'paused';
      this.audio.pause();
    }
    const activeNow = new Set(evaluateGrooves(this._getCurrentGrooveState()).map((g) => g.id));
    renderDiscographyModal(this.dom.overlayDiscography, this.discoveredGrooves, activeNow, () =>
      this._closeDiscography()
    );
    this.dom.overlayDiscography.classList.remove('hidden');
  }

  private _closeDiscography(): void {
    this.dom.overlayDiscography.classList.add('hidden');
    if (this.stateBeforeDiscography === 'playing') {
      this.state = 'playing';
      this.audio.resume();
      this.activeStepAudioTime = this.audio.ctx?.currentTime ?? 0;
    }
    this.stateBeforeDiscography = null;
  }

  private _triggerGameOver(): void {
    this.state = 'gameover';
    this.audio.stop();
    this._recordRunProgress(false);

    const mins = Math.floor(this.elapsedTime / 60);
    const secs = Math.floor(this.elapsedTime % 60)
      .toString()
      .padStart(2, '0');
    const unlockedCount = WEAPON_ORDER.filter((id) => this.tracks[id].unlocked).length;
    const detected = detectEmergentGroove(this._getCurrentGrooveState());

    renderGameOverModal(this.dom.overlayGameover, {
      survivedText: `${mins}:${secs}`,
      kills: this.kills,
      bonusesWon: this.bonusesWon,
      beatLabel: detected.label,
      unlockedCount,
      totalWeapons: WEAPON_ORDER.length,
      bpm: this.bpm,
      onRestart: () => this.startGame(this.sandboxMode),
      onHome: () => this.goHome()
    });
    this.dom.overlayGameover.classList.remove('hidden');
  }

  private _updateHud(): void {
    const p = this.player;
    const hpPct = Math.max(0, (p.hp / p.maxHp) * 100);
    this.dom.hpFill.style.width = `${hpPct}%`;
    this.dom.hpText.textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`;
    this.dom.bonusesBadge.textContent = `★ ${this.bonusesWon}`;

    const activeBonuses = this._getActiveBonusEnemies();
    const secsLeft = Math.max(1, Math.ceil(this.bonusSpawnTimer));
    renderHudBonusStatus(this.dom.bonusStatus, activeBonuses, secsLeft);

    const mins = Math.floor(this.elapsedTime / 60);
    const secs = Math.floor(this.elapsedTime % 60)
      .toString()
      .padStart(2, '0');
    this.dom.timerText.textContent = `${mins}:${secs}`;
    this.dom.killsText.textContent = `${this.kills}`;
    this.dom.bpmText.textContent = `${this.bpm} BPM`;
  }

  private _hasBarUniqueNotes(barIdx: number): boolean {
    for (const id of WEAPON_ORDER) {
      const t = this.tracks[id];
      if (!t.unlocked) continue;
      for (let s = 0; s < STEPS_PER_BAR; s++) {
        if (isBarSpecificCell(t, barIdx, s)) return true;
      }
    }
    return false;
  }

  private _updateMeterStrip(): void {
    const matched = evaluateGrooves(this._getCurrentGrooveState());
    if (this.sandboxMode) {
      const preset = FEEL_PRESETS[this.feel] ?? FEEL_PRESETS.rock;
      const topMatch = matched[0] ? ` • ${matched[0].name.toUpperCase()}` : '';
      this.dom.btnFeel.textContent = `FEEL: ${preset.shortName}${topMatch}`;
      this.dom.btnFeel.dataset.feel = this.feel;
    } else {
      const topMatch = matched[0];
      const detected = topMatch
        ? { label: topMatch.name.toUpperCase(), theme: topMatch.theme }
        : detectEmergentGroove(this._getCurrentGrooveState());
      const swingTag = this.swing >= 0.45 ? ' (SWING)' : this.swing >= 0.18 ? ' (POCKET)' : '';
      this.dom.btnFeel.textContent = `GROOVE: ${detected.label}${swingTag}`;
      this.dom.btnFeel.dataset.feel = detected.theme;
    }

    const hasBar4Notes = this._hasBarUniqueNotes(3);
    const fillLabel =
      this.activeBar4Fill !== 'none'
        ? FILL_LABELS[this.activeBar4Fill]
        : hasBar4Notes
          ? 'CUSTOM'
          : 'OFF';
    this.dom.btnFill.textContent = `BAR-4 FILL: ${fillLabel}`;
    this.dom.btnFill.classList.toggle('active', this.activeBar4Fill !== 'none' || hasBar4Notes);

    this.dom.btnBarAuto.classList.toggle('active', this.viewBar === null);

    const barNum = (this.viewBar !== null ? this.viewBar : this.activeBar) + 1;
    this.dom.btnEditScope.textContent = this.editScope === 'all' ? 'EDIT: ALL BARS' : `EDIT: BAR ${barNum} ONLY`;
    this.dom.btnEditScope.classList.toggle('bar-scope', this.editScope === 'bar');
    this.dom.btnBrush.textContent = `BRUSH: ${BRUSH_LABELS[this.editBrush]}`;

    this.dom.phraseBarDots.forEach((el, idx) => {
      el.classList.toggle('active', idx === this.activeBar);
      el.classList.toggle('pinned', this.viewBar === idx);
      el.classList.toggle('fill-bar', this._hasBarUniqueNotes(idx));
    });
  }

  private _renderSequencerUI(): void {
    const displayBar = this.viewBar !== null ? this.viewBar : this.activeBar;
    this.lastRenderedBar = displayBar;

    renderSequencerGrid(this.dom.sequencerGrid, {
      tracks: this.tracks,
      displayBar,
      sandboxMode: this.sandboxMode,
      editScope: this.editScope,
      editBrush: this.editBrush,
      isNarrow: window.innerWidth <= 640,
      onToggleMute: (id) => {
        this.tracks[id].muted = !this.tracks[id].muted;
        this._renderSequencerUI();
      },
      onCellClick: (id, step) => this._handleSequencerCellClick(id, step, displayBar)
    });

    this._highlightSequencerColumn(this.activeStep, this.activeBar);
  }

  private _handleSequencerCellClick(id: WeaponId, step: number, displayBar: number): void {
    const track = this.tracks[id];
    const def = WEAPON_DEFS[id];
    const val = track.bars[displayBar][step];
    track.unlocked = true;
    const targetBars = this.editScope === 'all' ? [0, 1, 2, 3] : [displayBar];

    if (def.quadState) {
      const cycle: CellValue[] = [null, 'c', 'c2', 'o', 'p'];
      const nextVal = cycle[(cycle.indexOf(val) + 1) % cycle.length];
      setTrackCell(track, step, nextVal, targetBars);
      if (nextVal === 'c' || nextVal === 'c2') this.audio.previewHit(id, 0.9, 'closed');
      else if (nextVal === 'o') this.audio.previewHit(id, 0.98, 'open');
      else if (nextVal === 'p') this.audio.previewHit(id, 1.0, 'pedal');
    } else if (id === 'snare' && this.editBrush === 'r') {
      const nextVal: CellValue = val === 'r' ? 'r2' : val === 'r2' ? null : 'r';
      if (nextVal) track.rimUnlocked = true;
      setTrackCell(track, step, nextVal, targetBars);
      if (nextVal) this.audio.previewHit('rim', 1.0);
    } else if (id === 'ride' && this.editBrush === '1') {
      const cycle: CellValue[] = [null, '1', 'b'];
      const nextVal = cycle[(cycle.indexOf(val) + 1) % cycle.length];
      setTrackCell(track, step, nextVal, targetBars);
      if (nextVal === 'b') this.audio.previewHit('ride', 1.0, 'bell');
      else if (nextVal === '1') this.audio.previewHit('ride', isOnBeat(step) ? 1.0 : 0.85);
    } else {
      const brushVal: CellValue = this.editBrush === 'r' ? '1' : this.editBrush;
      const nextVal: CellValue = val === brushVal ? null : brushVal;
      setTrackCell(track, step, nextVal, targetBars);
      if (nextVal) {
        this.audio.previewHit(id, nextVal === 'g' ? 0.5 : isOnBeat(step) ? 1.0 : 0.85);
      }
    }
    this._updateMeterStrip();
    this._renderSequencerUI();
  }

  private _flashRatchetBar(weaponId: InstrumentAudioType, step: number, subIndex: number): void {
    const cell = this.dom.sequencerGrid.querySelector(`.seq-cell[data-weapon="${weaponId}"][data-step="${step}"]`);
    if (!cell) return;
    const bars = cell.querySelectorAll<HTMLElement>('[data-sub]');
    if (bars.length === 0) return;
    bars.forEach((b) => b.classList.toggle('lit', Number(b.dataset.sub) === subIndex));
  }

  private _highlightSequencerColumn(step: number, bar: number): void {
    const displayBar = this.viewBar !== null ? this.viewBar : bar;
    const isViewingLiveBar = displayBar === bar;
    const cells = this.dom.sequencerGrid.querySelectorAll<HTMLElement>('[data-step]');
    for (const el of cells) {
      const isHead = isViewingLiveBar && Number(el.dataset.step) === step;
      el.classList.toggle('playhead', isHead);
      if (!isHead) {
        el.querySelectorAll('.lit').forEach((b) => b.classList.remove('lit'));
      }
    }
    this.dom.phraseBarDots.forEach((el, idx) => {
      el.classList.toggle('active', idx === bar);
      el.classList.toggle('pinned', this.viewBar === idx);
    });
  }

  // ==================== CANVAS RENDERING ====================

  private _render(): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const p = this.player;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#090b12';
    ctx.fillRect(0, 0, w, h);

    const shakeX = (Math.random() - 0.5) * this.screenShake * 2;
    const shakeY = (Math.random() - 0.5) * this.screenShake * 2;

    ctx.save();
    ctx.translate(w / 2 - p.x + shakeX, h / 2 - p.y + shakeY);

    this._renderGrid(ctx, p.x, p.y, w, h);

    // 2. Rear-Facing Tiered Kick Thruster Waves, Splash Blasts & Floor-Tom Quakes
    for (const sw of this.shockwaves) {
      if (sw.radius <= 1) continue;
      ctx.save();
      if (sw.rearAngle !== undefined) {
        const ra = sw.rearAngle;
        const backHalf = Math.PI / 6; // Back 60° (strongest)
        const sideBackHalf = Math.PI / 2; // Side-back 60°s (2nd)
        const frontSideHalf = (5 * Math.PI) / 6; // Front-side 60°s (3rd — leaves Front 60° open!)

        if (sw.thick) {
          const inner = Math.max(0, sw.radius - 32);

          // Tier 3: Front-Side 60° wings (subtle amber)
          const outerGrad = ctx.createRadialGradient(sw.x, sw.y, inner, sw.x, sw.y, sw.radius);
          outerGrad.addColorStop(0, 'rgba(255, 90, 54, 0)');
          outerGrad.addColorStop(0.75, `rgba(255, 90, 54, ${sw.alpha * 0.09})`);
          outerGrad.addColorStop(1, `rgba(255, 130, 80, ${sw.alpha * 0.22})`);

          for (const [a0, a1] of [
            [ra - frontSideHalf, ra - sideBackHalf],
            [ra + sideBackHalf, ra + frontSideHalf]
          ]) {
            ctx.beginPath();
            ctx.moveTo(sw.x, sw.y);
            ctx.arc(sw.x, sw.y, sw.radius, a0, a1);
            ctx.closePath();
            ctx.fillStyle = outerGrad;
            ctx.fill();

            ctx.beginPath();
            ctx.arc(sw.x, sw.y, sw.radius, a0, a1);
            ctx.strokeStyle = `rgba(255, 120, 72, ${sw.alpha * 0.32})`;
            ctx.lineWidth = 1.8 * sw.alpha + 0.8;
            ctx.stroke();
          }

          // Tier 2: Side-Back 60° wings (medium orange)
          const wingGrad = ctx.createRadialGradient(sw.x, sw.y, inner, sw.x, sw.y, sw.radius);
          wingGrad.addColorStop(0, 'rgba(255, 90, 54, 0)');
          wingGrad.addColorStop(0.72, `rgba(255, 90, 54, ${sw.alpha * 0.24})`);
          wingGrad.addColorStop(1, `rgba(255, 145, 90, ${sw.alpha * 0.52})`);

          for (const [a0, a1] of [
            [ra - sideBackHalf, ra - backHalf],
            [ra + backHalf, ra + sideBackHalf]
          ]) {
            ctx.beginPath();
            ctx.moveTo(sw.x, sw.y);
            ctx.arc(sw.x, sw.y, sw.radius, a0, a1);
            ctx.closePath();
            ctx.fillStyle = wingGrad;
            ctx.fill();

            ctx.beginPath();
            ctx.arc(sw.x, sw.y, sw.radius, a0, a1);
            ctx.strokeStyle = `rgba(255, 135, 82, ${sw.alpha * 0.65})`;
            ctx.lineWidth = 3.4 * sw.alpha + 1.4;
            ctx.stroke();
          }

          // Tier 1: Center Back 60° core (strongest white-orange)
          const coreGrad = ctx.createRadialGradient(sw.x, sw.y, inner, sw.x, sw.y, sw.radius);
          coreGrad.addColorStop(0, 'rgba(255, 90, 54, 0)');
          coreGrad.addColorStop(0.65, `rgba(255, 115, 55, ${sw.alpha * 0.56})`);
          coreGrad.addColorStop(1, `rgba(255, 245, 225, ${sw.alpha * 0.96})`);

          ctx.beginPath();
          ctx.moveTo(sw.x, sw.y);
          ctx.arc(sw.x, sw.y, sw.radius, ra - backHalf, ra + backHalf);
          ctx.closePath();
          ctx.fillStyle = coreGrad;
          ctx.fill();

          ctx.beginPath();
          ctx.arc(sw.x, sw.y, sw.radius, ra - backHalf, ra + backHalf);
          ctx.strokeStyle = '#ffffff';
          ctx.shadowColor = '#ff6a3d';
          ctx.shadowBlur = 24;
          ctx.lineWidth = 7.5 * sw.alpha + 3;
          ctx.lineCap = 'round';
          ctx.stroke();

          ctx.shadowBlur = 0;
          ctx.strokeStyle = `rgba(255, 220, 175, ${sw.alpha * 0.45})`;
          ctx.lineWidth = 1.4;
          for (const edgeAng of [ra - backHalf, ra + backHalf, ra - sideBackHalf, ra + sideBackHalf]) {
            ctx.beginPath();
            ctx.moveTo(
              sw.x + Math.cos(edgeAng) * Math.max(16, sw.radius - 24),
              sw.y + Math.sin(edgeAng) * Math.max(16, sw.radius - 24)
            );
            ctx.lineTo(sw.x + Math.cos(edgeAng) * sw.radius, sw.y + Math.sin(edgeAng) * sw.radius);
            ctx.stroke();
          }
        } else {
          ctx.beginPath();
          ctx.arc(sw.x, sw.y, sw.radius, ra - frontSideHalf, ra + frontSideHalf);
          ctx.strokeStyle = `rgba(255, 95, 50, ${sw.alpha * 0.22})`;
          ctx.lineWidth = 1.6;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(sw.x, sw.y, sw.radius, ra - sideBackHalf, ra + sideBackHalf);
          ctx.strokeStyle = `rgba(255, 115, 65, ${sw.alpha * 0.42})`;
          ctx.lineWidth = 2.4;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(sw.x, sw.y, sw.radius, ra - backHalf, ra + backHalf);
          ctx.strokeStyle = `rgba(255, 195, 145, ${sw.alpha * 0.85})`;
          ctx.lineWidth = 4;
          ctx.stroke();
        }
      } else if (sw.thick) {
        const inner = Math.max(0, sw.radius - 28);
        const grad = ctx.createRadialGradient(sw.x, sw.y, inner, sw.x, sw.y, sw.radius);
        const midTint =
          sw.color === '#ff66cc'
            ? `rgba(255, 102, 204, ${sw.alpha * 0.45})`
            : `rgba(255, 110, 60, ${sw.alpha * 0.45})`;
        grad.addColorStop(0, 'rgba(255, 90, 54, 0)');
        grad.addColorStop(0.74, midTint);
        grad.addColorStop(1, `rgba(255, 238, 210, ${sw.alpha * 0.92})`);
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
        ctx.globalAlpha = sw.alpha;
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.strokeStyle = '#fff0d8';
        ctx.shadowColor = sw.color;
        ctx.shadowBlur = 22;
        ctx.lineWidth = 6 * sw.alpha + 2.5;
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
        ctx.strokeStyle = sw.color;
        ctx.globalAlpha = sw.alpha * 0.86;
        ctx.lineWidth = 3.5;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Crash melee splash arcs
    for (const sl of this.slashes) {
      const t = sl.life / sl.maxLife;
      ctx.save();
      ctx.translate(sl.x, sl.y);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, sl.range, sl.angle - sl.arc / 2, sl.angle + sl.arc / 2);
      ctx.closePath();
      const grad = ctx.createRadialGradient(0, 0, 14, 0, 0, sl.range);
      grad.addColorStop(0, 'rgba(255, 209, 59, 0.04)');
      grad.addColorStop(0.75, `rgba(255, 209, 59, ${0.34 * t})`);
      grad.addColorStop(1, `rgba(255, 248, 190, ${0.9 * t})`);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();
    }

    // 4. China Cymbal Depth-Peaking Traveling FLAME Arcs
    for (const cw of this.crescentWaves) {
      const t = Math.max(0, cw.life / cw.maxLife);
      const flicker = 0.95 + Math.random() * 0.1;
      const rOuter = Math.max(14, cw.halfWidth * 1.12 * flicker);
      const rCore = Math.max(10, cw.halfWidth * 0.98);
      const backOuter = -rOuter * 0.4;
      const cutOuter = -rOuter * 0.66;
      const backCore = -rCore * 0.38;
      const cutCore = -rCore * 0.56;

      ctx.save();
      ctx.translate(cw.x, cw.y);
      ctx.rotate(cw.angle);
      ctx.globalAlpha = Math.min(1, t * 1.65);

      ctx.shadowColor = cw.bloom > 0.35 ? '#ffb324' : '#ff4800';
      ctx.shadowBlur = 18 + cw.bloom * 16;
      ctx.beginPath();
      ctx.arc(backOuter, 0, rOuter, -0.96, 0.96);
      ctx.arc(cutOuter, 0, rOuter * 1.04, 0.88, -0.88, true);
      ctx.closePath();
      const outerGrad = ctx.createLinearGradient(cutOuter, 0, rOuter * 0.65, 0);
      outerGrad.addColorStop(0, 'rgba(220, 30, 0, 0.18)');
      outerGrad.addColorStop(0.55, '#ff4d14');
      outerGrad.addColorStop(1, cw.bloom > 0.45 ? '#ffe066' : '#ffb324');
      ctx.fillStyle = outerGrad;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(backCore, 0, rCore, -0.86, 0.86);
      ctx.arc(cutCore, 0, rCore * 1.02, 0.8, -0.8, true);
      ctx.closePath();
      const coreGrad = ctx.createLinearGradient(cutCore, 0, rCore * 0.62, 0);
      coreGrad.addColorStop(0, 'rgba(255, 165, 30, 0.25)');
      coreGrad.addColorStop(0.6, '#ffe066');
      coreGrad.addColorStop(1, '#ffffff');
      ctx.fillStyle = coreGrad;
      ctx.fill();
      ctx.restore();
    }

    // 5. Splash Grenades
    for (const g of this.grenades) {
      const t = Math.min(1, g.elapsed / g.duration);
      const arcHeight = Math.sin(t * Math.PI) * 52;

      ctx.save();
      ctx.beginPath();
      ctx.arc(g.targetX, g.targetY, g.blastRadius, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 102, 204, 0.36)';
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.beginPath();
      ctx.arc(g.targetX, g.targetY, g.blastRadius * (1 - t), 0, Math.PI * 2);
      ctx.strokeStyle = '#ff9be0';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(g.x, g.y + 4, 8, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ff66cc';
      ctx.shadowColor = '#ff66cc';
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(g.x, g.y - arcHeight, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // 6. Concentric Hi-Hat Rings (d & 2d): Guide Rings · Open Shimmer · Contraction Shards · Glowing Ring at d
    if (this.tracks.hihat.unlocked && !this.tracks.hihat.muted) {
      const { innerR, outerR } = this._getHiHatRadii();
      ctx.save();
      ctx.setLineDash([4, 8]);
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = 'rgba(126, 252, 224, 0.18)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, innerR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(126, 252, 224, 0.11)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, outerR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    if (this.suspendedShards.length > 0) {
      for (const sh of this.suspendedShards) {
        const a = Math.min(0.85, sh.life / 0.58);
        ctx.save();
        ctx.translate(sh.x, sh.y);
        ctx.rotate(sh.spin);
        ctx.globalAlpha = a * 0.72;
        ctx.fillStyle = '#a8ffee';
        ctx.shadowColor = '#7efce0';
        ctx.shadowBlur = 9;
        ctx.beginPath();
        ctx.moveTo(6.5, 0);
        ctx.lineTo(-4, -2.8);
        ctx.lineTo(-1.8, 0);
        ctx.lineTo(-4, 2.8);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    for (const ct of this.chokeTrails) {
      const t = Math.max(0, ct.life / ct.maxLife);
      ctx.save();
      ctx.globalAlpha = t * 0.85;
      ctx.strokeStyle = '#d6fff8';
      ctx.shadowColor = '#7efce0';
      ctx.shadowBlur = 10;
      ctx.lineWidth = 2.4 * t;
      ctx.beginPath();
      ctx.moveTo(ct.x1, ct.y1);
      ctx.lineTo(ct.x2, ct.y2);
      ctx.stroke();
      ctx.restore();
    }

    // Inward-popping Clamp shrapnel darts collecting onto the ring line
    for (const cs of this.clampShards) {
      const t = Math.max(0, cs.life / cs.maxLife);
      const sx = p.x + Math.cos(cs.ang) * cs.r;
      const sy = p.y + Math.sin(cs.ang) * cs.r;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(cs.ang + Math.PI); // Pointing INWARD toward the ring line
      ctx.globalAlpha = Math.min(1, t * 1.4);
      ctx.fillStyle = '#e8fffb';
      ctx.shadowColor = '#7efce0';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-4.5, -3.2);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-4.5, 3.2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Glowing Closed Ring at d (and reinforced Open→Close contraction ring at d)
    for (const cj of this.clampJaws) {
      const t = Math.max(0, cj.life / cj.maxLife);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.strokeStyle = '#7efce0';
      ctx.shadowColor = '#7efce0';
      ctx.shadowBlur = cj.strong ? 22 : 14;
      ctx.globalAlpha = t;
      ctx.lineWidth = (cj.strong ? 5.6 : 3.8) * t + 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, cj.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = (cj.strong ? 2.2 : 1.4) * t;
      ctx.stroke();
      ctx.restore();
    }

    // 7. Tom Ricochet Beams
    for (const bm of this.ricochetBeams) {
      const t = Math.max(0, bm.life / bm.maxLife);
      ctx.save();
      ctx.globalAlpha = t;
      ctx.strokeStyle = bm.color;
      ctx.shadowColor = bm.color;
      ctx.shadowBlur = 14;
      ctx.lineWidth = 3.5 * t + 1;
      ctx.beginPath();
      ctx.moveTo(bm.x1, bm.y1);
      ctx.lineTo(bm.x2, bm.y2);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4 * t;
      ctx.stroke();
      ctx.restore();
    }

    for (const e of this.enemies) {
      this._renderEnemy(ctx, e);
    }

    for (const hr of this.hitRings) {
      const t = Math.max(0, hr.life / hr.maxLife);
      ctx.save();
      ctx.beginPath();
      ctx.arc(hr.x, hr.y, hr.radius, 0, Math.PI * 2);
      ctx.strokeStyle = hr.color;
      ctx.globalAlpha = t;
      ctx.lineWidth = hr.lineWidth * t + 0.8;
      ctx.stroke();
      ctx.restore();
    }

    for (const proj of this.projectiles) {
      this._renderProjectile(ctx, proj);
    }

    this._renderMeterRing(ctx, p);
    this._renderHero(ctx, p);

    for (const pt of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.font = '800 13.5px "Inter", system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const ft of this.floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    ctx.restore();

    this._renderBonusOffscreenIndicators(ctx, p, w, h);
  }

  private _renderProjectile(ctx: CanvasRenderingContext2D, proj: Projectile): void {
    ctx.save();
    ctx.fillStyle = proj.color;
    ctx.shadowColor = proj.color;
    ctx.shadowBlur = 12;

    if (proj.kind === 'snare') {
      const ang = Math.atan2(proj.vy, proj.vx);
      ctx.translate(proj.x, proj.y);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.roundRect(-11, -3.5, 22, 7, 3.5);
      ctx.fill();
    } else if (proj.kind === 'snare_ghost') {
      ctx.translate(proj.x, proj.y);
      ctx.shadowColor = '#00e5ff';
      ctx.shadowBlur = 14;
      const grad = ctx.createRadialGradient(0, 0, proj.radius * 0.15, 0, 0, proj.radius);
      grad.addColorStop(0, 'rgba(180, 250, 255, 0.34)');
      grad.addColorStop(0.68, 'rgba(0, 229, 255, 0.18)');
      grad.addColorStop(1, 'rgba(0, 229, 255, 0.62)');
      ctx.beginPath();
      ctx.arc(0, 0, proj.radius, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(175, 250, 255, 0.78)';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (proj.kind === 'snare_rim_shard') {
      const ang = Math.atan2(proj.vy, proj.vx);
      ctx.translate(proj.x, proj.y);
      ctx.rotate(ang);
      ctx.shadowColor = '#7be8ff';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(9.5, 0);
      ctx.lineTo(-4.5, -2.8);
      ctx.lineTo(-7.5, 0);
      ctx.lineTo(-4.5, 2.8);
      ctx.closePath();
      ctx.fillStyle = proj.color;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    } else if (proj.kind === 'hat_shard') {
      const ang = Math.atan2(proj.vy, proj.vx);
      ctx.translate(proj.x, proj.y);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-5, -3.2);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-5, 3.2);
      ctx.closePath();
      ctx.fill();
    } else if (proj.kind === 'ride_frost') {
      const ang = Math.atan2(proj.vy, proj.vx);
      ctx.translate(proj.x, proj.y);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(0, -5);
      ctx.lineTo(-8, 0);
      ctx.lineTo(0, 5);
      ctx.closePath();
      ctx.fill();
    } else if (proj.kind === 'ride_bell') {
      const ang = Math.atan2(proj.vy, proj.vx);
      ctx.translate(proj.x, proj.y);
      ctx.rotate(ang);
      ctx.shadowColor = '#a8f4ff';
      ctx.shadowBlur = 15;
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(1, -3.5);
      ctx.lineTo(-10, 0);
      ctx.lineTo(1, 3.5);
      ctx.closePath();
      ctx.fillStyle = '#e8fdff';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = proj.kind === 'lotom' ? 2.8 : 2;
      ctx.stroke();
    }
    ctx.restore();
  }

  private _renderGrid(ctx: CanvasRenderingContext2D, camX: number, camY: number, w: number, h: number): void {
    const cell = 64;
    const startX = Math.floor((camX - w / 2) / cell) * cell;
    const endX = camX + w / 2 + cell;
    const startY = Math.floor((camY - h / 2) / cell) * cell;
    const endY = camY + h / 2 + cell;

    const alpha = 0.055 + this.beatPulse * 0.045 + this.kickPulse * 0.04;
    ctx.strokeStyle = `rgba(110, 145, 255, ${alpha})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = startX; x <= endX; x += cell) {
      ctx.moveTo(x, startY);
      ctx.lineTo(x, endY);
    }
    for (let y = startY; y <= endY; y += cell) {
      ctx.moveTo(startX, y);
      ctx.lineTo(endX, y);
    }
    ctx.stroke();
  }

  private _renderMeterRing(ctx: CanvasRenderingContext2D, p: PlayerState): void {
    const ringR = (this.width < 500 ? 44 : 54) + this.kickPulse * 5;
    const exactStep = this.audio.getExactStepPosition(this.activeStep, this.activeStepAudioTime, this.activeStepDur);
    const playheadAngle = -Math.PI / 2 + (exactStep / STEPS_PER_BAR) * Math.PI * 2;
    const isFillBarNow = this.activeBar === BARS_PER_PHRASE - 1 && this._hasBarUniqueNotes(3);

    ctx.save();
    ctx.translate(p.x, p.y);

    const phraseR = ringR - 11;
    for (let b = 0; b < BARS_PER_PHRASE; b++) {
      const a0 = -Math.PI / 2 + (b / BARS_PER_PHRASE) * Math.PI * 2 + 0.09;
      const a1 = -Math.PI / 2 + ((b + 1) / BARS_PER_PHRASE) * Math.PI * 2 - 0.09;
      ctx.beginPath();
      ctx.arc(0, 0, phraseR, a0, a1);
      const isCurrent = b === this.activeBar;
      ctx.strokeStyle =
        isCurrent && isFillBarNow
          ? 'rgba(192, 108, 255, 0.85)'
          : isCurrent
            ? 'rgba(0, 229, 255, 0.55)'
            : 'rgba(255, 255, 255, 0.09)';
      ctx.lineWidth = isCurrent ? 3 : 2;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.strokeStyle = isFillBarNow
      ? `rgba(192, 108, 255, ${0.26 + this.beatPulse * 0.2})`
      : `rgba(255, 255, 255, ${0.14 + this.beatPulse * 0.14})`;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, ringR, playheadAngle - 0.65, playheadAngle);
    ctx.strokeStyle = isFillBarNow ? 'rgba(192, 108, 255, 0.7)' : 'rgba(0, 229, 255, 0.6)';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    for (let s = 0; s < STEPS_PER_BAR; s++) {
      const ang = -Math.PI / 2 + (s / STEPS_PER_BAR) * Math.PI * 2;
      const nx = Math.cos(ang) * ringR;
      const ny = Math.sin(ang) * ringR;
      const onBeat = isOnBeat(s);
      const flash = this.stepFlash[s];

      const activeIds: WeaponId[] = [];
      for (const id of WEAPON_ORDER) {
        const t = this.tracks[id];
        if (t.unlocked && !t.muted && isCellActive(t.bars[this.activeBar][s])) activeIds.push(id);
      }

      ctx.beginPath();
      ctx.arc(nx, ny, (onBeat ? 4.6 : 2.8) + flash * 3.2, 0, Math.PI * 2);
      ctx.fillStyle =
        flash > 0.2
          ? '#ffffff'
          : activeIds.length > 0
            ? 'rgba(255,255,255,0.72)'
            : onBeat
              ? 'rgba(255,255,255,0.32)'
              : 'rgba(255,255,255,0.14)';
      ctx.fill();

      activeIds.forEach((id, idx) => {
        const def = WEAPON_DEFS[id];
        const cellVal = this.tracks[id].bars[this.activeBar][s];
        const pipR = ringR + 10 + idx * 5.8;
        const px = Math.cos(ang) * pipR;
        const py = Math.sin(ang) * pipR;

        if (flash > 0.15) {
          ctx.shadowColor = def.color;
          ctx.shadowBlur = 12;
        } else {
          ctx.shadowBlur = 0;
        }

        if (id === 'hihat' && cellVal === 'o') {
          ctx.beginPath();
          ctx.arc(px, py, 3.5 + flash * 2, 0, Math.PI * 2);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.stroke();
        } else if (id === 'hihat' && cellVal === 'p') {
          const sz = 3.2 + flash * 1.5;
          ctx.strokeStyle = '#d6fff8';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(px - sz, py - sz);
          ctx.lineTo(px + sz, py + sz);
          ctx.moveTo(px + sz, py - sz);
          ctx.lineTo(px - sz, py + sz);
          ctx.stroke();
        } else if (id === 'snare' && isRimCell(cellVal)) {
          const sz = 4.0 + flash * 1.8;
          ctx.beginPath();
          ctx.moveTo(px, py - sz);
          ctx.lineTo(px + sz, py);
          ctx.lineTo(px, py + sz);
          ctx.lineTo(px - sz, py);
          ctx.closePath();
          ctx.fillStyle = '#a8f4ff';
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        } else if (id === 'ride' && isRideBellCell(cellVal)) {
          const sz = 4.1 + flash * 1.8;
          ctx.beginPath();
          ctx.moveTo(px, py - sz);
          ctx.lineTo(px + sz * 0.9, py + sz * 0.75);
          ctx.lineTo(px - sz * 0.9, py + sz * 0.75);
          ctx.closePath();
          ctx.fillStyle = '#e8fdff';
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        } else {
          const isRatchetPip = cellVal === '2' || cellVal === '3' || cellVal === 'f';
          ctx.beginPath();
          ctx.arc(px, py, (isRatchetPip ? 3.7 : 2.9) + flash * 2, 0, Math.PI * 2);
          ctx.fillStyle = def.color;
          ctx.fill();
          if (isRatchetPip) {
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.2;
            ctx.stroke();
          }
        }
      });
    }

    const hx = Math.cos(playheadAngle) * ringR;
    const hy = Math.sin(playheadAngle) * ringR;
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(hx, hy, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    ctx.restore();
  }

  private _renderHero(ctx: CanvasRenderingContext2D, p: PlayerState): void {
    ctx.save();
    ctx.translate(p.x, p.y);

    // Clean directional aim sightline (no persistent hover depth reticle — tap on cymbal beat to set depth!)
    const sightLen = this.width < 500 ? 78 : 96;
    ctx.save();
    ctx.rotate(p.facingAngle);
    ctx.beginPath();
    ctx.setLineDash([5, 6]);
    ctx.moveTo(p.radius + 10, 0);
    ctx.lineTo(sightLen, 0);
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.38)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.moveTo(sightLen + 6, 0);
    ctx.lineTo(sightLen - 5, -5.5);
    ctx.lineTo(sightLen - 2, 0);
    ctx.lineTo(sightLen - 5, 5.5);
    ctx.closePath();
    ctx.fillStyle = 'rgba(0, 229, 255, 0.85)';
    ctx.fill();
    ctx.restore();

    const pulseScale = 1 + this.kickPulse * 0.15;
    ctx.scale(pulseScale, pulseScale);

    ctx.beginPath();
    ctx.arc(0, 0, p.radius + 5, 0, Math.PI * 2);
    ctx.fillStyle = p.hitFlash > 0 ? 'rgba(255, 60, 80, 0.45)' : 'rgba(0, 229, 255, 0.16)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
    ctx.fillStyle = p.hitFlash > 0 ? '#ff4466' : '#f4f8ff';
    ctx.shadowColor = p.hitFlash > 0 ? '#ff4466' : '#00e5ff';
    ctx.shadowBlur = 16;
    ctx.fill();

    ctx.rotate(p.facingAngle);
    ctx.beginPath();
    ctx.moveTo(p.radius + 7, 0);
    ctx.lineTo(6, -6.5);
    ctx.lineTo(6, 6.5);
    ctx.closePath();
    ctx.fillStyle = '#00e5ff';
    ctx.fill();

    ctx.restore();
  }

  private _renderEnemy(ctx: CanvasRenderingContext2D, e: Enemy): void {
    ctx.save();
    ctx.translate(e.x, e.y);

    const isFlashing = e.hitFlash > 0.15;
    const isFrozen = e.freezeTimer > 0;
    const isChilled = e.chillTimer > 0;
    const isRooted = e.rootTimer > 0;
    const isBurning = e.burnTimer > 0;
    const hitPop = 1 + e.hitFlash * 0.22;

    if (isBurning) {
      ctx.save();
      const fr = e.radius + 5 + Math.random() * 4;
      const fgrad = ctx.createRadialGradient(0, 0, e.radius * 0.4, 0, 0, fr + 6);
      fgrad.addColorStop(0, 'rgba(255, 180, 40, 0.35)');
      fgrad.addColorStop(0.65, 'rgba(255, 82, 20, 0.42)');
      fgrad.addColorStop(1, 'rgba(255, 50, 0, 0)');
      ctx.beginPath();
      ctx.arc(0, 0, fr + 6, 0, Math.PI * 2);
      ctx.fillStyle = fgrad;
      ctx.fill();
      ctx.restore();
    }

    if (e.kind === 'bonus') {
      const expireLeft = Math.max(0, e.expireTimer ?? 14);
      const expireMax = Math.max(1, e.maxExpireTimer ?? 14);
      const expireFrac = Math.min(1, expireLeft / expireMax);
      const urgent = expireLeft < 4.0;
      const urgentPulse = urgent ? 0.55 + 0.45 * Math.sin(this.elapsedTime * 16) : 1;
      const haloR = e.radius + 11 + this.beatPulse * 4 + e.hitFlash * 6;
      const bCol = e.color || '#ffe047';

      // Subtle dashed orbit track ring backdrop around the orbiter
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, haloR + 5, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 3.2;
      ctx.stroke();

      // Draining circular expiry countdown ring
      ctx.beginPath();
      ctx.arc(0, 0, haloR + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * expireFrac);
      ctx.strokeStyle = urgent ? '#ff4b6e' : bCol;
      ctx.shadowColor = urgent ? '#ff4b6e' : bCol;
      ctx.shadowBlur = urgent ? 14 : 8;
      ctx.globalAlpha = urgent ? urgentPulse : 0.92;
      ctx.lineWidth = urgent ? 4.2 : 3.2;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.rotate(e.spin);
      ctx.beginPath();
      ctx.setLineDash([6, 5]);
      ctx.arc(0, 0, haloR - 2, 0, Math.PI * 2);
      ctx.strokeStyle = isFlashing ? '#ffffff' : isFrozen ? '#8cf0ff' : bCol;
      ctx.globalAlpha = isFlashing ? 1 : 0.72;
      ctx.lineWidth = isFlashing ? 3.6 : 2;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      ctx.save();
      ctx.scale(hitPop, hitPop);
      ctx.rotate(-e.spin * 0.7);
      ctx.fillStyle = isFlashing ? '#ffffff' : isFrozen ? '#d4fbff' : isChilled ? '#92eeff' : bCol;
      ctx.shadowColor = isFlashing ? '#ffffff' : isFrozen ? '#7be8ff' : bCol;
      ctx.shadowBlur = isFlashing ? 30 : 20;
      this._drawStar(ctx, 8, e.radius + 3, e.radius * 0.56);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = isFlashing ? 3.5 : 2;
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = isFlashing ? '#ff3b7f' : '#090b12';
      ctx.font = '900 14px "Inter", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', 0, 1);

      const bw = 68;
      const secsStr = `${Math.max(1, Math.ceil(expireLeft))}s`;
      ctx.fillStyle = isFlashing ? '#ffffff' : urgent ? '#ff7c98' : bCol;
      ctx.font = '800 11px "Inter", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(`${e.bonusLabel || '★ BONUS'} · ${secsStr}`, 0, -e.radius - 26);

      ctx.fillStyle = 'rgba(0, 0, 0, 0.82)';
      ctx.fillRect(-bw / 2, -e.radius - 20, bw, 7);
      ctx.fillStyle = isFlashing ? '#ffffff' : bCol;
      ctx.fillRect(-bw / 2, -e.radius - 20, bw * Math.max(0, e.hp / e.maxHp), 7);
      ctx.strokeStyle = isFlashing ? '#ffffff' : 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-bw / 2, -e.radius - 20, bw, 7);

      if (isRooted) this._renderClampBracket(ctx, e.radius + 6);
      ctx.restore();
      return;
    }

    ctx.scale(hitPop, hitPop);
    ctx.fillStyle = isFlashing ? '#ffffff' : isFrozen ? '#d4fbff' : isChilled ? '#5ce1ff' : e.color;
    ctx.shadowColor = isFlashing ? '#ffffff' : isFrozen || isChilled ? '#5ce1ff' : e.color;
    ctx.shadowBlur = isFlashing || isFrozen ? 16 : 8;

    const ang = Math.atan2(this.player.y - e.y, this.player.x - e.x);
    ctx.rotate(ang);

    if (e.kind === 'swarmer') {
      ctx.beginPath();
      ctx.moveTo(e.radius, 0);
      ctx.lineTo(-e.radius * 0.8, -e.radius * 0.78);
      ctx.lineTo(-e.radius * 0.45, 0);
      ctx.lineTo(-e.radius * 0.8, e.radius * 0.78);
      ctx.closePath();
      ctx.fill();
    } else if (e.kind === 'brute') {
      this._drawPolygon(ctx, 6, e.radius);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(e.radius * 1.25, 0);
      ctx.lineTo(0, -e.radius * 0.75);
      ctx.lineTo(-e.radius * 1.1, 0);
      ctx.lineTo(0, e.radius * 0.75);
      ctx.closePath();
      ctx.fill();
    }

    ctx.rotate(-ang);
    ctx.scale(1 / hitPop, 1 / hitPop);

    if (isFrozen) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, -e.radius - 6);
      ctx.lineTo(e.radius + 6, 0);
      ctx.lineTo(0, e.radius + 6);
      ctx.lineTo(-e.radius - 6, 0);
      ctx.closePath();
      ctx.stroke();
    }

    if (isRooted) {
      this._renderClampBracket(ctx, e.radius + 5);
    }

    if (e.hp < e.maxHp) {
      const bw = Math.max(24, e.radius * 1.85);
      ctx.fillStyle = 'rgba(0,0,0,0.68)';
      ctx.fillRect(-bw / 2, -e.radius - 10, bw, 4.5);
      ctx.fillStyle = isFlashing ? '#ffffff' : e.color;
      ctx.fillRect(-bw / 2, -e.radius - 10, bw * Math.max(0, e.hp / e.maxHp), 4.5);
    }

    ctx.restore();
  }

  private _renderClampBracket(ctx: CanvasRenderingContext2D, r: number): void {
    ctx.save();
    ctx.strokeStyle = '#d6fff8';
    ctx.shadowColor = '#7efce0';
    ctx.shadowBlur = 10;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, r, -0.85, 0.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r, Math.PI - 0.85, Math.PI + 0.85);
    ctx.stroke();
    ctx.restore();
  }

  private _renderBonusOffscreenIndicators(ctx: CanvasRenderingContext2D, p: PlayerState, w: number, h: number): void {
    const pad = 34;
    for (const e of this.enemies) {
      if (e.dead || e.kind !== 'bonus') continue;
      const sx = w / 2 + (e.x - p.x);
      const sy = h / 2 + (e.y - p.y);
      if (sx > 18 && sx < w - 18 && sy > 18 && sy < h - 18) continue;

      const ang = Math.atan2(sy - h / 2, sx - w / 2);
      const cx = Math.max(pad, Math.min(w - pad, sx));
      const cy = Math.max(pad, Math.min(h - pad, sy));

      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = e.color || '#ffe047';
      ctx.shadowColor = e.color || '#ffe047';
      ctx.shadowBlur = 12;

      ctx.save();
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-6, -8);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-6, 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.font = '800 10px "Inter", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(e.bonusLabel || '★ BONUS', 0, -14);
      ctx.restore();
    }
  }

  private _drawPolygon(ctx: CanvasRenderingContext2D, sides: number, radius: number): void {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const x = Math.cos(a) * radius;
      const y = Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  private _drawStar(ctx: CanvasRenderingContext2D, points: number, outerR: number, innerR: number): void {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i / (points * 2)) * Math.PI * 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }
}
