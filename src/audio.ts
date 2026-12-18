// Sample-accurate 4/4 Meter (1 & 2 & 3 & 4 &) Web Audio Engine
// Supports 4-bar phrasing, real Swing timing, Doublets, Triplets, Flams, and Ghost 16th notes

import type {
  AudioStepEvent,
  DrumVariant,
  FeelId,
  FeelPreset,
  InstrumentAudioType,
  LegacyScheduleResult,
  ScheduledHit
} from './types';

export const STEPS_PER_BAR = 8; // 1, &, 2, &, 3, &, 4, &
export const BARS_PER_PHRASE = 4; // Bar 1, Bar 2, Bar 3, Bar 4 (Fill/Turnaround)
export const STEP_LABELS = ['1', '&', '2', '&', '3', '&', '4', '&'] as const;

export const FEEL_PRESETS: Record<FeelId, FeelPreset> = {
  rock: {
    id: 'rock',
    name: 'Straight Rock',
    shortName: 'ROCK',
    swing: 0.0,
    desc: 'Tight, driving straight 8ths (1 & 2 & 3 & 4 &) with punchy main beats.'
  },
  funk: {
    id: 'funk',
    name: 'Funk Pocket',
    shortName: 'FUNK',
    swing: 0.28,
    desc: 'Subtle bouncy pocket with crisp 16th-note ghost snares.'
  },
  swing: {
    id: 'swing',
    name: 'Swing Shuffle',
    shortName: 'SWING',
    swing: 0.62,
    desc: 'Classic triplet swing — delayed "&" offbeats with jazzy bounce.'
  }
};

interface ActiveOpenHat {
  gain: GainNode;
  stopTime: number;
}

type ScheduleStepCallback = (
  step: number,
  bar: number,
  time: number,
  stepDur: number
) => ScheduledHit[] | LegacyScheduleResult | null;

export class BeatAudioEngine {
  ctx: AudioContext | null = null;
  masterGain: GainNode | null = null;
  compressor: DynamicsCompressorNode | null = null;
  noiseBuffer: AudioBuffer | null = null;
  activeOpenHat: ActiveOpenHat | null = null;

  bpm = 112;
  swing = 0.0;
  isRunning = false;
  isPaused = false;
  muted = false;

  currentStep = 0;
  currentBar = 0;
  totalBars = 0;
  nextStepTime = 0;
  timerId: number | null = null;

  scheduleAheadTime = 0.11;
  lookaheadMs = 25;

  eventQueue: AudioStepEvent[] = [];
  onScheduleStep: ScheduleStepCallback | null = null;

  init(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AudioCtx();

    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.setValueAtTime(-12, this.ctx.currentTime);
    this.compressor.knee.setValueAtTime(16, this.ctx.currentTime);
    this.compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
    this.compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
    this.compressor.release.setValueAtTime(0.14, this.ctx.currentTime);

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(this.muted ? 0 : 0.88, this.ctx.currentTime);

    this.compressor.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    const bufferSize = Math.floor(this.ctx.sampleRate * 1.5);
    this.noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
  }

  getStepDuration(stepIndex: number): number {
    const beatDur = 60 / this.bpm;
    const isOnBeat = stepIndex % 2 === 0;
    const onBeatRatio = 0.5 + this.swing * 0.258;
    return isOnBeat ? beatDur * onBeatRatio : beatDur * (1 - onBeatRatio);
  }

  setBpm(newBpm: number): void {
    this.bpm = Math.max(68, Math.min(190, Math.round(newBpm)));
  }

  setSwing(amount: number): void {
    this.swing = Math.max(0, Math.min(0.66, amount));
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.88, this.ctx.currentTime, 0.02);
    }
  }

  start(): void {
    this.init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.isRunning = true;
    this.isPaused = false;
    this.currentStep = 0;
    this.currentBar = 0;
    this.totalBars = 0;
    this.eventQueue = [];
    this.nextStepTime = this.ctx.currentTime + 0.06;

    if (this.timerId !== null) window.clearInterval(this.timerId);
    this.timerId = window.setInterval(() => this._scheduler(), this.lookaheadMs);
  }

  pause(): void {
    this.isPaused = true;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    this.eventQueue = [];
  }

  resume(): void {
    if (!this.isRunning || !this.ctx) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.isPaused = false;
    this.eventQueue = [];
    this.nextStepTime = this.ctx.currentTime + 0.06;
    if (this.timerId !== null) window.clearInterval(this.timerId);
    this.timerId = window.setInterval(() => this._scheduler(), this.lookaheadMs);
  }

  stop(): void {
    this.isRunning = false;
    this.isPaused = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    this.eventQueue = [];
  }

  private _scheduler(): void {
    if (!this.isRunning || this.isPaused || !this.ctx) return;

    while (this.nextStepTime < this.ctx.currentTime + this.scheduleAheadTime) {
      const step = this.currentStep;
      const bar = this.currentBar;
      const time = this.nextStepTime;
      const stepDur = this.getStepDuration(step);

      let scheduledHits: ScheduledHit[] = [];

      if (this.onScheduleStep) {
        const res = this.onScheduleStep(step, bar, time, stepDur);
        if (Array.isArray(res)) {
          scheduledHits = res;
        } else if (res) {
          for (const trig of res.main ?? []) {
            scheduledHits.push({ ...trig, offsetSec: 0, isSubBeat: false });
          }
          for (const trig of res.sub ?? []) {
            scheduledHits.push({ ...trig, offsetSec: stepDur * 0.5, isSubBeat: true });
          }
        }
      }

      const mainTickHits: ScheduledHit[] = [];
      const subEvents: AudioStepEvent[] = [];

      for (const hit of scheduledHits) {
        const offset = Math.max(0, hit.offsetSec ?? 0);
        const hitTime = time + offset;
        if (!hit.silent) {
          this.playInstrument(hit.type, hitTime, hit.vel ?? 1.0, hit.level ?? 1, hit.variant ?? null);
        }
        if (offset < 0.002 && !hit.isSubBeat) {
          mainTickHits.push(hit);
        } else {
          subEvents.push({
            step,
            bar,
            time: hitTime,
            stepDur,
            triggers: [hit],
            isSubBeat: true,
            subIndex: hit.subIndex ?? 1,
            subCount: hit.subCount ?? 2
          });
        }
      }

      this.eventQueue.push({
        step,
        bar,
        time,
        stepDur,
        triggers: mainTickHits,
        isSubBeat: false,
        subIndex: 0,
        subCount: 1
      });

      subEvents.sort((a, b) => a.time - b.time);
      for (const se of subEvents) {
        this.eventQueue.push(se);
      }
      this.eventQueue.sort((a, b) => a.time - b.time);

      this.nextStepTime += stepDur;
      this.currentStep = (this.currentStep + 1) % STEPS_PER_BAR;
      if (this.currentStep === 0) {
        this.currentBar = (this.currentBar + 1) % BARS_PER_PHRASE;
        this.totalBars++;
      }
    }
  }

  consumeDueEvents(): AudioStepEvent[] {
    if (!this.ctx || !this.isRunning || this.isPaused) return [];
    const now = this.ctx.currentTime;
    const due: AudioStepEvent[] = [];
    while (this.eventQueue.length > 0 && this.eventQueue[0].time <= now + 0.012) {
      const next = this.eventQueue.shift();
      if (next) due.push(next);
    }
    return due;
  }

  getExactStepPosition(activeStep: number, activeStepTime: number, activeStepDur: number): number {
    if (!this.ctx || !this.isRunning) return 0;
    if (this.isPaused) return activeStep;
    const dur = activeStepDur || this.getStepDuration(activeStep);
    const elapsed = Math.max(0, this.ctx.currentTime - activeStepTime);
    const frac = Math.min(0.999, elapsed / dur);
    return (activeStep + frac) % STEPS_PER_BAR;
  }

  previewHit(type: InstrumentAudioType, vel = 0.95, variant: DrumVariant = null): void {
    this.init();
    if (!this.ctx) return;
    this.playInstrument(type, this.ctx.currentTime + 0.005, vel, 1, variant);
  }

  playInstrument(
    type: InstrumentAudioType,
    time: number,
    vel = 1.0,
    level = 1,
    variant: DrumVariant = null
  ): void {
    if (!this.ctx || !this.compressor || !this.noiseBuffer) return;
    const dynVel = vel * (0.96 + Math.random() * 0.08);
    const jitter = 0.99 + Math.random() * 0.02;

    switch (type) {
      case 'kick':
        this._playKick(time, dynVel, level, jitter);
        break;
      case 'snare':
        if (variant === 'rim') {
          this._playRimshot(time, dynVel, level, jitter);
        } else {
          this._playSnare(time, dynVel, level, jitter);
        }
        break;
      case 'hihat':
        if (variant === 'open') {
          this._playHiHatOpen(time, dynVel, level, jitter);
        } else if (variant === 'pedal') {
          this._playHiHatPedal(time, dynVel, level, jitter);
        } else {
          this._playHiHatClosed(time, dynVel, level, jitter, variant === 'choke');
        }
        break;
      case 'rim':
        this._playRimshot(time, dynVel, level, jitter);
        break;
      case 'ride':
        if (variant === 'bell') {
          this._playRideBell(time, dynVel, level, jitter);
        } else {
          this._playRide(time, dynVel, level, jitter);
        }
        break;
      case 'crash':
        this._playCrash(time, dynVel, level);
        break;
      case 'china':
        this._playChina(time, dynVel, level);
        break;
      case 'splash':
        this._playSplash(time, dynVel, level);
        break;
      case 'hitom':
        this._playTom(time, dynVel, level, jitter, 195, 0.3);
        break;
      case 'midtom':
        this._playTom(time, dynVel, level, jitter, 142, 0.38);
        break;
      case 'lotom':
        this._playTom(time, dynVel, level, jitter, 94, 0.5);
        break;
      case 'splash_lob':
        break;
    }
  }

  private _playKick(time: number, vel: number, level: number, jitter: number): void {
    const ctx = this.ctx!;
    const comp = this.compressor!;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();

    const startFreq = (152 + Math.min(level, 5) * 6) * jitter;
    const endFreq = 42 * jitter;
    const decay = 0.24 + Math.min(level, 5) * 0.02;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, time);
    osc.frequency.exponentialRampToValueAtTime(endFreq, time + 0.082);
    osc.frequency.exponentialRampToValueAtTime(30, time + decay);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.95 * vel, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, time + decay);

    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(1350, time);
    clickOsc.frequency.exponentialRampToValueAtTime(190, time + 0.018);
    clickGain.gain.setValueAtTime(0.32 * vel, time);
    clickGain.gain.exponentialRampToValueAtTime(0.001, time + 0.02);

    osc.connect(gain);
    gain.connect(comp);
    clickOsc.connect(clickGain);
    clickGain.connect(comp);

    osc.start(time);
    osc.stop(time + decay + 0.02);
    clickOsc.start(time);
    clickOsc.stop(time + 0.03);
  }

  private _playSnare(time: number, vel: number, level: number, jitter: number): void {
    const ctx = this.ctx!;
    const comp = this.compressor!;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2050 * jitter, time);
    filter.Q.setValueAtTime(0.7, time);

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(780, time);

    const noiseGain = ctx.createGain();
    const snapDecay = (vel < 0.6 ? 0.09 : 0.165) + Math.min(level, 5) * 0.012;
    noiseGain.gain.setValueAtTime(0.62 * vel, time);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, time + snapDecay);

    noise.connect(filter);
    filter.connect(hp);
    hp.connect(noiseGain);
    noiseGain.connect(comp);

    noise.start(time);
    noise.stop(time + snapDecay + 0.02);

    const body = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(215 * jitter, time);
    body.frequency.exponentialRampToValueAtTime(122 * jitter, time + 0.07);

    bodyGain.gain.setValueAtTime(0.45 * vel, time);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, time + 0.095);

    body.connect(bodyGain);
    bodyGain.connect(comp);

    body.start(time);
    body.stop(time + 0.105);
  }

  private _chokeOpenHat(time: number): boolean {
    if (!this.activeOpenHat) return false;
    const { gain, stopTime } = this.activeOpenHat;
    const wasRinging = time < stopTime - 0.015;
    if (wasRinging) {
      try {
        gain.gain.cancelScheduledValues(time);
        gain.gain.setValueAtTime(Math.max(0.001, gain.gain.value || 0.2), time);
        gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.016);
      } catch {
        // Ignore if already ended
      }
    }
    this.activeOpenHat = null;
    return wasRinging;
  }

  private _playHiHatClosed(
    time: number,
    vel: number,
    _level: number,
    jitter: number,
    forceChokeSnap = false
  ): void {
    const ctx = this.ctx!;
    const comp = this.compressor!;
    const didChoke = this._chokeOpenHat(time) || forceChokeSnap;
    const decay = didChoke ? 0.068 : 0.046;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(7600 * jitter, time);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(10200, time);
    bp.Q.setValueAtTime(0.85, time);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, time);
    nGain.gain.linearRampToValueAtTime((didChoke ? 0.44 : 0.34) * vel, time + 0.002);
    nGain.gain.exponentialRampToValueAtTime(0.0008, time + decay);

    noise.connect(hp);
    hp.connect(bp);
    bp.connect(nGain);
    nGain.connect(comp);
    noise.start(time);
    noise.stop(time + decay + 0.015);

    const metalRatios = [205.3, 304.4, 369.6, 522.7, 540.0, 800.0];
    const metalFilter = ctx.createBiquadFilter();
    metalFilter.type = 'highpass';
    metalFilter.frequency.setValueAtTime(7200, time);

    const metalGain = ctx.createGain();
    metalGain.gain.setValueAtTime(0.095 * vel, time);
    metalGain.gain.exponentialRampToValueAtTime(0.0008, time + decay);

    metalFilter.connect(metalGain);
    metalGain.connect(comp);

    for (const freq of metalRatios) {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq * 1.65 * jitter, time);
      osc.connect(metalFilter);
      osc.start(time);
      osc.stop(time + decay + 0.012);
    }

    if (didChoke) {
      const chick = ctx.createBufferSource();
      chick.buffer = this.noiseBuffer;

      const chickBp = ctx.createBiquadFilter();
      chickBp.type = 'bandpass';
      chickBp.frequency.setValueAtTime(3400, time);
      chickBp.Q.setValueAtTime(2.2, time);

      const chickGain = ctx.createGain();
      chickGain.gain.setValueAtTime(0.38 * vel, time);
      chickGain.gain.exponentialRampToValueAtTime(0.001, time + 0.032);

      chick.connect(chickBp);
      chickBp.connect(chickGain);
      chickGain.connect(comp);
      chick.start(time);
      chick.stop(time + 0.038);
    }
  }

  private _playHiHatOpen(time: number, vel: number, level: number, jitter: number): void {
    const ctx = this.ctx!;
    const comp = this.compressor!;
    this._chokeOpenHat(time);

    const decay = 0.56 + Math.min(level, 4) * 0.05;
    const chokeBus = ctx.createGain();
    chokeBus.gain.setValueAtTime(1.0, time);
    chokeBus.connect(comp);

    this.activeOpenHat = { gain: chokeBus, stopTime: time + decay };

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(6400 * jitter, time);

    const peak = ctx.createBiquadFilter();
    peak.type = 'peaking';
    peak.frequency.setValueAtTime(9800, time);
    peak.gain.setValueAtTime(4.5, time);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, time);
    nGain.gain.linearRampToValueAtTime(0.36 * vel, time + 0.005);
    nGain.gain.exponentialRampToValueAtTime(0.001, time + decay);

    noise.connect(hp);
    hp.connect(peak);
    peak.connect(nGain);
    nGain.connect(chokeBus);
    noise.start(time);
    noise.stop(time + decay + 0.02);

    const metalRatios = [205.3, 304.4, 369.6, 522.7, 540.0, 800.0];
    const metalFilter = ctx.createBiquadFilter();
    metalFilter.type = 'highpass';
    metalFilter.frequency.setValueAtTime(6200, time);

    const metalGain = ctx.createGain();
    metalGain.gain.setValueAtTime(0.11 * vel, time);
    metalGain.gain.exponentialRampToValueAtTime(0.001, time + decay * 0.92);

    metalFilter.connect(metalGain);
    metalGain.connect(chokeBus);

    for (const freq of metalRatios) {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq * 1.65 * jitter, time);
      osc.connect(metalFilter);
      osc.start(time);
      osc.stop(time + decay + 0.02);
    }
  }

  private _playHiHatPedal(time: number, vel: number, _level: number, jitter: number): void {
    const ctx = this.ctx!;
    const comp = this.compressor!;
    this._chokeOpenHat(time);

    // Authentic foot-closed hi-hat "CHICK!": two bronze cymbals slapping shut
    // 1. Crisp air-chuff + high cymbal sizzle snapping shut quickly
    const decay = 0.072;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(5800 * jitter, time);

    const peak = ctx.createBiquadFilter();
    peak.type = 'peaking';
    peak.frequency.setValueAtTime(9400, time);
    peak.Q.setValueAtTime(1.1, time);
    peak.gain.setValueAtTime(5.5, time);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, time);
    // Slight 7ms "ch-K!" swell as the two cymbal rims meet, then tight choked cutoff
    nGain.gain.linearRampToValueAtTime(0.18 * vel, time + 0.004);
    nGain.gain.linearRampToValueAtTime(0.48 * vel, time + 0.011);
    nGain.gain.exponentialRampToValueAtTime(0.0008, time + decay);

    noise.connect(hp);
    hp.connect(peak);
    peak.connect(nGain);
    nGain.connect(comp);
    noise.start(time);
    noise.stop(time + decay + 0.015);

    // 2. Same 6-oscillator bronze metallic hi-hat shimmer as Open/Closed, tightly choked
    const metalRatios = [205.3, 304.4, 369.6, 522.7, 540.0, 800.0];
    const metalFilter = ctx.createBiquadFilter();
    metalFilter.type = 'highpass';
    metalFilter.frequency.setValueAtTime(6600, time);

    const metalGain = ctx.createGain();
    metalGain.gain.setValueAtTime(0.001, time);
    metalGain.gain.linearRampToValueAtTime(0.14 * vel, time + 0.009);
    metalGain.gain.exponentialRampToValueAtTime(0.0008, time + decay * 0.9);

    metalFilter.connect(metalGain);
    metalGain.connect(comp);

    for (const freq of metalRatios) {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq * 1.65 * jitter, time);
      osc.connect(metalFilter);
      osc.start(time);
      osc.stop(time + decay + 0.012);
    }

    // 3. Brief upper-mid cymbal-edge slap (4.8 kHz noise tick — zero pitch-dropping synth tones)
    const slap = ctx.createBufferSource();
    slap.buffer = this.noiseBuffer;
    const slapBp = ctx.createBiquadFilter();
    slapBp.type = 'bandpass';
    slapBp.frequency.setValueAtTime(4800 * jitter, time);
    slapBp.Q.setValueAtTime(1.8, time);
    const slapGain = ctx.createGain();
    slapGain.gain.setValueAtTime(0.001, time);
    slapGain.gain.linearRampToValueAtTime(0.32 * vel, time + 0.009);
    slapGain.gain.exponentialRampToValueAtTime(0.001, time + 0.032);

    slap.connect(slapBp);
    slapBp.connect(slapGain);
    slapGain.connect(comp);
    slap.start(time);
    slap.stop(time + 0.04);
  }

  private _playChina(time: number, vel: number, level: number): void {
    const ctx = this.ctx!;
    const comp = this.compressor!;
    const decay = 0.44 + Math.min(level, 4) * 0.045;

    // 1. Main warm, explosive cymbal wash (darker & punchier than Crash, smooth & musical)
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(2400, time);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(9200, time);

    const bodyPeak = ctx.createBiquadFilter();
    bodyPeak.type = 'peaking';
    bodyPeak.frequency.setValueAtTime(3400, time);
    bodyPeak.Q.setValueAtTime(0.9, time);
    bodyPeak.gain.setValueAtTime(4.5, time);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, time);
    nGain.gain.linearRampToValueAtTime(0.42 * vel, time + 0.004);
    nGain.gain.exponentialRampToValueAtTime(0.001, time + decay);

    noise.connect(hp);
    hp.connect(lp);
    lp.connect(bodyPeak);
    bodyPeak.connect(nGain);
    nGain.connect(comp);
    noise.start(time);
    noise.stop(time + decay + 0.03);

    // 2. Short inverted-edge bark transient ("ch-KSH!") for distinct China character without tonal clash
    const barkNoise = ctx.createBufferSource();
    barkNoise.buffer = this.noiseBuffer;
    const barkBp = ctx.createBiquadFilter();
    barkBp.type = 'bandpass';
    barkBp.frequency.setValueAtTime(2150, time);
    barkBp.Q.setValueAtTime(1.6, time);
    const barkGain = ctx.createGain();
    barkGain.gain.setValueAtTime(0.001, time);
    barkGain.gain.linearRampToValueAtTime(0.32 * vel, time + 0.003);
    barkGain.gain.exponentialRampToValueAtTime(0.001, time + 0.055);
    barkNoise.connect(barkBp);
    barkBp.connect(barkGain);
    barkGain.connect(comp);
    barkNoise.start(time);
    barkNoise.stop(time + 0.065);

    // 3. Subtle high-passed bronze shimmer (brief & high-frequency so it blends cleanly, never buzzy/dissonant)
    const ratios = [318, 472, 604, 788, 992, 1310];
    const metalFilter = ctx.createBiquadFilter();
    metalFilter.type = 'highpass';
    metalFilter.frequency.setValueAtTime(4400, time);

    const metalGain = ctx.createGain();
    metalGain.gain.setValueAtTime(0.06 * vel, time);
    metalGain.gain.exponentialRampToValueAtTime(0.001, time + decay * 0.38);

    metalFilter.connect(metalGain);
    metalGain.connect(comp);

    for (const freq of ratios) {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq * 2.25, time);
      osc.connect(metalFilter);
      osc.start(time);
      osc.stop(time + decay * 0.42);
    }
  }

  private _playRimshot(time: number, vel: number, level: number, jitter: number): void {
    const ctx = this.ctx!;
    const comp = this.compressor!;
    const snapDecay = 0.175 + Math.min(level, 5) * 0.012;

    // 1. Loud, cutting Snare wire rattle (brighter & harder than a regular snare!)
    const wires = ctx.createBufferSource();
    wires.buffer = this.noiseBuffer;

    const wireHp = ctx.createBiquadFilter();
    wireHp.type = 'highpass';
    wireHp.frequency.setValueAtTime(1050, time);

    const wirePeak = ctx.createBiquadFilter();
    wirePeak.type = 'peaking';
    wirePeak.frequency.setValueAtTime(3400 * jitter, time);
    wirePeak.Q.setValueAtTime(1.1, time);
    wirePeak.gain.setValueAtTime(6.0, time);

    const wireGain = ctx.createGain();
    wireGain.gain.setValueAtTime(0.001, time);
    wireGain.gain.linearRampToValueAtTime(0.76 * vel, time + 0.002);
    wireGain.gain.exponentialRampToValueAtTime(0.001, time + snapDecay);

    wires.connect(wireHp);
    wireHp.connect(wirePeak);
    wirePeak.connect(wireGain);
    wireGain.connect(comp);
    wires.start(time);
    wires.stop(time + snapDecay + 0.02);

    // 2. Full Snare drumhead body punch (slightly tighter/higher tension than normal snare)
    const body = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(252 * jitter, time);
    body.frequency.exponentialRampToValueAtTime(142 * jitter, time + 0.055);
    bodyGain.gain.setValueAtTime(0.58 * vel, time);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, time + 0.095);

    body.connect(bodyGain);
    bodyGain.connect(comp);
    body.start(time);
    body.stop(time + 0.11);

    // 3. Signature steel-hoop rim CRACK / overtone ring (the unmistakable snare rimshot bite!)
    const hoopPartials: ReadonlyArray<{ freq: number; endFreq: number; gain: number; dur: number }> = [
      { freq: 920 * jitter, endFreq: 740 * jitter, gain: 0.28 * vel, dur: 0.055 },
      { freq: 1840 * jitter, endFreq: 1620 * jitter, gain: 0.22 * vel, dur: 0.068 },
      { freq: 3120 * jitter, endFreq: 2980 * jitter, gain: 0.12 * vel, dur: 0.045 }
    ];
    for (const p of hoopPartials) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(p.freq, time);
      osc.frequency.exponentialRampToValueAtTime(p.endFreq, time + p.dur);
      g.gain.setValueAtTime(0.001, time);
      g.gain.linearRampToValueAtTime(p.gain, time + 0.0015);
      g.gain.exponentialRampToValueAtTime(0.001, time + p.dur);
      osc.connect(g);
      g.connect(comp);
      osc.start(time);
      osc.stop(time + p.dur + 0.015);
    }
  }

  private _playRide(time: number, vel: number, level: number, jitter: number): void {
    const ctx = this.ctx!;
    const comp = this.compressor!;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(7000, time);

    const decay = (vel > 0.85 ? 0.11 : 0.055) + Math.min(level, 4) * 0.01;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.27 * vel, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + decay);

    noise.connect(hp);
    hp.connect(gain);
    gain.connect(comp);
    noise.start(time);
    noise.stop(time + decay + 0.02);

    const ping = ctx.createOscillator();
    const pingGain = ctx.createGain();
    ping.type = 'triangle';
    ping.frequency.setValueAtTime(2980 * jitter, time);
    pingGain.gain.setValueAtTime(0.075 * vel, time);
    pingGain.gain.exponentialRampToValueAtTime(0.001, time + decay * 1.1);

    ping.connect(pingGain);
    pingGain.connect(comp);
    ping.start(time);
    ping.stop(time + decay * 1.2 + 0.02);
  }

  private _playRideBell(time: number, vel: number, level: number, jitter: number): void {
    const ctx = this.ctx!;
    const comp = this.compressor!;
    const decay = 0.24 + Math.min(level, 4) * 0.02;

    // 1. Crisp stick-on-dome transient click
    const click = ctx.createBufferSource();
    click.buffer = this.noiseBuffer;
    const clickBp = ctx.createBiquadFilter();
    clickBp.type = 'bandpass';
    clickBp.frequency.setValueAtTime(5400 * jitter, time);
    clickBp.Q.setValueAtTime(1.8, time);
    const clickGain = ctx.createGain();
    clickGain.gain.setValueAtTime(0.001, time);
    clickGain.gain.linearRampToValueAtTime(0.28 * vel, time + 0.002);
    clickGain.gain.exponentialRampToValueAtTime(0.001, time + 0.024);
    click.connect(clickBp);
    clickBp.connect(clickGain);
    clickGain.connect(comp);
    click.start(time);
    click.stop(time + 0.032);

    // 2. Dry, tight high shimmer air (much less wash than the bow)
    const air = ctx.createBufferSource();
    air.buffer = this.noiseBuffer;
    const airHp = ctx.createBiquadFilter();
    airHp.type = 'highpass';
    airHp.frequency.setValueAtTime(8400, time);
    const airGain = ctx.createGain();
    airGain.gain.setValueAtTime(0.13 * vel, time);
    airGain.gain.exponentialRampToValueAtTime(0.001, time + 0.095);
    air.connect(airHp);
    airHp.connect(airGain);
    airGain.connect(comp);
    air.start(time);
    air.stop(time + 0.11);

    // 3. Focused cutting bronze bell partials (clear metallic PING!)
    const bellPartials: ReadonlyArray<{ type: OscillatorType; freq: number; gain: number; dur: number }> = [
      { type: 'triangle', freq: 2560 * jitter, gain: 0.155 * vel, dur: decay },
      { type: 'sine', freq: 3860 * jitter, gain: 0.095 * vel, dur: decay * 0.78 },
      { type: 'sine', freq: 5420 * jitter, gain: 0.048 * vel, dur: decay * 0.52 }
    ];
    for (const part of bellPartials) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = part.type;
      osc.frequency.setValueAtTime(part.freq, time);
      g.gain.setValueAtTime(0.001, time);
      g.gain.linearRampToValueAtTime(part.gain, time + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0008, time + part.dur);
      osc.connect(g);
      g.connect(comp);
      osc.start(time);
      osc.stop(time + part.dur + 0.02);
    }
  }

  private _playCrash(time: number, vel: number, level: number): void {
    const ctx = this.ctx!;
    const comp = this.compressor!;
    const decay = 0.85 + Math.min(level, 4) * 0.09;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(3900, time);

    const peak = ctx.createBiquadFilter();
    peak.type = 'peaking';
    peak.frequency.setValueAtTime(7600, time);
    peak.gain.setValueAtTime(5.5, time);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, time);
    noiseGain.gain.linearRampToValueAtTime(0.4 * vel, time + 0.006);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, time + decay);

    noise.connect(hp);
    hp.connect(peak);
    peak.connect(noiseGain);
    noiseGain.connect(comp);

    noise.start(time);
    noise.stop(time + decay + 0.03);

    const ratios = [312, 467, 589, 771, 953, 1280];
    const metalGain = ctx.createGain();
    const metalFilter = ctx.createBiquadFilter();
    metalFilter.type = 'highpass';
    metalFilter.frequency.setValueAtTime(5100, time);

    metalGain.gain.setValueAtTime(0.12 * vel, time);
    metalGain.gain.exponentialRampToValueAtTime(0.001, time + decay * 0.68);

    metalFilter.connect(metalGain);
    metalGain.connect(comp);

    for (const freq of ratios) {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq * 2.1, time);
      osc.connect(metalFilter);
      osc.start(time);
      osc.stop(time + decay * 0.7);
    }
  }

  private _playSplash(time: number, vel: number, level: number): void {
    const ctx = this.ctx!;
    const comp = this.compressor!;
    const decay = 0.25 + Math.min(level, 4) * 0.025;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(6400, time);
    bp.Q.setValueAtTime(0.95, time);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.44 * vel, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, time + decay);

    noise.connect(bp);
    bp.connect(gain);
    gain.connect(comp);

    noise.start(time);
    noise.stop(time + decay + 0.02);

    const ratios = [415, 623, 887, 1190];
    const metalGain = ctx.createGain();
    const metalFilter = ctx.createBiquadFilter();
    metalFilter.type = 'bandpass';
    metalFilter.frequency.setValueAtTime(4800, time);
    metalFilter.Q.setValueAtTime(1.4, time);

    metalGain.gain.setValueAtTime(0.14 * vel, time);
    metalGain.gain.exponentialRampToValueAtTime(0.001, time + decay * 0.8);

    metalFilter.connect(metalGain);
    metalGain.connect(comp);

    for (const freq of ratios) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq * 2.4, time);
      osc.connect(metalFilter);
      osc.start(time);
      osc.stop(time + decay * 0.85);
    }
  }

  private _playTom(
    time: number,
    vel: number,
    _level: number,
    jitter: number,
    baseFreq: number,
    decayTime: number
  ): void {
    const ctx = this.ctx!;
    const comp = this.compressor!;
    const base = baseFreq * jitter;

    // 1. Resonant drum shell fundamental — fast initial skin-stretch drop (~34ms), then warm steady ring!
    const body = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    body.type = 'sine';
    body.frequency.setValueAtTime(base * 1.42, time);
    body.frequency.exponentialRampToValueAtTime(base * 1.0, time + 0.034);
    body.frequency.exponentialRampToValueAtTime(base * 0.91, time + decayTime);

    bodyGain.gain.setValueAtTime(0.001, time);
    bodyGain.gain.linearRampToValueAtTime(0.74 * vel, time + 0.003);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, time + decayTime);

    body.connect(bodyGain);
    bodyGain.connect(comp);

    // 2. Acoustic circular drumhead overtone ((1,1) Bessel mode ≈ 1.58× fundamental) for real shell depth
    const overtone = ctx.createOscillator();
    const overtoneLp = ctx.createBiquadFilter();
    const overtoneGain = ctx.createGain();
    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(base * 2.15, time);
    overtone.frequency.exponentialRampToValueAtTime(base * 1.58, time + 0.03);
    overtone.frequency.exponentialRampToValueAtTime(base * 1.48, time + decayTime * 0.55);

    overtoneLp.type = 'lowpass';
    overtoneLp.frequency.setValueAtTime(base * 4.5, time);

    overtoneGain.gain.setValueAtTime(0.001, time);
    overtoneGain.gain.linearRampToValueAtTime(0.24 * vel, time + 0.003);
    overtoneGain.gain.exponentialRampToValueAtTime(0.001, time + decayTime * 0.52);

    overtone.connect(overtoneLp);
    overtoneLp.connect(overtoneGain);
    overtoneGain.connect(comp);

    // 3. Natural wooden stick-on-drumhead skin slap (filtered noise burst — no arcade laser chirp!)
    const slap = ctx.createBufferSource();
    slap.buffer = this.noiseBuffer;

    const slapBp = ctx.createBiquadFilter();
    slapBp.type = 'bandpass';
    slapBp.frequency.setValueAtTime(Math.min(2600, Math.max(900, base * 10.5)), time);
    slapBp.Q.setValueAtTime(1.1, time);

    const slapGain = ctx.createGain();
    slapGain.gain.setValueAtTime(0.001, time);
    slapGain.gain.linearRampToValueAtTime(0.38 * vel, time + 0.002);
    slapGain.gain.exponentialRampToValueAtTime(0.001, time + 0.026);

    slap.connect(slapBp);
    slapBp.connect(slapGain);
    slapGain.connect(comp);

    body.start(time);
    body.stop(time + decayTime + 0.02);
    overtone.start(time);
    overtone.stop(time + decayTime * 0.56 + 0.02);
    slap.start(time);
    slap.stop(time + 0.034);
  }

  playBonusWin(): void {
    if (!this.ctx || !this.compressor || this.muted) return;
    const now = this.ctx.currentTime;
    this._playTom(now, 0.55, 1, 1.0, 240, 0.11);
    this._playTom(now + 0.065, 0.65, 1, 1.0, 145, 0.14);
    this._playCrash(now + 0.135, 0.68, 1);
  }

  playPlayerHit(): void {
    if (!this.ctx || !this.compressor || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(130, now);
    osc.frequency.exponentialRampToValueAtTime(46, now + 0.15);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(gain);
    gain.connect(this.compressor);
    osc.start(now);
    osc.stop(now + 0.18);
  }
}
