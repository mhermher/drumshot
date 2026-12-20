// lit-html UI templates for the Weapon & Phrase Flair Demo Lab (demo.html)

import { html, render } from 'lit-html';
import { STEP_LABELS } from '../audio';

export interface DemoWeaponSpec {
  id: string;
  audioType?: 'hihat' | 'snare' | 'ride';
  audioVariant?: 'open' | 'pedal' | 'closed' | 'bell';
  name: string;
  tag: string;
  color: string;
  desc: string;
  soloSteps: number[];
  openSteps?: number[];
  pedalSteps?: number[];
  bellSteps?: number[];
}

export function mountDemoShell(root: HTMLElement): void {
  render(
    html`
      <div id="layout">
        <header>
          <div class="hdr-left">
            <h1>DRUMSHOT • WEAPON DEMO</h1>
            <span>Click any weapon to solo-test its behavior, or run the 4-Bar Phrase Demo!</span>
          </div>
          <div class="hdr-controls">
            <button id="btn-play" class="btn active">Pause Beat</button>
            <button id="btn-mode" class="btn gold">Mode: Solo Weapon</button>
            <button id="btn-spawn" class="btn">Respawn Targets</button>
            <a href="index.html?mode=lab" class="btn">Beat Lab →</a>
            <a href="index.html" class="btn active">← Home Hub</a>
          </div>
        </header>

        <aside id="sidebar">
          <div class="section-title">DISTINCTIVE WEAPON BEHAVIORS (CLICK TO TEST)</div>
          <div id="weapon-list"></div>

          <div class="flair-box">
            <div class="section-title" style="color: var(--gold)">4-BAR DIFFERENTIAL FLAIRS (A · B · A · C PHRASE)</div>
            <p>
              In <strong>Full 4-Bar Phrase</strong> mode, all 4 bars share a common groove, while each bar adds its own
              unique flair:
            </p>
            <div class="bar-row" id="bar-cards">
              <div class="bar-card active" data-bar="0"><strong>BAR 1</strong><span>Crash Cleave</span></div>
              <div class="bar-card" data-bar="1"><strong>BAR 2</strong><span>Kick 3-&amp; + Rim</span></div>
              <div class="bar-card" data-bar="2"><strong>BAR 3</strong><span>Splash Bomb</span></div>
              <div class="bar-card" data-bar="3"><strong>BAR 4</strong><span>Tom Cascade</span></div>
            </div>
          </div>
        </aside>

        <main id="stage-wrap">
          <canvas id="demo-canvas"></canvas>
          <div id="stage-hud">
            <div id="hud-active" class="pill">Testing: Bass Kick</div>
            <div class="pill" style="color: var(--dim)">
              Move mouse to aim • Click / Tap ON Cymbal beats (Crash, China, Splash, Ride) to place depth + +25% DMG!
            </div>
          </div>
          <div class="step-strip" id="step-strip">
            ${STEP_LABELS.map((lbl, idx) => html`<div class="step-chip" data-step=${idx}>${lbl}</div>`)}
          </div>
        </main>
      </div>
    `,
    root
  );
}

export function renderDemoWeaponList(
  container: HTMLElement,
  weapons: readonly DemoWeaponSpec[],
  selectedId: string,
  mode: 'solo' | 'phrase',
  onSelect: (id: string) => void
): void {
  render(
    html`
      ${weapons.map(
        (w) => html`
          <button
            class="weapon-card ${mode === 'solo' && selectedId === w.id ? 'selected' : ''}"
            style=${`--accent:${w.color}`}
            @click=${() => onSelect(w.id)}
          >
            <div class="wc-top">
              <span class="wc-name"><span class="wc-dot"></span>${w.name}</span>
              <span class="wc-tag">${w.tag}</span>
            </div>
            <div class="wc-desc">${w.desc}</div>
          </button>
        `
      )}
    `,
    container
  );
}
