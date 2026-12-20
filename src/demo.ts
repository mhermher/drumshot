// Interactive 10-Piece Weapon & 4-Bar Differential Flair Showcase Demo (Strict TypeScript + lit-html)

import './demo.css';
import { BeatAudioEngine, STEPS_PER_BAR } from './audio';
import type { DrumVariant, InstrumentAudioType, LegacyScheduleResult, ScheduledHit } from './types';
import { mountDemoShell, renderDemoWeaponList, type DemoWeaponSpec } from './ui/demoTemplates';

const DEMO_WEAPONS: readonly DemoWeaponSpec[] = [
  {
    id: 'kick',
    name: 'Bass Kick',
    tag: 'ENERGY-BUDGET 300° PUSH',
    color: '#ff5a36',
    desc: '0-DMG shared energy pushback across 300° (back-60° strongest, side-back 2nd, front-side 3rd, front-60° none): blasts a lone enemy far away, or splits energy across crowds!',
    soloSteps: [0, 4]
  },
  {
    id: 'snare',
    name: 'Snare Shot (1× · Ghost)',
    tag: 'DIRECTED BOLT',
    color: '#00e5ff',
    desc: 'Crisp piercing cyan bolt on Beats 2 & 4 — plus Ghost Notes (g) fire broader, larger-diameter, lower-damage pocket pulses!',
    soloSteps: [2, 6]
  },
  {
    id: 'snare_ghost',
    audioType: 'snare',
    name: 'Snare Ghost Note (g)',
    tag: 'WIDE LOW-DMG PULSE',
    color: '#7ef3ff',
    desc: 'A very light snare tap between main beats — fires a broader, larger-diameter translucent cyan pulse that softly chips crowds in the pocket.',
    soloSteps: [1, 3, 5, 7]
  },
  {
    id: 'rim',
    name: 'Snare Rimshot (◆)',
    tag: 'TIGHT SHRAPNEL SPRAY',
    color: '#a8f4ff',
    desc: 'Notated directly on the SNARE row (◆) — breaks your Snare shot into a tight, punchy forward cyan-white shrapnel spray!',
    soloSteps: [1, 5]
  },
  {
    id: 'hihat_open',
    audioType: 'hihat',
    audioVariant: 'open',
    name: 'Open Hi-Hat (○ — 0 → 2d)',
    tag: 'DIFFUSE 0 → 2d',
    color: '#a8ffee',
    desc: 'Diffuse 360° shrapnel moving outward from center (0) to outer ring 2d. Light diffuse damage, 0 freeze, 0 pushback.',
    soloSteps: [1, 3, 5, 7]
  },
  {
    id: 'hihat_closed',
    audioType: 'hihat',
    audioVariant: 'closed',
    name: 'Closed Hi-Hat (· — Ring at d)',
    tag: 'RING AT d · NO FREEZE',
    color: '#7efce0',
    desc: 'Crisp glowing damage ring right at inner diameter d (half of 2d). Pure ring damage — no freezing, no bracketing, no pushback.',
    soloSteps: [0, 1, 2, 3, 4, 5, 6, 7]
  },
  {
    id: 'hihat_pedal',
    audioType: 'hihat',
    audioVariant: 'pedal',
    name: 'Hi-Hat Pedal (✕ — d → 2d)',
    tag: 'DIFFUSE d → 2d',
    color: '#d6fff8',
    desc: 'Foot-pedal "CHICK!" sprays 360° diffuse shrapnel outward across the outer band from inner ring d to outer ring 2d (0 freeze, 0 pushback).',
    soloSteps: [2, 6]
  },
  {
    id: 'hihat',
    name: 'Hi-Hat (Open → Close Clamp)',
    tag: 'CONTRACTS 2d → d',
    color: '#7efce0',
    desc: 'Plays Open (○ on 2-&/4-&: diffuse 0→2d) followed by Closed (· on 1,2,3,4: ring at d). Closing a ringing Open hat contracts its 2d diffusion sharply onto ring d!',
    soloSteps: [0, 2, 3, 4, 6, 7],
    openSteps: [3, 7]
  },
  {
    id: 'ride',
    name: 'Ride Cymbal (Bow · Bell ▲)',
    tag: 'WIDE BOW · TIGHT BELL',
    color: '#7be8ff',
    desc: 'Bow (·): wide icy shimmer fan (0.30 rad) that chills crowds. Bell (▲ on 1 & 3): tight focused crystal lances (0.065 rad) that converge to rapidly Freeze targets!',
    soloSteps: [0, 2, 3, 4, 6, 7],
    bellSteps: [0, 4]
  },
  {
    id: 'ride_bell',
    audioType: 'ride',
    audioVariant: 'bell',
    name: 'Ride Bell (▲ — Tight Focus)',
    tag: 'TIGHT CRYSTAL LANCE',
    color: '#e2fcff',
    desc: 'Cutting metallic Ride Bell PING! Fires a tight, high-velocity cluster of frost lances that converge on a single target for instant Freeze stacks.',
    soloSteps: [0, 2, 4, 6]
  },
  {
    id: 'china',
    name: 'China Flame Arc',
    tag: 'TAP DEPTH + +25% BURN',
    color: '#ff6e24',
    desc: 'Traveling flame crescent that swells to peak width & ignites Burn DoT. Tap ON beat to place its peak right at your click depth + +25% damage (defaults to 165px if untimed)!',
    soloSteps: [0, 4]
  },
  {
    id: 'splash',
    name: 'Splash Grenade',
    tag: 'TAP ON BEAT + +25%',
    color: '#ff66cc',
    desc: 'Telegraphs 1 beat early and explodes ON the Splash beat! Tap ON the Splash beat to snap & detonate right at your click spot for +25% bonus damage!',
    soloSteps: [3, 7]
  },
  {
    id: 'crash',
    name: 'Crash Cymbal',
    tag: 'STRETCH ARC + +25%',
    color: '#ffd13b',
    desc: 'Sweeping melee cleave! Tap ON beat to stretch/shrink reach (constant integral damage: closer = wider & heavier, farther = longer & narrower) + +25% timed bonus!',
    soloSteps: [0]
  },
  {
    id: 'hitom',
    name: 'High Tom',
    tag: 'FASTEST PINBALL',
    color: '#c06cff',
    desc: 'Highest pitch = fastest & bounciest! Zips at 690 px/s across up to 7 enemies with minimal knockback.',
    soloSteps: [1, 5, 7]
  },
  {
    id: 'midtom',
    name: 'Mid Tom',
    tag: 'MID SPLITTING BOUNCE',
    color: '#eb6bff',
    desc: 'Medium speed & moderate shove — SPLITS into 2 separate bouncing orbs on its first bounce!',
    soloSteps: [3, 7]
  },
  {
    id: 'lotom',
    name: 'Floor Tom',
    tag: 'SLOW HEAVY PUSHBACK',
    color: '#ff9640',
    desc: 'Lowest pitch = slowest & heaviest shove! Booming cannonball that blasts crowds backward with quake pushback on EVERY bounce!',
    soloSteps: [3, 7]
  }
];

interface DemoEnemy {
  x: number;
  y: number;
  kbX: number;
  kbY: number;
  radius: number;
  hp: number;
  maxHp: number;
  baseSpeed: number;
  targetOrbit: number;
  chillTimer: number;
  chillStacks: number;
  freezeTimer: number;
  rootTimer: number;
  burnTimer: number;
  burnDps: number;
  burnTickTimer: number;
  hitFlash: number;
  color: string;
}

interface DemoProjectile {
  kind:
    | 'snare'
    | 'snare_ghost'
    | 'snare_rim_shard'
    | 'hat_shard'
    | 'ride_frost'
    | 'ride_bell'
    | 'hitom'
    | 'midtom'
    | 'lotom_bounce';
  x: number;
  y: number;
  vx: number;
  vy: number;
  maxRange?: number;
  radius: number;
  damage: number;
  pierce?: number;
  knockback?: number;
  bouncesLeft?: number;
  canSplit?: boolean;
  lastHit?: DemoEnemy | null;
  hitSet: Set<DemoEnemy>;
  color: string;
  life: number;
}

interface DemoShockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  alpha: number;
  thick: boolean;
  rearAngle?: number;
}

interface DemoCrescentWave {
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
  hitSet: Set<DemoEnemy>;
  emberTimer: number;
  life: number;
  maxLife: number;
}

interface DemoGrenade {
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  x: number;
  y: number;
  elapsed: number;
  duration: number;
  blastRadius: number;
  color: string;
}

interface DemoSuspendedShard {
  ang: number;
  r: number;
  targetR: number;
  x: number;
  y: number;
  spin: number;
  life: number;
}

interface DemoClampJaw {
  mode: 'bracket' | 'ring_line';
  radius: number;
  targetRadius: number;
  startRadius: number;
  angle: number;
  life: number;
  maxLife: number;
  strong: boolean;
}

interface DemoClampShard {
  ang: number;
  startR: number;
  targetR: number;
  r: number;
  life: number;
  maxLife: number;
}

interface DemoLineVfx {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color?: string;
  life: number;
  maxLife: number;
}

interface DemoSlash {
  angle: number;
  arc: number;
  range: number;
  life: number;
  maxLife: number;
}

interface DemoParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

interface DemoFloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export class WeaponDemoLab {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  audio: BeatAudioEngine;

  mode: 'solo' | 'phrase' = 'solo';
  selectedWeapon = 'kick';
  isPlaying = true;
  activeStep = 0;
  activeBar = 0;
  width = 800;
  height = 600;

  mouse = { x: 0, y: 0, active: false };
  aimAngle = -0.3;
  pendingTap: { perfTime: number; x: number; y: number; angle: number; depth: number; used: boolean } | null = null;

  enemies: DemoEnemy[] = [];
  projectiles: DemoProjectile[] = [];
  shockwaves: DemoShockwave[] = [];
  slashes: DemoSlash[] = [];
  crescentWaves: DemoCrescentWave[] = [];
  grenades: DemoGrenade[] = [];
  suspendedShards: DemoSuspendedShard[] = [];
  clampJaws: DemoClampJaw[] = [];
  clampShards: DemoClampShard[] = [];
  chokeTrails: DemoLineVfx[] = [];
  ricochetBeams: DemoLineVfx[] = [];
  particles: DemoParticle[] = [];
  floatingTexts: DemoFloatingText[] = [];
  screenShake = 0;
  kickFlash = 0;
  lastTime = 0;

  constructor() {
    const root = document.getElementById('demo-root');
    if (!root) throw new Error('Missing #demo-root');
    mountDemoShell(root);

    this.canvas = document.getElementById('demo-canvas') as HTMLCanvasElement;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Could not get demo 2D context');
    this.ctx = ctx;

    this.audio = new BeatAudioEngine();
    this.audio.setBpm(108);
    this.audio.onScheduleStep = (step, bar, time, stepDur) =>
      this._onScheduleStep(step, bar, time, stepDur);

    this._renderSidebar();
    this._bindEvents();
    this._resize();
    this._spawnTargetWave();

    this.lastTime = performance.now();
    requestAnimationFrame((t) => this._frame(t));
  }

  private _renderSidebar(): void {
    const list = document.getElementById('weapon-list');
    if (list) {
      renderDemoWeaponList(list, DEMO_WEAPONS, this.selectedWeapon, this.mode, (id) => {
        this._ensureAudioStarted();
        this.mode = 'solo';
        this.selectedWeapon = id;
        this._updateSelectionUI();
      });
    }
    this._updateSelectionUI();
  }

  private _bindEvents(): void {
    window.addEventListener('resize', () => this._resize());
    if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
      const ro = new ResizeObserver(() => this._resize());
      ro.observe(this.canvas.parentElement);
    }

    const updatePointerAim = (clientX: number, clientY: number) => {
      const r = this.canvas.getBoundingClientRect();
      this.mouse.x = r.width > 0 ? ((clientX - r.left) / r.width) * this.width : this.width / 2;
      this.mouse.y = r.height > 0 ? ((clientY - r.top) / r.height) * this.height : this.height / 2;
      this.mouse.active = true;
      const dx = this.mouse.x - this.width / 2;
      const dy = this.mouse.y - this.height / 2;
      const dist = Math.hypot(dx, dy);
      if (dist > 4) {
        this.aimAngle = Math.atan2(dy, dx);
      }
      const maxDepth = Math.min(340, Math.max(195, Math.min(this.width, this.height) * 0.45));
      return {
        angle: dist > 4 ? Math.atan2(dy, dx) : this.aimAngle,
        depth: Math.max(72, Math.min(maxDepth, dist || 165))
      };
    };

    window.addEventListener('mousemove', (e) => {
      updatePointerAim(e.clientX, e.clientY);
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      this._ensureAudioStarted();
      const { angle, depth } = updatePointerAim(e.clientX, e.clientY);
      const tapX = Math.cos(angle) * depth;
      const tapY = Math.sin(angle) * depth;

      const isCymbalSolo =
        this.mode === 'phrase' ||
        this.selectedWeapon === 'crash' ||
        this.selectedWeapon === 'china' ||
        this.selectedWeapon === 'splash' ||
        this.selectedWeapon === 'ride' ||
        this.selectedWeapon === 'ride_bell';

      if (isCymbalSolo && this.isPlaying) {
        // Buffer timed on-beat cymbal tap so user can practice timing clicks on the beat!
        this.pendingTap = { perfTime: performance.now(), x: tapX, y: tapY, angle, depth, used: false };
        this.floatingTexts.push({
          x: tapX,
          y: tapY - 10,
          text: '◎',
          color: 'rgba(255, 224, 102, 0.85)',
          life: 0.2,
          maxLife: 0.2
        });
        return;
      }

      this.pendingTap = { perfTime: performance.now(), x: tapX, y: tapY, angle, depth, used: false };
      if (this.selectedWeapon === 'splash') {
        this._detonateReadyGrenades();
      } else if (this.selectedWeapon === 'hihat_open') {
        this.audio.previewHit('hihat', 0.98, 'open');
        this._fireDemoWeapon('hihat', 'open');
      } else if (this.selectedWeapon === 'hihat_pedal') {
        this.audio.previewHit('hihat', 1.0, 'pedal');
        this._fireDemoWeapon('hihat', 'pedal');
      } else if (this.selectedWeapon === 'hihat_closed') {
        this.audio.previewHit('hihat', 0.9, 'closed');
        this._fireDemoWeapon('hihat', 'closed');
      } else if (this.selectedWeapon === 'ride_bell') {
        this.audio.previewHit('ride', 1.0, 'bell');
        this._fireDemoWeapon('ride', 'bell');
      } else if (this.selectedWeapon === 'snare_ghost') {
        this.audio.previewHit('snare', 0.45);
        this._fireDemoWeapon('snare', 'ghost');
      } else {
        const variant: DrumVariant =
          this.selectedWeapon === 'hihat' ? (this.suspendedShards.length > 0 ? 'closed' : 'open') : null;
        this.audio.previewHit(this.selectedWeapon as InstrumentAudioType, 1.0, variant);
        this._fireDemoWeapon(this.selectedWeapon as InstrumentAudioType, variant);
      }
    });

    document.getElementById('btn-play')?.addEventListener('click', (e) => {
      this._ensureAudioStarted();
      const target = e.currentTarget as HTMLButtonElement;
      if (this.isPlaying) {
        this.isPlaying = false;
        this.audio.pause();
        target.textContent = 'Play Beat';
        target.classList.remove('active');
      } else {
        this.isPlaying = true;
        this.audio.resume();
        target.textContent = 'Pause Beat';
        target.classList.add('active');
      }
    });

    document.getElementById('btn-mode')?.addEventListener('click', () => {
      this._ensureAudioStarted();
      this.mode = this.mode === 'solo' ? 'phrase' : 'solo';
      this._renderSidebar();
    });

    document.getElementById('btn-spawn')?.addEventListener('click', () => {
      this._ensureAudioStarted();
      this.enemies = [];
      this._spawnTargetWave();
    });

    window.addEventListener('pointerdown', () => this._ensureAudioStarted(), { once: true });
  }

  private _ensureAudioStarted(): void {
    if (!this.audio.isRunning) {
      this.audio.start();
    } else if (this.audio.ctx?.state === 'suspended') {
      void this.audio.ctx.resume();
    }
  }

  private _updateSelectionUI(): void {
    const list = document.getElementById('weapon-list');
    if (list) {
      renderDemoWeaponList(list, DEMO_WEAPONS, this.selectedWeapon, this.mode, (id) => {
        this._ensureAudioStarted();
        this.mode = 'solo';
        this.selectedWeapon = id;
        this._updateSelectionUI();
      });
    }
    const modeBtn = document.getElementById('btn-mode');
    if (modeBtn) {
      modeBtn.textContent = this.mode === 'solo' ? 'Mode: Solo Weapon' : 'Mode: Full 4-Bar Phrase';
      modeBtn.classList.toggle('active', this.mode === 'phrase');
    }

    const wDef = DEMO_WEAPONS.find((w) => w.id === this.selectedWeapon);
    const hud = document.getElementById('hud-active');
    if (hud && wDef) {
      hud.textContent =
        this.mode === 'solo'
          ? `Solo Testing: ${wDef.name} (${wDef.tag})`
          : 'Full 4-Bar Phrase: Common Groove + Flairs (B1 Crash • B2 Rim + China • B3 Splash Bomb • B4 3-Tom Fill)';
    }
  }

  private _resize(): void {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = parent.clientWidth;
    this.height = parent.clientHeight;
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private _spawnTargetWave(): void {
    const count = 14;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
      const targetOrbit = i % 3 === 0 ? 78 : 138;
      const dist = targetOrbit + (Math.random() - 0.5) * 24;
      this.enemies.push({
        x: Math.cos(ang) * dist,
        y: Math.sin(ang) * dist,
        kbX: 0,
        kbY: 0,
        radius: i % 4 === 0 ? 20 : 14,
        hp: 240,
        maxHp: 240,
        baseSpeed: 32,
        targetOrbit,
        chillTimer: 0,
        chillStacks: 0,
        freezeTimer: 0,
        rootTimer: 0,
        burnTimer: 0,
        burnDps: 0,
        burnTickTimer: 0,
        hitFlash: 0,
        color: i % 4 === 0 ? '#ff6b4a' : '#ff3b7f'
      });
    }
  }

  private _onScheduleStep(step: number, bar: number, _time: number, stepDur: number): LegacyScheduleResult {
    const main: ScheduledHit[] = [];
    const sub: ScheduledHit[] = [];

    if (this.mode === 'solo') {
      const w = DEMO_WEAPONS.find((d) => d.id === this.selectedWeapon);
      if (!w) return { main, sub };
      if (w.id === 'splash') {
        const nextTwo = (step + 2) % STEPS_PER_BAR;
        if (w.soloSteps.includes(nextTwo)) {
          main.push({ type: 'splash_lob', silent: true, travelTime: stepDur * 2 });
        }
        if (w.soloSteps.includes(step)) {
          main.push({ type: 'splash', vel: 1.0 });
        }
      } else if (w.id === 'hihat_open') {
        if (w.soloSteps.includes(step)) {
          main.push({ type: 'hihat', vel: 0.98, variant: 'open' });
        }
      } else if (w.id === 'hihat_pedal') {
        if (w.soloSteps.includes(step)) {
          main.push({ type: 'hihat', vel: 1.0, variant: 'pedal' });
        }
      } else if (w.id === 'hihat_closed') {
        if (w.soloSteps.includes(step)) {
          main.push({ type: 'hihat', vel: step % 2 === 0 ? 0.92 : 0.72, variant: 'closed' });
        }
      } else if (w.id === 'ride_bell') {
        if (w.soloSteps.includes(step)) {
          main.push({ type: 'ride', vel: 1.0, variant: 'bell' });
        }
      } else if (w.id === 'snare_ghost') {
        if (w.soloSteps.includes(step)) {
          sub.push({ type: 'snare', vel: 0.45, variant: 'ghost' });
        }
      } else if (w.soloSteps.includes(step)) {
        let variant: DrumVariant = null;
        if (w.id === 'hihat') {
          variant = w.pedalSteps?.includes(step) ? 'pedal' : w.openSteps?.includes(step) ? 'open' : 'closed';
        } else if (w.id === 'ride') {
          variant = w.bellSteps?.includes(step) ? 'bell' : null;
        }
        main.push({ type: w.id as InstrumentAudioType, vel: step % 2 === 0 ? 1.0 : 0.82, variant });
      }
      return { main, sub };
    }

    // Full 4-Bar Phrase Mode
    if (step === 0 || step === 4) main.push({ type: 'kick', vel: 1.0 });
    if (step === 2 || step === 6) main.push({ type: 'snare', vel: 1.0 });
    if (step === 3 || step === 7) main.push({ type: 'hihat', vel: 0.95, variant: 'open' });
    else if (step === 0 || step === 4) main.push({ type: 'hihat', vel: 1.0, variant: 'pedal' });
    else main.push({ type: 'hihat', vel: 0.78, variant: 'closed' });
    if (step === 0 || step === 4) {
      main.push({ type: 'ride', vel: bar === 2 ? 0.92 : 0.72, variant: bar === 2 ? 'bell' : null });
    }

    if (bar === 0 && step === 0) main.push({ type: 'crash', vel: 1.0 });
    if (bar === 1 && (step === 1 || step === 5)) main.push({ type: 'rim', vel: 0.96 });
    if (bar === 1 && step === 4) main.push({ type: 'china', vel: 0.98 });
    if (bar === 2 && step === 4) main.push({ type: 'splash_lob', silent: true, travelTime: stepDur * 2 });
    if (bar === 2 && step === 6) main.push({ type: 'splash', vel: 1.05 });

    if (bar === 3) {
      if (step === 4) {
        main.push({ type: 'hitom', vel: 0.94 });
        sub.push({ type: 'hitom', vel: 0.84 });
      } else if (step === 5) {
        main.push({ type: 'midtom', vel: 0.96 });
      } else if (step === 6) {
        main.push({ type: 'midtom', vel: 0.92 });
        sub.push({ type: 'lotom', vel: 0.94 });
      } else if (step === 7) {
        main.push({ type: 'lotom', vel: 1.05 });
        sub.push({ type: 'snare', vel: 0.9 });
      }
    }

    return { main, sub };
  }

  private _consumeDemoTap(): { x: number; y: number; angle: number; depth: number } | null {
    if (!this.pendingTap || this.pendingTap.used) return null;
    if (performance.now() - this.pendingTap.perfTime > 220) return null;
    this.pendingTap.used = true;
    return this.pendingTap;
  }

  private _lobSplashGrenade(travelTime: number): void {
    const targetDist = 165;
    this.grenades.push({
      startX: 0,
      startY: 0,
      targetX: Math.cos(this.aimAngle) * targetDist,
      targetY: Math.sin(this.aimAngle) * targetDist,
      x: 0,
      y: 0,
      elapsed: 0,
      duration: Math.max(0.28, travelTime),
      blastRadius: 110,
      color: '#ff66cc'
    });
  }

  private _detonateReadyGrenades(): void {
    const tap = this._consumeDemoTap();
    let boomed = false;
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      if (g.elapsed >= g.duration * 0.5) {
        if (tap) {
          this.ricochetBeams.push({ x1: g.x, y1: g.y, x2: tap.x, y2: tap.y, color: '#ffe066', life: 0.24, maxLife: 0.24 });
          g.targetX = tap.x;
          g.targetY = tap.y;
          g.color = '#ffe066';
        }
        this._explodeGrenade(g, Boolean(tap));
        this.grenades.splice(i, 1);
        boomed = true;
      }
    }
    if (!boomed && this.mode === 'solo') {
      const targetX = tap ? tap.x : Math.cos(this.aimAngle) * 165;
      const targetY = tap ? tap.y : Math.sin(this.aimAngle) * 165;
      this._explodeGrenade(
        {
          targetX,
          targetY,
          blastRadius: 110,
          color: tap ? '#ffe066' : '#ff66cc'
        },
        Boolean(tap)
      );
    }
  }

  private _explodeGrenade(
    g: Pick<DemoGrenade, 'targetX' | 'targetY' | 'blastRadius' | 'color'>,
    isTimed = false
  ): void {
    this.screenShake = Math.max(this.screenShake, isTimed ? 7.6 : 6.4);
    this.shockwaves.push({
      x: g.targetX,
      y: g.targetY,
      radius: 12,
      maxRadius: g.blastRadius,
      color: g.color,
      alpha: 1,
      thick: true
    });
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 190;
      this.particles.push({
        x: g.targetX,
        y: g.targetY,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        color: i % 2 === 0 ? '#ffffff' : g.color,
        size: 3.6,
        life: 0.4,
        maxLife: 0.4
      });
    }
    for (const e of this.enemies) {
      const dx = e.x - g.targetX;
      const dy = e.y - g.targetY;
      const d = Math.hypot(dx, dy);
      if (d <= g.blastRadius + e.radius) {
        this._hitEnemy(e, isTimed ? 68 : 54, g.color);
        e.kbX += (dx / (d || 1)) * 85;
        e.kbY += (dy / (d || 1)) * 85;
      }
    }
    this.floatingTexts.push({
      x: g.targetX,
      y: g.targetY - 22,
      text: isTimed ? 'SPLASH +25%!' : 'BOOM!',
      color: isTimed ? '#ffe066' : '#ff9be0',
      life: 0.52,
      maxLife: 0.52
    });
  }

  private _triggerOpenCloseClamp(): void {
    const innerR = 78;
    const outerR = 156;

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
        x1: Math.cos(sh.ang) * startR,
        y1: Math.sin(sh.ang) * startR,
        x2: Math.cos(sh.ang) * innerR,
        y2: Math.sin(sh.ang) * innerR,
        life: 0.21,
        maxLife: 0.21
      });
    }
    this.suspendedShards = [];

    this.clampJaws.push({
      mode: 'ring_line',
      radius: innerR + 12,
      startRadius: innerR + 12,
      targetRadius: innerR,
      angle: this.aimAngle,
      life: 0.24,
      maxLife: 0.24,
      strong: true
    });

    this.screenShake = Math.max(this.screenShake, 2.0);
    for (const e of this.enemies) {
      const dist = Math.hypot(e.x, e.y);
      if (dist >= innerR - e.radius - 12 && dist <= outerR + e.radius) {
        this._hitEnemy(e, 20, '#d6fff8');
      }
    }
    this.floatingTexts.push({
      x: 0,
      y: -66,
      text: 'CHK!',
      color: '#d6fff8',
      life: 0.36,
      maxLife: 0.36
    });
  }

  private _fireDemoWeapon(type: InstrumentAudioType, variant: DrumVariant = null, travelTime = 0.5): void {
    if (type === 'splash_lob') {
      this._lobSplashGrenade(travelTime);
      return;
    }
    if (type === 'splash') {
      this._detonateReadyGrenades();
      return;
    }

    if (type === 'kick') {
      this.kickFlash = 1.0;
      this.screenShake = Math.max(this.screenShake, 3.6);
      const radius = 152;
      const totalEnergy = 235;
      const aimX = Math.cos(this.aimAngle);
      const aimY = Math.sin(this.aimAngle);
      const rearAngle = this.aimAngle + Math.PI;
      for (let i = 0; i < 3; i++) {
        this.shockwaves.push({
          x: 0,
          y: 0,
          radius: 18 - i * 14,
          maxRadius: radius - i * 14,
          color: i === 0 ? '#ff6a3d' : '#ff3d1f',
          alpha: 1 - i * 0.22,
          thick: i === 0,
          rearAngle
        });
      }
      // 4-tier 300° directional weights: Back 60° (1.0), Side-back 60°s (0.65), Front-side 60°s (0.32), Front 60° (0.0)
      const COS_BACK = Math.cos(Math.PI / 6); // +0.866
      const COS_FRONT_CUTOFF = -Math.cos(Math.PI / 6); // -0.866
      const targets: Array<{ e: DemoEnemy; nx: number; ny: number; weight: number }> = [];
      let totalWeight = 0;
      for (const e of this.enemies) {
        const dist = Math.hypot(e.x, e.y);
        if (dist < 0.01 || dist > radius + e.radius) continue;
        const nx = e.x / dist;
        const ny = e.y / dist;
        const dotRear = -(nx * aimX + ny * aimY);
        if (dotRear <= COS_FRONT_CUTOFF) continue; // Front 60°: strictly ZERO pushback
        const weight = dotRear >= COS_BACK ? 1.0 : dotRear >= 0 ? 0.65 : 0.32;
        targets.push({ e, nx, ny, weight });
        totalWeight += weight;
      }
      if (targets.length > 0) {
        const energyDenom = Math.max(1.0, totalWeight);
        for (const t of targets) {
          const impulse = Math.min(260, (totalEnergy * t.weight) / energyDenom);
          t.e.kbX += t.nx * impulse;
          t.e.kbY += t.ny * impulse;
        }
      }
      return;
    }

    if (type === 'snare') {
      if (variant === 'ghost') {
        this.projectiles.push({
          kind: 'snare_ghost',
          x: Math.cos(this.aimAngle) * 22,
          y: Math.sin(this.aimAngle) * 22,
          vx: Math.cos(this.aimAngle) * 430,
          vy: Math.sin(this.aimAngle) * 430,
          radius: 13.5,
          damage: 15,
          pierce: Infinity,
          hitSet: new Set(),
          color: '#7ef3ff',
          life: 1.35
        });
        return;
      }
      this.projectiles.push({
        kind: 'snare',
        x: Math.cos(this.aimAngle) * 20,
        y: Math.sin(this.aimAngle) * 20,
        vx: Math.cos(this.aimAngle) * 650,
        vy: Math.sin(this.aimAngle) * 650,
        radius: 6,
        damage: 36,
        pierce: Infinity,
        hitSet: new Set(),
        color: '#00e5ff',
        life: 1.4
      });
      return;
    }

    if (type === 'hihat') {
      const innerR = 78;
      const outerR = 156;
      const spd = 480;

      if (variant === 'open') {
        // Diffuse 360° shrapnel moving 0 → 2d (toned-down early damage, 0 freeze, 0 pushback)
        const maxLife = Math.max(0.24, (outerR - 14) / spd);
        for (let i = 0; i < 12; i++) {
          const ang = this.aimAngle + (i / 12) * Math.PI * 2 + (Math.random() - 0.5) * 0.08;
          this.projectiles.push({
            kind: 'hat_shard',
            x: Math.cos(ang) * 16,
            y: Math.sin(ang) * 16,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            maxRange: outerR,
            radius: 3.6,
            damage: 6,
            pierce: 0,
            hitSet: new Set(),
            color: '#a8ffee',
            life: maxLife
          });
        }
        this.suspendedShards = [];
        for (let i = 0; i < 12; i++) {
          const ang = this.aimAngle + (i / 12) * Math.PI * 2 + 0.14;
          const targetR = Math.min(outerR, innerR + (0.35 + (i % 3) * 0.3) * innerR);
          this.suspendedShards.push({
            ang,
            r: innerR * 0.5,
            targetR,
            x: Math.cos(ang) * (innerR * 0.5),
            y: Math.sin(ang) * (innerR * 0.5),
            spin: ang,
            life: 0.68
          });
        }
      } else if (variant === 'pedal') {
        // Pedal (✕): diffuse 360° shrapnel moving d → 2d (0 freeze, 0 pushback)
        const bandLife = Math.max(0.16, (outerR - innerR + 10) / spd);
        this.clampJaws.push({
          mode: 'ring_line',
          radius: innerR,
          startRadius: innerR,
          targetRadius: innerR + 5,
          angle: this.aimAngle,
          life: 0.16,
          maxLife: 0.16,
          strong: false
        });
        for (let i = 0; i < 12; i++) {
          const ang = this.aimAngle + (i / 12) * Math.PI * 2 + (Math.random() - 0.5) * 0.08;
          this.projectiles.push({
            kind: 'hat_shard',
            x: Math.cos(ang) * innerR,
            y: Math.sin(ang) * innerR,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            maxRange: outerR,
            radius: 3.8,
            damage: 7,
            pierce: 0,
            hitSet: new Set(),
            color: '#d6fff8',
            life: bandLife
          });
        }
        if (this.suspendedShards.length > 0) {
          this._triggerOpenCloseClamp();
        }
      } else {
        // Closed (·): crisp glowing damage ring right at inner diameter d (0 freeze, 0 pushback)
        this.clampJaws.push({
          mode: 'ring_line',
          radius: innerR + 4,
          startRadius: innerR + 4,
          targetRadius: innerR,
          angle: this.aimAngle,
          life: 0.22,
          maxLife: 0.22,
          strong: false
        });
        for (const e of this.enemies) {
          const dist = Math.hypot(e.x, e.y);
          if (Math.abs(dist - innerR) <= 22 + e.radius) {
            this._hitEnemy(e, 16, '#a8ffee');
          }
        }
        if (this.suspendedShards.length > 0) {
          this._triggerOpenCloseClamp();
        }
      }
      return;
    }

    if (type === 'ride') {
      const tap = this._consumeDemoTap();
      const timedMult = tap ? 1.25 : 1.0;
      const fireAngle = tap ? tap.angle : this.aimAngle;
      const isBell = variant === 'bell';
      const spread = isBell ? 0.065 : 0.3;
      const spd = isBell ? 650 : 520;
      const dmg = (isBell ? 21 : 18) * timedMult;
      for (let i = -1; i <= 1; i++) {
        const a = fireAngle + i * spread;
        this.projectiles.push({
          kind: isBell ? 'ride_bell' : 'ride_frost',
          x: Math.cos(a) * 18,
          y: Math.sin(a) * 18,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          radius: (isBell ? 5.2 : 5.5) + (tap ? 0.8 : 0),
          damage: dmg,
          pierce: 1,
          hitSet: new Set(),
          color: tap ? '#ffe878' : isBell ? '#e2fcff' : '#8cf0ff',
          life: isBell ? 1.15 : 1.2
        });
      }
      if (tap) {
        this.floatingTexts.push({
          x: Math.cos(fireAngle) * 58,
          y: Math.sin(fireAngle) * 58 - 12,
          text: isBell ? 'BELL +25%!' : 'RIDE +25%!',
          color: '#ffe066',
          life: 0.48,
          maxLife: 0.48
        });
      }
      return;
    }

    if (type === 'china') {
      const tap = this._consumeDemoTap();
      const timedMult = tap ? 1.25 : 1.0;
      const fireAngle = tap ? tap.angle : this.aimAngle;
      this.screenShake = Math.max(this.screenShake, tap ? 6.2 : 4.5);
      const peakDist = tap ? Math.max(76, Math.min(340, tap.depth)) : 165;
      const startOffset = 24;
      const peakTravel = Math.max(48, peakDist - startOffset);
      const totalTravel = peakTravel + Math.max(120, peakTravel * 0.85);
      const maxHalfWidth = 71;
      const life = totalTravel / 370;
      this.crescentWaves.push({
        x: Math.cos(fireAngle) * startOffset,
        y: Math.sin(fireAngle) * startOffset,
        vx: Math.cos(fireAngle) * 370,
        vy: Math.sin(fireAngle) * 370,
        angle: fireAngle,
        traveled: 0,
        peakTravel,
        totalTravel,
        maxHalfWidth,
        halfWidth: maxHalfWidth * 0.32,
        bloom: 0,
        damage: 32 * timedMult,
        burnDps: 24 * timedMult,
        burnDuration: 3.2,
        color: tap ? '#ffe066' : '#ff6e24',
        hitSet: new Set(),
        emberTimer: 0,
        life,
        maxLife: life
      });
      if (tap) {
        this.floatingTexts.push({
          x: tap.x,
          y: tap.y - 18,
          text: 'CHINA +25%!',
          color: '#ffe066',
          life: 0.5,
          maxLife: 0.5
        });
      }
      return;
    }

    if (type === 'crash') {
      const tap = this._consumeDemoTap();
      const timedMult = tap ? 1.25 : 1.0;
      const fireAngle = tap ? tap.angle : this.aimAngle;
      const baseRange = 165;
      const baseArc = Math.PI * 1.05;
      const range = tap ? Math.max(92, Math.min(315, tap.depth)) : baseRange;
      // Keep sector integral damage (dmg * R² * arc) approximately constant as reach stretches!
      const arc = Math.max(0.42, Math.min(Math.PI * 1.55, baseArc * (baseRange / range)));
      const integralMult = Math.max(0.42, Math.min(1.85, (baseRange * baseRange * baseArc) / (range * range * arc)));
      const hitDmg = 68 * integralMult * timedMult;
      this.screenShake = Math.max(this.screenShake, tap ? 7.4 : 5.8);
      this.slashes.push({ angle: fireAngle, arc, range, life: 0.3, maxLife: 0.3 });
      for (const e of this.enemies) {
        const dist = Math.hypot(e.x, e.y);
        if (dist > range + e.radius) continue;
        let diff = Math.atan2(e.y, e.x) - fireAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) <= arc * 0.55) {
          this._hitEnemy(e, hitDmg, tap ? '#ffe878' : '#ffd13b');
          e.kbX += (e.x / (dist || 1)) * 95;
          e.kbY += (e.y / (dist || 1)) * 95;
        }
      }
      if (tap) {
        this.floatingTexts.push({
          x: Math.cos(fireAngle) * Math.min(range * 0.72, 190),
          y: Math.sin(fireAngle) * Math.min(range * 0.72, 190) - 18,
          text: 'CRASH +25%!',
          color: '#ffe066',
          life: 0.52,
          maxLife: 0.52
        });
      }
      return;
    }

    if (type === 'rim') {
      const pellets = 5;
      for (let i = 0; i < pellets; i++) {
        const frac = i / (pellets - 1) - 0.5;
        const a = this.aimAngle + frac * 0.24 + (Math.random() - 0.5) * 0.04;
        const spd = 760 * (0.93 + Math.random() * 0.14);
        this.projectiles.push({
          kind: 'snare_rim_shard',
          x: Math.cos(a) * 22,
          y: Math.sin(a) * 22,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          radius: 4.0,
          damage: 14,
          pierce: 0,
          hitSet: new Set(),
          color: i % 2 === 0 ? '#a8f4ff' : '#00e5ff',
          life: 0.78
        });
      }
      return;
    }

    if (type === 'hitom') {
      this.projectiles.push({
        kind: 'hitom',
        x: Math.cos(this.aimAngle) * 20,
        y: Math.sin(this.aimAngle) * 20,
        vx: Math.cos(this.aimAngle) * 690,
        vy: Math.sin(this.aimAngle) * 690,
        radius: 7.5,
        damage: 26,
        knockback: 32,
        bouncesLeft: 7,
        lastHit: null,
        hitSet: new Set(),
        color: '#c06cff',
        life: 2.2
      });
      return;
    }

    if (type === 'midtom') {
      this.projectiles.push({
        kind: 'midtom',
        x: Math.cos(this.aimAngle) * 20,
        y: Math.sin(this.aimAngle) * 20,
        vx: Math.cos(this.aimAngle) * 470,
        vy: Math.sin(this.aimAngle) * 470,
        radius: 9.5,
        damage: 28,
        knockback: 115,
        bouncesLeft: 4,
        canSplit: true,
        lastHit: null,
        hitSet: new Set(),
        color: '#eb6bff',
        life: 2.3
      });
      return;
    }

    if (type === 'lotom') {
      this.projectiles.push({
        kind: 'lotom_bounce',
        x: Math.cos(this.aimAngle) * 22,
        y: Math.sin(this.aimAngle) * 22,
        vx: Math.cos(this.aimAngle) * 295,
        vy: Math.sin(this.aimAngle) * 295,
        radius: 13,
        damage: 46,
        knockback: 265,
        bouncesLeft: 3,
        lastHit: null,
        hitSet: new Set(),
        color: '#ff9640',
        life: 2.8
      });
    }
  }

  private _hitEnemy(e: DemoEnemy, dmg: number, color: string, isDot = false): void {
    e.hp -= dmg;
    if (!isDot) e.hitFlash = 1.0;
    this.floatingTexts.push({
      x: e.x + (Math.random() - 0.5) * 14,
      y: e.y - e.radius - 8,
      text: Math.max(1, Math.round(dmg)).toString(),
      color: isDot ? '#ffae42' : color,
      life: isDot ? 0.36 : 0.45,
      maxLife: isDot ? 0.36 : 0.45
    });
    if (e.hp <= 0) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 200 + Math.random() * 80;
      e.x = Math.cos(ang) * dist;
      e.y = Math.sin(ang) * dist;
      e.hp = e.maxHp;
      e.chillTimer = 0;
      e.chillStacks = 0;
      e.freezeTimer = 0;
      e.rootTimer = 0;
      e.burnTimer = 0;
      e.burnDps = 0;
    }
  }

  private _frame(now: number): void {
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    if (this.audio.isRunning && !this.audio.isPaused) {
      for (const evt of this.audio.consumeDueEvents()) {
        if (!evt.isSubBeat) {
          this.activeStep = evt.step;
          this.activeBar = evt.bar;
          document.querySelectorAll<HTMLElement>('.step-chip').forEach((el) => {
            el.classList.toggle('on', Number(el.dataset.step) === evt.step);
          });
          document.querySelectorAll<HTMLElement>('.bar-card').forEach((el) => {
            el.classList.toggle('active', Number(el.dataset.bar) === evt.bar);
          });
        }
        for (const trig of evt.triggers) {
          this._fireDemoWeapon(trig.type, trig.variant ?? null, trig.travelTime ?? 0.5);
        }
      }
    }

    this._update(dt);
    this._render();
    requestAnimationFrame((t) => this._frame(t));
  }

  private _update(dt: number): void {
    this.screenShake = Math.max(0, this.screenShake - dt * 26);
    this.kickFlash = Math.max(0, this.kickFlash - dt * 5);

    for (const e of this.enemies) {
      e.hitFlash = Math.max(0, e.hitFlash - dt * 5);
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
          this.particles.push({
            x: e.x + (Math.random() - 0.5) * e.radius * 1.4,
            y: e.y + (Math.random() - 0.5) * e.radius,
            vx: (Math.random() - 0.5) * 28,
            vy: -42 - Math.random() * 48,
            color: Math.random() < 0.5 ? '#ff551a' : '#ffcf40',
            size: 2.6,
            life: 0.34,
            maxLife: 0.34
          });
        }
        if (e.burnTickTimer <= 0) {
          e.burnTickTimer = 0.35;
          this._hitEnemy(e, e.burnDps * 0.35, '#ff6e24', true);
        }
      }

      const speedMult = e.freezeTimer > 0 || e.rootTimer > 0 ? 0.0 : e.chillTimer > 0 ? 0.42 : 1.0;
      const dist = Math.hypot(e.x, e.y) || 1;
      const targetDist = e.targetOrbit;
      const radialPull = (dist - targetDist) * 0.45;
      const orbitSpd = e.baseSpeed * speedMult;
      const nx = e.x / dist;
      const ny = e.y / dist;

      e.x += (-ny * orbitSpd - nx * radialPull * speedMult + e.kbX) * dt;
      e.y += (nx * orbitSpd - ny * radialPull * speedMult + e.kbY) * dt;
      e.kbX *= Math.pow(0.04, dt);
      e.kbY *= Math.pow(0.04, dt);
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
        this.particles.push({
          x: cw.x + perpX * offset,
          y: cw.y + perpY * offset,
          vx: -cw.vx * 0.16 + (Math.random() - 0.5) * 40,
          vy: -cw.vy * 0.16 + (Math.random() - 0.5) * 40,
          color: Math.random() < 0.5 ? '#ff4d1a' : '#ffcf40',
          size: 3.1,
          life: 0.32,
          maxLife: 0.32
        });
      }
      const ax = cw.x - perpX * cw.halfWidth;
      const ay = cw.y - perpY * cw.halfWidth;
      const bx = cw.x + perpX * cw.halfWidth;
      const by = cw.y + perpY * cw.halfWidth;
      const segDx = bx - ax;
      const segDy = by - ay;
      const segL2 = segDx * segDx + segDy * segDy || 1;

      for (const e of this.enemies) {
        if (cw.hitSet.has(e)) continue;
        const t = Math.max(0, Math.min(1, ((e.x - ax) * segDx + (e.y - ay) * segDy) / segL2));
        if (Math.hypot(e.x - (ax + segDx * t), e.y - (ay + segDy * t)) <= e.radius + 15) {
          cw.hitSet.add(e);
          this._hitEnemy(e, cw.damage, cw.color);
          e.burnTimer = Math.max(e.burnTimer, cw.burnDuration);
          e.burnDps = Math.max(e.burnDps, cw.burnDps);
          e.burnTickTimer = Math.min(e.burnTickTimer || 0.25, 0.25);
          e.kbX += Math.cos(cw.angle) * 65;
          e.kbY += Math.sin(cw.angle) * 65;
        }
      }
    }

    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.elapsed += dt;
      const t = Math.min(1, g.elapsed / g.duration);
      g.x = g.startX + (g.targetX - g.startX) * t;
      g.y = g.startY + (g.targetY - g.startY) * t;
      if (g.elapsed > g.duration * 1.45) {
        this._explodeGrenade(g);
        this.grenades.splice(i, 1);
      }
    }

    for (let i = this.suspendedShards.length - 1; i >= 0; i--) {
      const sh = this.suspendedShards[i];
      sh.life -= dt;
      sh.r += (sh.targetR - sh.r) * Math.min(1, dt * 14);
      sh.ang += dt * 1.4;
      sh.spin += dt * 12;
      sh.x = Math.cos(sh.ang) * sh.r;
      sh.y = Math.sin(sh.ang) * sh.r;
      if (sh.life <= 0) this.suspendedShards.splice(i, 1);
    }

    for (let i = this.clampJaws.length - 1; i >= 0; i--) {
      const cj = this.clampJaws[i];
      cj.life -= dt;
      const t = Math.max(0, cj.life / cj.maxLife);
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
      const p = this.projectiles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.maxRange !== undefined && Math.hypot(p.x, p.y) >= p.maxRange) {
        this.projectiles.splice(i, 1);
        continue;
      }
      if (p.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }

      const isTom = p.kind === 'hitom' || p.kind === 'midtom' || p.kind === 'lotom_bounce';
      let consumed = false;
      for (const e of this.enemies) {
        if (isTom && p.lastHit === e) continue;
        if (!isTom && p.hitSet.has(e)) continue;

        if (Math.hypot(e.x - p.x, e.y - p.y) <= e.radius + p.radius) {
          this._hitEnemy(e, p.damage, p.color);

          if (isTom && p.knockback) {
            const spd = Math.hypot(p.vx, p.vy) || 1;
            e.kbX += (p.vx / spd) * p.knockback;
            e.kbY += (p.vy / spd) * p.knockback;
          }

          if (p.kind === 'ride_frost' || p.kind === 'ride_bell') {
            e.chillTimer = 2.2;
            e.chillStacks = (e.chillStacks || 0) + 1;
            if (e.chillStacks >= 3) {
              e.freezeTimer = 1.4;
              e.chillStacks = 0;
              this.floatingTexts.push({
                x: e.x,
                y: e.y - e.radius - 20,
                text: 'FROZEN!',
                color: '#ccf8ff',
                life: 0.7,
                maxLife: 0.7
              });
            }
          }

          if (isTom && (p.bouncesLeft ?? 0) > 0) {
            p.bouncesLeft = (p.bouncesLeft ?? 1) - 1;
            p.lastHit = e;

            if (p.kind === 'lotom_bounce') {
              this.shockwaves.push({
                x: e.x,
                y: e.y,
                radius: 8,
                maxRadius: 82,
                color: '#ff9640',
                alpha: 0.9,
                thick: false
              });
              for (const o of this.enemies) {
                if (o === e) continue;
                const qdx = o.x - e.x;
                const qdy = o.y - e.y;
                const qd = Math.hypot(qdx, qdy);
                if (qd <= 82 + o.radius) {
                  this._hitEnemy(o, 26, '#ff9640');
                  o.kbX += (qdx / (qd || 1)) * 185;
                  o.kbY += (qdy / (qd || 1)) * 185;
                }
              }
            }

            const scored = this.enemies
              .filter((o) => o !== e)
              .map((o) => ({ o, d2: (o.x - e.x) ** 2 + (o.y - e.y) ** 2 }))
              .filter((s) => s.d2 < 360 * 360)
              .sort((a, b) => a.d2 - b.d2);

            const spd = Math.hypot(p.vx, p.vy);
            if (p.kind === 'midtom' && p.canSplit) {
              p.canSplit = false;
              const t1 = scored[0]?.o;
              const t2 = scored[1]?.o ?? t1;
              if (t1) {
                const a1 = Math.atan2(t1.y - p.y, t1.x - p.x);
                p.vx = Math.cos(a1) * spd;
                p.vy = Math.sin(a1) * spd;
                p.radius = 7.5;
                p.life = Math.max(p.life, 1.0);
                this.ricochetBeams.push({
                  x1: e.x,
                  y1: e.y,
                  x2: t1.x,
                  y2: t1.y,
                  color: p.color,
                  life: 0.28,
                  maxLife: 0.28
                });
              } else {
                consumed = true;
              }
              if (t2) {
                const a2 = Math.atan2(t2.y - p.y, t2.x - p.x) + (t2 === t1 ? 0.45 : 0);
                this.projectiles.push({
                  kind: 'midtom',
                  x: e.x,
                  y: e.y,
                  vx: Math.cos(a2) * spd,
                  vy: Math.sin(a2) * spd,
                  radius: 7.5,
                  damage: p.damage * 0.85,
                  bouncesLeft: p.bouncesLeft,
                  canSplit: false,
                  lastHit: e,
                  hitSet: new Set([e]),
                  color: '#ff96ff',
                  life: 1.0
                });
                if (scored[1]) {
                  this.ricochetBeams.push({
                    x1: e.x,
                    y1: e.y,
                    x2: t2.x,
                    y2: t2.y,
                    color: '#ff96ff',
                    life: 0.28,
                    maxLife: 0.28
                  });
                }
              }
            } else {
              const next = scored[0]?.o;
              if (next) {
                const ang = Math.atan2(next.y - p.y, next.x - p.x);
                p.vx = Math.cos(ang) * spd;
                p.vy = Math.sin(ang) * spd;
                p.life = Math.max(p.life, 1.0);
                this.ricochetBeams.push({
                  x1: e.x,
                  y1: e.y,
                  x2: next.x,
                  y2: next.y,
                  color: p.color,
                  life: 0.26,
                  maxLife: 0.26
                });
              } else {
                consumed = true;
              }
            }
          } else if ((p.pierce ?? 0) > 0) {
            p.hitSet.add(e);
            if (p.pierce !== Infinity) {
              p.pierce = (p.pierce ?? 1) - 1;
            }
          } else {
            consumed = true;
          }
          if (consumed || isTom) break;
        }
      }
      if (consumed) this.projectiles.splice(i, 1);
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.radius += (sw.maxRadius - sw.radius) * Math.min(1, dt * 10) + dt * 110;
      sw.alpha = Math.max(0, 1 - sw.radius / sw.maxRadius);
      if (sw.radius >= sw.maxRadius) this.shockwaves.splice(i, 1);
    }
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].life -= dt;
      if (this.slashes[i].life <= 0) this.slashes.splice(i, 1);
    }
    for (let i = this.ricochetBeams.length - 1; i >= 0; i--) {
      this.ricochetBeams[i].life -= dt;
      if (this.ricochetBeams[i].life <= 0) this.ricochetBeams.splice(i, 1);
    }
    for (let i = this.chokeTrails.length - 1; i >= 0; i--) {
      this.chokeTrails[i].life -= dt;
      if (this.chokeTrails[i].life <= 0) this.chokeTrails.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y -= 30 * dt;
      ft.life -= dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  private _render(): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#090b12';
    ctx.fillRect(0, 0, w, h);

    const sx = (Math.random() - 0.5) * this.screenShake * 1.8;
    const sy = (Math.random() - 0.5) * this.screenShake * 1.8;

    ctx.save();
    ctx.translate(w / 2 + sx, h / 2 + sy);

    ctx.strokeStyle = 'rgba(110, 145, 255, 0.08)';
    ctx.lineWidth = 1;
    for (const r of [80, 160, 240, 320]) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 1. Rear-Facing Tiered Kick Thruster Waves & Blasts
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
        grad.addColorStop(0.75, midTint);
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
        ctx.globalAlpha = sw.alpha * 0.85;
        ctx.lineWidth = 3.5;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Crash Melee Arcs
    for (const sl of this.slashes) {
      const t = sl.life / sl.maxLife;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, sl.range, sl.angle - sl.arc / 2, sl.angle + sl.arc / 2);
      ctx.closePath();
      const grad = ctx.createRadialGradient(0, 0, 14, 0, 0, sl.range);
      grad.addColorStop(0, 'rgba(255, 209, 59, 0.05)');
      grad.addColorStop(0.75, `rgba(255, 209, 59, ${0.35 * t})`);
      grad.addColorStop(1, `rgba(255, 248, 190, ${0.92 * t})`);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();
    }

    // 3. China Cymbal Depth-Peaking Traveling FLAME Arcs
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

    // 4. Splash Grenades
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

    // 5. Concentric Hi-Hat Rings (d & 2d): Guide Rings · Open Shimmer · Contraction Shards · Ring at d
    const isHiHatSelected =
      this.mode === 'phrase' ||
      this.selectedWeapon === 'hihat' ||
      this.selectedWeapon === 'hihat_open' ||
      this.selectedWeapon === 'hihat_pedal' ||
      this.selectedWeapon === 'hihat_closed';
    if (isHiHatSelected) {
      ctx.save();
      ctx.setLineDash([4, 8]);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(126, 252, 224, 0.34)';
      ctx.beginPath();
      ctx.arc(0, 0, 78, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(126, 252, 224, 0.22)';
      ctx.beginPath();
      ctx.arc(0, 0, 156, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = '800 10px "Inter", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(126, 252, 224, 0.65)';
      ctx.fillText('d', 0, -83);
      ctx.fillStyle = 'rgba(126, 252, 224, 0.48)';
      ctx.fillText('2d', 0, -161);
      ctx.restore();
    }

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

    for (const cs of this.clampShards) {
      const t = Math.max(0, cs.life / cs.maxLife);
      const sx = Math.cos(cs.ang) * cs.r;
      const sy = Math.sin(cs.ang) * cs.r;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(cs.ang + Math.PI);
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

    for (const cj of this.clampJaws) {
      const t = Math.max(0, cj.life / cj.maxLife);
      ctx.save();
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

    for (const bm of this.ricochetBeams) {
      const t = bm.life / bm.maxLife;
      ctx.save();
      ctx.globalAlpha = t;
      ctx.strokeStyle = bm.color ?? '#c06cff';
      ctx.shadowColor = bm.color ?? '#c06cff';
      ctx.shadowBlur = 14;
      ctx.lineWidth = 3.5 * t + 1;
      ctx.beginPath();
      ctx.moveTo(bm.x1, bm.y1);
      ctx.lineTo(bm.x2, bm.y2);
      ctx.stroke();
      ctx.restore();
    }

    // 7. Targets
    for (const e of this.enemies) {
      ctx.save();
      ctx.translate(e.x, e.y);
      const isFrozen = e.freezeTimer > 0;
      const isChilled = e.chillTimer > 0;
      const isRooted = e.rootTimer > 0;
      const isBurning = e.burnTimer > 0;

      if (isBurning) {
        const fr = e.radius + 5 + Math.random() * 4;
        const fgrad = ctx.createRadialGradient(0, 0, e.radius * 0.4, 0, 0, fr + 6);
        fgrad.addColorStop(0, 'rgba(255, 180, 40, 0.35)');
        fgrad.addColorStop(0.65, 'rgba(255, 82, 20, 0.45)');
        fgrad.addColorStop(1, 'rgba(255, 50, 0, 0)');
        ctx.beginPath();
        ctx.arc(0, 0, fr + 6, 0, Math.PI * 2);
        ctx.fillStyle = fgrad;
        ctx.fill();
      }

      ctx.fillStyle = e.hitFlash > 0.2 ? '#ffffff' : isFrozen ? '#d4fbff' : isChilled ? '#5ce1ff' : e.color;
      ctx.shadowColor = isFrozen || isChilled ? '#5ce1ff' : e.color;
      ctx.shadowBlur = isFrozen ? 18 : 9;

      ctx.beginPath();
      ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
      ctx.fill();

      if (isFrozen) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(0, -e.radius - 6);
        ctx.lineTo(e.radius + 6, 0);
        ctx.lineTo(0, e.radius + 6);
        ctx.lineTo(-e.radius - 6, 0);
        ctx.closePath();
        ctx.stroke();
      }

      if (isRooted) {
        ctx.strokeStyle = '#d6fff8';
        ctx.shadowColor = '#7efce0';
        ctx.shadowBlur = 10;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, e.radius + 5, -0.85, 0.85);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, e.radius + 5, Math.PI - 0.85, Math.PI + 0.85);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 8. Projectiles
    for (const p of this.projectiles) {
      ctx.save();
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 12;
      if (p.kind === 'snare_ghost') {
        ctx.translate(p.x, p.y);
        ctx.shadowColor = '#00e5ff';
        ctx.shadowBlur = 14;
        const grad = ctx.createRadialGradient(0, 0, p.radius * 0.15, 0, 0, p.radius);
        grad.addColorStop(0, 'rgba(180, 250, 255, 0.34)');
        grad.addColorStop(0.68, 'rgba(0, 229, 255, 0.18)');
        grad.addColorStop(1, 'rgba(0, 229, 255, 0.62)');
        ctx.beginPath();
        ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.strokeStyle = 'rgba(175, 250, 255, 0.78)';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (p.kind === 'snare_rim_shard') {
        const ang = Math.atan2(p.vy, p.vx);
        ctx.translate(p.x, p.y);
        ctx.rotate(ang);
        ctx.shadowColor = '#7be8ff';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.moveTo(9.5, 0);
        ctx.lineTo(-4.5, -2.8);
        ctx.lineTo(-7.5, 0);
        ctx.lineTo(-4.5, 2.8);
        ctx.closePath();
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } else if (p.kind === 'ride_frost') {
        const ang = Math.atan2(p.vy, p.vx);
        ctx.translate(p.x, p.y);
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(0, -5);
        ctx.lineTo(-8, 0);
        ctx.lineTo(0, 5);
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === 'ride_bell') {
        const ang = Math.atan2(p.vy, p.vx);
        ctx.translate(p.x, p.y);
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
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 9. Hero & Clean Directional Aim Sightline (no persistent hover depth reticle — tap on cymbal beat!)
    const sightLen = 96;
    ctx.save();
    ctx.rotate(this.aimAngle);
    ctx.beginPath();
    ctx.setLineDash([5, 6]);
    ctx.moveTo(22, 0);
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

    ctx.save();
    const sc = 1 + this.kickFlash * 0.16;
    ctx.scale(sc, sc);
    ctx.fillStyle = '#f4f8ff';
    ctx.shadowColor = '#00e5ff';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    for (const pt of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.font = '800 13px "Inter", system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const ft of this.floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    ctx.restore();
  }
}

declare global {
  interface Window {
    __demoLab?: WeaponDemoLab;
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__demoLab = new WeaponDemoLab();
});
