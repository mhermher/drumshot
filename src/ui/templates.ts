// Declarative non-reactive lit-html UI templates for DrumShot
// Single source of truth: Kit Legend, Discography, Upgrade Cards, Modals & 4-Bar Sequencer!

import { html, nothing, render, type TemplateResult } from 'lit-html';
import { STEP_LABELS, STEPS_PER_BAR } from '../audio';
import { DISCOGRAPHY, GROOVE_CATEGORIES } from '../discography';
import type {
  BrushValue,
  CareerStats,
  CellValue,
  EditScope,
  HomeTabId,
  TrackMap,
  UpgradeCard,
  WeaponId
} from '../types';
import {
  FULL_STEP_NAMES,
  WEAPON_DEFS,
  WEAPON_ORDER,
  isBarSpecificCell,
  isCellActive,
  isOnBeat,
  isRideBellCell,
  isRimCell
} from '../weapons';

export const BRUSH_LABELS: Record<BrushValue, string> = {
  '1': '1× SINGLE',
  '2': '2× DOUBLET',
  '3': '3× TRIPLET',
  f: 'FLAM',
  g: 'GHOST',
  r: 'RIMSHOT ◆'
};

// Mounts the persistent structural app shell once (Canvas stays untouched by subsequent overlay renders!)
export function mountAppShell(root: HTMLElement): void {
  render(
    html`
      <!-- Top HUD -->
      <header id="hud-top">
        <div class="hud-left">
          <div class="stat-bar hp-bar-wrap">
            <div id="hp-fill" class="bar-fill hp-fill" style="width: 100%"></div>
            <span id="hp-text" class="bar-label">100 / 100</span>
          </div>
          <div class="bonus-row">
            <span id="bonuses-badge" class="bonuses-badge" title="Bonuses won">★ 0</span>
            <span id="bonus-status" class="bonus-status"></span>
          </div>
        </div>

        <div class="hud-center">
          <div class="metric">
            <span class="metric-label">TIME</span>
            <strong id="timer-text">0:00</strong>
          </div>
          <div class="metric">
            <span class="metric-label">KILLS</span>
            <strong id="kills-text">0</strong>
          </div>
          <div class="metric bpm-metric">
            <span class="metric-label">TEMPO</span>
            <div class="bpm-controls">
              <button id="bpm-down" class="mini-btn hidden" title="Decrease BPM">−</button>
              <strong id="bpm-text">112 BPM</strong>
              <button id="bpm-up" class="mini-btn hidden" title="Increase BPM">+</button>
            </div>
          </div>
        </div>

        <div class="hud-right">
          <button id="btn-home" class="hud-btn" title="Return to Home Hub">Home</button>
          <a href="demo.html" class="hud-btn hud-link-btn" title="Open the interactive Weapon & Phrase Demo Lab">
            Weapons
          </a>
          <button
            id="btn-discography"
            class="hud-btn"
            title=${`View your ${DISCOGRAPHY.length}-Groove Discography achievements`}
          >
            Grooves 0/${DISCOGRAPHY.length}
          </button>
          <button id="btn-sandbox" class="hud-btn" title="Unlock all 10 drums and paint beats live">Beat Lab</button>
          <button id="btn-mute" class="hud-btn" title="Mute audio (M)">Sound</button>
          <button id="btn-pause" class="hud-btn" title="Pause (Space)">Pause</button>
        </div>
      </header>

      <!-- Main Arena Canvas & Overlays -->
      <main id="arena-wrap">
        <canvas id="game-canvas"></canvas>

        <div id="sandbox-banner" class="sandbox-banner hidden">
          BEAT LAB — Click B1–B4 to edit any bar • BRUSH (1× / 2× / 3× / FLAM / GHOST / RIMSHOT ◆) • Hi-Hat cycles · / ·· / ○ / ✕ • Ride cycles Bow / Bell ▲
        </div>

        <div id="groove-toast" class="groove-toast hidden"></div>

        <div id="overlay-title" class="overlay"></div>
        <div id="overlay-levelup" class="overlay hidden"></div>
        <div id="overlay-discography" class="overlay hidden"></div>
        <div id="overlay-pause" class="overlay hidden"></div>
        <div id="overlay-gameover" class="overlay hidden"></div>
      </main>

      <!-- Bottom 4/4 Meter Drum Sequencer Dock -->
      <footer id="sequencer-dock">
        <div class="meter-strip">
          <div class="phrase-bars" title="4-Bar Musical Phrase — click B1–B4 to inspect/pin any bar, or AUTO to follow live">
            <span class="phrase-label">PHRASE</span>
            ${[0, 1, 2, 3].map(
              (b) => html`<button class="bar-pip ${b === 0 ? 'active' : ''}" data-bar=${b}>B${b + 1}</button>`
            )}
            <button id="btn-bar-auto" class="bar-auto-btn active" title="Auto-follow live Bar 1 → Bar 4">AUTO</button>
          </div>
          <div class="meter-pills">
            <button
              id="btn-edit-scope"
              class="meter-pill lab-only hidden"
              title="Toggle whether clicks paint across ALL 4 bars or ONLY the currently viewed bar"
            >
              EDIT: ALL BARS
            </button>
            <button
              id="btn-brush"
              class="meter-pill lab-only hidden"
              title="Choose step articulation brush (1× Single, 2× Doublet, 3× Triplet, FLAM, GHOST, RIMSHOT ◆)"
            >
              BRUSH: 1× SINGLE
            </button>
            <button
              id="btn-feel"
              class="meter-pill"
              data-feel="rock"
              title="Groove feel (click in Beat Lab to switch Straight Rock, Funk Pocket & Swing Shuffle)"
            >
              FEEL: ROCK
            </button>
            <button
              id="btn-fill"
              class="meter-pill"
              title="Bar-4 phrase fill preset (click in Beat Lab to write fills directly onto Bar 4)"
            >
              BAR-4 FILL: OFF
            </button>
          </div>
        </div>
        <div id="sequencer-grid" class="sequencer-grid"></div>
      </footer>
    `,
    root
  );
}

// Reusable 24-Groove Discography Grid (shared by Home Hub Achievements tab AND in-run Discography modal!)
export function discographyGridTemplate(discoveredGrooves: Set<string>, activeNow: Set<string>): TemplateResult {
  return html`
    <div class="discography-grid">
      ${GROOVE_CATEGORIES.map((cat) => {
        const items = DISCOGRAPHY.filter((g) => g.category === cat.id);
        const discoveredInCat = items.filter((g) => discoveredGrooves.has(g.id)).length;
        return html`
          <div class="disco-section" style=${`--cat-col:${cat.color}`}>
            <div class="disco-sec-hdr">
              <span class="disco-sec-title">${cat.label}</span>
              <span class="disco-sec-count">${discoveredInCat}/${items.length}</span>
            </div>
            <div class="disco-list">
              ${items.map((g) => {
                const unlocked = discoveredGrooves.has(g.id);
                const live = activeNow.has(g.id);
                return html`
                  <div class="disco-item ${unlocked ? 'unlocked' : 'locked'} ${live ? 'live' : ''}">
                    <div class="disco-item-top">
                      <strong>${unlocked ? '🏆 ' : '○ '}${g.name}</strong>
                      ${live
                        ? html`<span class="disco-live-tag">ACTIVE NOW</span>`
                        : unlocked
                          ? html`<span class="disco-done-tag">DISCOVERED</span>`
                          : nothing}
                    </div>
                    <div class="disco-recipe">${g.recipe}</div>
                  </div>
                `;
              })}
            </div>
          </div>
        `;
      })}
    </div>
  `;
}

export interface HomeHubProps {
  careerStats: CareerStats;
  discoveredGrooves: Set<string>;
  activeTab: HomeTabId;
  onStartRun: () => void;
  onStartSandbox: () => void;
  onSelectTab: (tab: HomeTabId) => void;
}

// Home Hub — Kit Legend generated directly from WEAPON_DEFS (zero duplicated HTML!)
export function renderHomeHub(container: HTMLElement, props: HomeHubProps): void {
  const count = props.discoveredGrooves.size;
  const total = DISCOGRAPHY.length;
  const mins = Math.floor(props.careerStats.bestTimeSec / 60);
  const secs = Math.floor(props.careerStats.bestTimeSec % 60)
    .toString()
    .padStart(2, '0');

  // Compact 8-card legend grouping the 3 Toms cleanly while sourcing colors/roles from WEAPON_DEFS
  const legendEntries: Array<{ color: string; title: string; subtitle: string }> = [
    { color: WEAPON_DEFS.snare.color, title: 'Snare (1× · g · ◆)', subtitle: 'Piercing bolt · Wide Ghost · Rimshot spray' },
    { color: WEAPON_DEFS.kick.color, title: WEAPON_DEFS.kick.name, subtitle: 'Energy-budget 300° rear push (0 front)' },
    { color: WEAPON_DEFS.hihat.color, title: 'Hi-Hat (· / ○ / ✕)', subtitle: 'Ring at d · Open 0→2d · Pedal d→2d' },
    { color: WEAPON_DEFS.ride.color, title: 'Ride (Bow · Bell ▲)', subtitle: 'Frost fan/lance · Tap on beat +25%' },
    { color: WEAPON_DEFS.crash.color, title: WEAPON_DEFS.crash.name, subtitle: 'Tap on beat to stretch arc + +25%' },
    { color: WEAPON_DEFS.china.color, title: 'China Flame Arc', subtitle: 'Tap on beat for peak depth + +25%' },
    { color: WEAPON_DEFS.splash.color, title: WEAPON_DEFS.splash.name, subtitle: 'Tap on beat to place blast + +25%' },
    { color: WEAPON_DEFS.hitom.color, title: 'High / Mid / Floor Toms', subtitle: 'Fast · Splitting · Quake ricochets' }
  ];

  render(
    html`
      <div class="modal title-modal home-hub">
        <div class="home-top">
          <div>
            <div class="eyebrow">4/4 METER DRUM SHOOTER • HOME HUB</div>
            <h1>DRUMSHOT</h1>
          </div>
          <div class="home-career-strip">
            <div class="career-stat">
              <span class="cs-lbl">GROOVES</span>
              <strong>${count} / ${total}</strong>
            </div>
            <div class="career-stat">
              <span class="cs-lbl">BEST TIME</span>
              <strong>${mins}:${secs}</strong>
            </div>
            <div class="career-stat">
              <span class="cs-lbl">BEST KILLS</span>
              <strong>${props.careerStats.bestKills}</strong>
            </div>
            <div class="career-stat">
              <span class="cs-lbl">RUNS</span>
              <strong>${props.careerStats.runsPlayed}</strong>
            </div>
          </div>
        </div>

        <div class="modal-actions home-primary-actions">
          <button id="btn-start" class="primary-btn" @click=${props.onStartRun}>▶ Play Run (Draft Starter)</button>
          <button id="btn-start-sandbox" class="secondary-btn" @click=${props.onStartSandbox}>
            Beat Lab (Full Kit)
          </button>
          <a href="demo.html" class="secondary-btn home-link-btn">Weapon Demo Lab →</a>
        </div>

        <div class="home-tabs" role="tablist">
          <button
            class="home-tab ${props.activeTab === 'play' ? 'active' : ''}"
            @click=${() => props.onSelectTab('play')}
          >
            Overview &amp; Kit
          </button>
          <button
            class="home-tab ${props.activeTab === 'achievements' ? 'active' : ''}"
            @click=${() => props.onSelectTab('achievements')}
          >
            Achievements (${count}/${total})
          </button>
        </div>

        ${props.activeTab === 'play'
          ? html`
              <div class="home-tab-panel">
                <p class="lead">
                  Draft a <strong>3-element starter kit</strong> before Wave 1, aim with mouse/touch, and
                  <strong>click/tap on Cymbal beats</strong> to place Splash, China &amp; stretched Crash arcs for
                  <strong class="gold-text">+25% damage</strong>. Shoot down expiring
                  <strong>White → Green → Blue → Purple → Gold</strong> Bonus Orbiters to evolve your groove!
                </p>

                <div class="legend-grid">
                  ${legendEntries.map(
                    (item) => html`
                      <div class="legend-item" style=${`--accent:${item.color}`}>
                        <span class="legend-dot"></span>
                        <div><strong>${item.title}</strong><span>${item.subtitle}</span></div>
                      </div>
                    `
                  )}
                </div>

                <div class="controls-hint">
                  <span><strong>Mouse / Touch Anywhere</strong>: 360° Aim</span>
                  <span><strong>Click / Tap on Cymbal Beat</strong>: Place Depth + +25% DMG</span>
                  <span><strong>Rarity Orbiters</strong>: White → Green → Blue → Purple → Gold</span>
                </div>
              </div>
            `
          : html`
              <div class="home-tab-panel">
                <p class="disco-sub" style="text-align:left;margin-bottom:10px;">
                  Discover real-world drum grooves in <strong>Play Run</strong> by hunting color-coded Bonus enemies and
                  layering your 4-bar beat.
                </p>
                ${discographyGridTemplate(props.discoveredGrooves, new Set())}
              </div>
            `}
      </div>
    `,
    container
  );
}

export function renderDiscographyModal(
  container: HTMLElement,
  discoveredGrooves: Set<string>,
  activeNow: Set<string>,
  onClose: () => void
): void {
  render(
    html`
      <div class="modal discography-modal">
        <div class="disco-header">
          <div>
            <div class="eyebrow gold-text">GROOVE ACHIEVEMENTS</div>
            <h2>Discography</h2>
          </div>
          <div class="disco-hdr-right">
            <span class="disco-progress-pill">${discoveredGrooves.size} / ${DISCOGRAPHY.length} Grooves Discovered</span>
            <button class="hud-btn" @click=${onClose}>Close</button>
          </div>
        </div>
        <p class="disco-sub">
          Discover real-world drum grooves in <strong>Play Run</strong> by hunting color-coded Bonus enemies and
          layering your beat.
        </p>
        ${discographyGridTemplate(discoveredGrooves, activeNow)}
      </div>
    `,
    container
  );
}

function cellShortLabel(val: CellValue | undefined, fallback: string): string {
  if (val === '2') return '2×';
  if (val === '3') return '3×';
  if (val === 'f') return 'FL';
  if (val === 'g') return 'g';
  if (val === '1g') return '1g';
  if (val === 'r') return '◆';
  if (val === 'r2') return '◆◆';
  if (val === 'b') return '▲';
  if (val === 'b2') return '▲▲';
  if (val === 'c2') return '··';
  if (val === 'o') return '○';
  if (val === 'p') return '✕';
  return fallback;
}

export interface UpgradeModalProps {
  isStarterDraft: boolean;
  starterRollNumber: number;
  starterRollTotal: number;
  rarityLabel: string | null;
  rarityName: string | null;
  rarityColor: string | null;
  choices: UpgradeCard[];
  tracks: TrackMap;
  freestyleCard: UpgradeCard | null;
  onSelectCard: (card: UpgradeCard) => void;
  onPickFreestyleStep: (card: UpgradeCard, step: number) => void;
  onFreestyleBack: () => void;
}

export function renderUpgradeModal(container: HTMLElement, props: UpgradeModalProps): void {
  const { freestyleCard } = props;
  const fsWeapon = freestyleCard?.weapon ? WEAPON_DEFS[freestyleCard.weapon] : null;
  const fsTrack = freestyleCard?.weapon ? props.tracks[freestyleCard.weapon] : null;

  render(
    html`
      <div class="modal levelup-modal">
        <div class="eyebrow" style=${`color:${props.rarityColor ?? '#ffe047'}`}>
          ${props.isStarterDraft
            ? `STARTER BEAT DRAFT • ROLL ${props.starterRollNumber} OF ${props.starterRollTotal}`
            : '★ BONUS ORBITER DOWN — GROOVE STAYS LIVE'}
        </div>
        <h2>
          ${props.isStarterDraft
            ? `Build Your Starter Kit (${props.starterRollNumber}/${props.starterRollTotal})`
            : props.rarityLabel && props.rarityColor
              ? html`<span style=${`color:${props.rarityColor}`}>${props.rarityLabel}</span> — Pick Your
                  ${props.rarityName} Upgrade`
              : 'Shape Your Beat'}
        </h2>

        ${!freestyleCard
          ? html`
              <div class="upgrade-cards">
                ${props.choices.map((card) => {
                  const track = card.weapon ? props.tracks[card.weapon] : null;
                  const previewSet = new Set(card.previewSteps ?? []);
                  const previewCells = card.previewCells ?? {};
                  return html`
                    <button
                      class="upgrade-card rarity-${card.rarity}"
                      style=${`--accent:${card.color}`}
                      @click=${() => props.onSelectCard(card)}
                    >
                      <span class="card-badge">${card.badge}</span>
                      <h3>${card.title}</h3>
                      <div class="card-subtitle">${card.subtitle}</div>
                      <p>${card.description}</p>
                      ${card.previewSteps && card.previewSteps.length > 0
                        ? html`
                            ${card.previewBarLabel
                              ? html`<div class="card-bar-tag">WRITES TO ${card.previewBarLabel}</div>`
                              : nothing}
                            <div class="card-mini-strip">
                              ${Array.from({ length: STEPS_PER_BAR }, (_, s) => {
                                const newVal = previewCells[s];
                                const isNew = previewSet.has(s);
                                const existingVal = track && track.unlocked ? track.bars[0][s] : null;
                                const val = isNew ? newVal ?? '1' : existingVal;
                                let cls = 'mini-dot';
                                if (isNew) {
                                  cls =
                                    val === 'p'
                                      ? 'mini-dot new pedal-hat'
                                      : val === 'o'
                                        ? 'mini-dot new open-hat'
                                        : 'mini-dot new';
                                } else if (isCellActive(existingVal)) {
                                  cls =
                                    existingVal === 'p'
                                      ? 'mini-dot on pedal-hat'
                                      : existingVal === 'o'
                                        ? 'mini-dot on open-hat'
                                        : 'mini-dot on';
                                }
                                const lbl = isNew && newVal ? cellShortLabel(newVal, STEP_LABELS[s]) : STEP_LABELS[s];
                                return html`<span class=${cls} title=${FULL_STEP_NAMES[s]}>${lbl}</span>`;
                              })}
                            </div>
                          `
                        : nothing}
                    </button>
                  `;
                })}
              </div>
            `
          : html`
              <div class="freestyle-picker">
                <h3>
                  Place <span style=${`color:${fsWeapon?.color ?? '#00e5ff'}`}>${fsWeapon?.name ?? ''}</span> on the 4/4
                  Meter
                </h3>
                <p class="freestyle-hint">
                  Beats (1, 2, 3, 4) hit hard in Rock; "&amp;" offbeats shine in Swing &amp; Funk.
                </p>
                <div class="freestyle-steps">
                  ${Array.from({ length: STEPS_PER_BAR }, (_, s) => {
                    const val = fsTrack ? fsTrack.bars[0][s] : null;
                    const occupied = isCellActive(val);
                    const onBeat = isOnBeat(s);
                    const canClick = freestyleCard.allowToggleAny ? true : !occupied;
                    let statusLabel = occupied ? 'ACTIVE' : onBeat ? 'BEAT' : 'OFFBEAT';
                    if (freestyleCard.allowToggleAny && fsWeapon) {
                      if (fsWeapon.quadState) {
                        statusLabel =
                          val === 'p'
                            ? 'PEDAL ✕'
                            : val === 'o'
                              ? 'OPEN ○'
                              : val === 'c2'
                                ? '16TH ··'
                                : val === 'c'
                                  ? 'CLOSED ·'
                                  : 'OFF';
                      } else {
                        statusLabel =
                          val === 'r2'
                            ? 'RIM ◆◆'
                            : val === 'r'
                              ? 'RIM ◆'
                              : val === 'b2'
                                ? 'BELL ▲▲'
                                : val === 'b'
                                  ? 'BELL ▲'
                                  : val === '3'
                                    ? '3× TRIPLET'
                                    : val === '2'
                                      ? '2× DOUBLET'
                                      : val === 'f'
                                        ? 'FLAM'
                                        : val === 'g'
                                          ? 'GHOST'
                                          : val === '1g'
                                            ? '1× + GHOST'
                                            : val === '1'
                                              ? fsWeapon.id === 'ride'
                                                ? 'BOW ·'
                                                : '1× ON'
                                              : 'OFF';
                      }
                    }
                    return html`
                      <button
                        class="pick-step-btn ${onBeat ? 'strong' : ''} ${occupied && !freestyleCard.allowToggleAny
                          ? 'occupied'
                          : ''} ${occupied && freestyleCard.allowToggleAny ? 'active-toggle' : ''}"
                        style=${`--accent:${fsWeapon?.color ?? '#00e5ff'}`}
                        ?disabled=${!canClick}
                        @click=${() => canClick && props.onPickFreestyleStep(freestyleCard, s)}
                      >
                        <strong>${FULL_STEP_NAMES[s]}</strong>
                        <span>${statusLabel}</span>
                      </button>
                    `;
                  })}
                </div>
                <button class="secondary-btn" @click=${props.onFreestyleBack}>← Back to Upgrades</button>
              </div>
            `}
      </div>
    `,
    container
  );
}

export function renderPauseModal(
  container: HTMLElement,
  callbacks: { onResume: () => void; onRestart: () => void; onHome: () => void }
): void {
  render(
    html`
      <div class="modal compact-modal">
        <h2>PAUSED</h2>
        <p class="lead">Your 4-bar groove is standing by.</p>
        <div class="modal-actions">
          <button class="primary-btn" @click=${callbacks.onResume}>Resume</button>
          <button class="secondary-btn" @click=${callbacks.onRestart}>Restart Run</button>
          <button class="secondary-btn" @click=${callbacks.onHome}>Home Hub</button>
          <a href="demo.html" class="secondary-btn home-link-btn">Weapons Lab →</a>
        </div>
      </div>
    `,
    container
  );
}

export interface GameOverProps {
  survivedText: string;
  kills: number;
  bonusesWon: number;
  beatLabel: string;
  unlockedCount: number;
  totalWeapons: number;
  bpm: number;
  onRestart: () => void;
  onHome: () => void;
}

export function renderGameOverModal(container: HTMLElement, props: GameOverProps): void {
  render(
    html`
      <div class="modal compact-modal">
        <div class="eyebrow">TRACK ENDED</div>
        <h2>RUN COMPLETE</h2>
        <div class="stats-summary">
          <div><span>Survived</span><strong>${props.survivedText}</strong></div>
          <div><span>Kills</span><strong>${props.kills}</strong></div>
          <div><span>Bonuses Won</span><strong>★ ${props.bonusesWon}</strong></div>
          <div><span>Beat Built</span><strong>${props.beatLabel}</strong></div>
          <div><span>Drums Unlocked</span><strong>${props.unlockedCount} / ${props.totalWeapons}</strong></div>
          <div><span>Final Tempo</span><strong>${props.bpm} BPM</strong></div>
        </div>
        <div class="modal-actions">
          <button class="primary-btn" @click=${props.onRestart}>Drop Another Beat</button>
          <button class="secondary-btn" @click=${props.onHome}>Home Hub</button>
          <a href="demo.html" class="secondary-btn home-link-btn">Weapons Lab →</a>
        </div>
      </div>
    `,
    container
  );
}

function ratchetCellTemplate(val: CellValue): TemplateResult | typeof nothing {
  if (val === '2') {
    return html`<div class="ratchet-bars"><span class="r-bar" data-sub="0"></span><span class="r-bar" data-sub="1"></span></div>`;
  }
  if (val === '3') {
    return html`<div class="ratchet-bars"><span class="r-bar" data-sub="0"></span><span class="r-bar" data-sub="1"></span><span class="r-bar" data-sub="2"></span></div>`;
  }
  if (val === 'f') {
    return html`<div class="ratchet-bars"><span class="r-bar grace" data-sub="0"></span><span class="r-bar" data-sub="1"></span></div>`;
  }
  if (val === 'g') {
    return html`<div class="ratchet-bars"><span class="r-bar spacer"></span><span class="r-bar ghost" data-sub="1"></span></div>`;
  }
  if (val === '1g') {
    return html`<div class="ratchet-bars"><span class="r-bar" data-sub="0"></span><span class="r-bar ghost" data-sub="1"></span></div>`;
  }
  if (val === 'r') {
    return html`<div class="ratchet-bars rim-pips"><span class="r-diamond" data-sub="0">◆</span></div>`;
  }
  if (val === 'r2') {
    return html`<div class="ratchet-bars rim-pips"><span class="r-diamond" data-sub="0">◆</span><span class="r-diamond" data-sub="1">◆</span></div>`;
  }
  if (val === 'b') {
    return html`<div class="ratchet-bars rim-pips"><span class="r-bell" data-sub="0">▲</span></div>`;
  }
  if (val === 'b2') {
    return html`<div class="ratchet-bars rim-pips"><span class="r-bell" data-sub="0">▲</span><span class="r-bell" data-sub="1">▲</span></div>`;
  }
  return nothing;
}

export interface SequencerGridProps {
  tracks: TrackMap;
  displayBar: number;
  sandboxMode: boolean;
  editScope: EditScope;
  editBrush: BrushValue;
  isNarrow: boolean;
  onToggleMute: (id: WeaponId) => void;
  onCellClick: (id: WeaponId, step: number) => void;
}

export function renderSequencerGrid(container: HTMLElement, props: SequencerGridProps): void {
  const { tracks, displayBar, sandboxMode, editScope, editBrush, isNarrow } = props;
  const unlockedCount = WEAPON_ORDER.filter((id) => tracks[id].unlocked).length;
  const barPrefix = `B${displayBar + 1}`;
  const visibleOrder = sandboxMode ? WEAPON_ORDER : WEAPON_ORDER.filter((id) => tracks[id].unlocked);
  const scopeLabel = editScope === 'all' ? 'All 4 Bars' : `Bar ${displayBar + 1}`;

  render(
    html`
      <div class="seq-row seq-header">
        <div class="seq-label">
          ${isNarrow
            ? `${barPrefix} · ${unlockedCount}/${WEAPON_ORDER.length}`
            : `${barPrefix} METER (${unlockedCount}/${WEAPON_ORDER.length})`}
        </div>
        ${STEP_LABELS.map(
          (lbl, s) => html`
            <div class="seq-col-num ${isOnBeat(s) ? 'strong beat-start' : 'offbeat'}" data-step=${s}>${lbl}</div>
          `
        )}
      </div>

      ${visibleOrder.map((id) => {
        const track = tracks[id];
        const def = WEAPON_DEFS[id];
        const levelTag = track.level > 1 ? `L${track.level}` : '';
        return html`
          <div class="seq-row ${track.muted ? 'muted' : ''}" style=${`--accent:${def.color}`}>
            <button
              class="seq-label"
              title=${`Click to mute/unmute ${def.name} (${def.role})`}
              @click=${() => props.onToggleMute(id)}
            >
              <span class="seq-dot"></span>
              <span class="seq-name">${isNarrow ? def.mobileName : def.shortName}</span>
              <span class="seq-lv">${levelTag}</span>
            </button>

            ${Array.from({ length: STEPS_PER_BAR }, (_, s) => {
              const val = track.unlocked ? track.bars[displayBar][s] : null;
              const active = isCellActive(val);
              const isFlair = active && isBarSpecificCell(track, displayBar, s);
              const isClosed2x = Boolean(def.quadState) && val === 'c2';
              const isOpen = Boolean(def.quadState) && val === 'o';
              const isPedal = Boolean(def.quadState) && val === 'p';
              const isRim = id === 'snare' && isRimCell(val);
              const isBell = id === 'ride' && isRideBellCell(val);
              const isRatchet = !def.quadState && active && val !== '1';

              const title = sandboxMode
                ? def.quadState
                  ? `Click (${scopeLabel}) to cycle ${def.shortName} on "${FULL_STEP_NAMES[s]}" (Off → · → ·· → ○ → ✕)`
                  : id === 'ride' && editBrush === '1'
                    ? `Click (${scopeLabel}) to cycle RIDE on "${FULL_STEP_NAMES[s]}" (Off → Bow → Bell ▲)`
                    : `Paint ${BRUSH_LABELS[editBrush]} on ${def.shortName} "${FULL_STEP_NAMES[s]}" (${scopeLabel})`
                : '';

              return html`
                <button
                  class="seq-cell ${isOnBeat(s) ? 'strong beat-start' : 'offbeat'} ${active ? 'on' : ''} ${isRatchet
                    ? 'ratchet-cell'
                    : ''} ${isRim ? 'rim-cell' : ''} ${isBell ? 'bell-cell' : ''} ${isFlair ? 'bar-flair' : ''} ${isClosed2x
                    ? 'closed-2x'
                    : ''} ${isOpen ? 'open-hat' : ''} ${isPedal ? 'pedal-hat' : ''} ${sandboxMode ? 'editable' : ''}"
                  data-step=${s}
                  data-weapon=${id}
                  title=${title}
                  ?disabled=${!sandboxMode}
                  @click=${() => sandboxMode && props.onCellClick(id, s)}
                >
                  ${def.quadState && active
                    ? isPedal
                      ? '✕'
                      : isOpen
                        ? '○'
                        : isClosed2x
                          ? '··'
                          : '·'
                    : isRatchet
                      ? ratchetCellTemplate(val)
                      : nothing}
                </button>
              `;
            })}
          </div>
        `;
      })}
    `,
    container
  );
}

export function renderHudBonusStatus(
  container: HTMLElement,
  activeBonuses: ReadonlyArray<{ color: string; bonusLabel: string; expireTimer?: number }>,
  nextSecs: number
): void {
  container.classList.toggle('active', activeBonuses.length > 0);
  if (activeBonuses.length > 0) {
    render(
      html`${activeBonuses.map((b) => {
        const secs = b.expireTimer !== undefined ? ` ${Math.max(1, Math.ceil(b.expireTimer))}s` : '';
        return html`<span class="hud-bonus-pill" style=${`--bcol:${b.color}`}>${b.bonusLabel}${secs}</span>`;
      })}`,
      container
    );
  } else {
    render(html`Next ★ Orbiter in ${nextSecs}s`, container);
  }
}
