// Emergent Choose-Your-Own-Adventure Musical Tech Tree
// 100% Grid-Driven (track.bars[0..3][0..7]) + Step Ratchets + Strict Prerequisite-Gated Fills!

import { BARS_PER_PHRASE, STEPS_PER_BAR } from './audio';
import type {
  Bar4FillId,
  CellValue,
  TrackMap,
  TrackState,
  UpgradeCard,
  UpgradeContext,
  WeaponId
} from './types';
import {
  WEAPON_DEFS,
  WEAPON_ORDER,
  hasSnareRimshot,
  isCellActive,
  isRideBellCell,
  isRimCell,
  setTrackCell
} from './weapons';

const ALL_BARS: readonly number[] = [0, 1, 2, 3];

function shuffle<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function setPatternAllBars(track: TrackState, patternArr: readonly CellValue[]): void {
  track.unlocked = true;
  for (let b = 0; b < BARS_PER_PHRASE; b++) {
    for (let s = 0; s < STEPS_PER_BAR; s++) {
      track.bars[b][s] = patternArr[s] ?? null;
    }
  }
}

function addCells(
  track: TrackState,
  stepValPairs: readonly (readonly [number, CellValue])[],
  barIndices: readonly number[] = ALL_BARS
): void {
  track.unlocked = true;
  for (const [s, val] of stepValPairs) {
    setTrackCell(track, s, val, barIndices);
  }
}

function trackHasAny(
  track: TrackState | undefined,
  predicate: (v: CellValue, bar: number, step: number) => boolean
): boolean {
  if (!track || !track.unlocked) return false;
  for (let b = 0; b < BARS_PER_PHRASE; b++) {
    for (let s = 0; s < STEPS_PER_BAR; s++) {
      if (predicate(track.bars[b][s], b, s)) return true;
    }
  }
  return false;
}

export function applyBar4FillPreset(tracks: TrackMap, fillId: Bar4FillId): void {
  for (const id of WEAPON_ORDER) {
    const t = tracks[id];
    for (let s = 4; s < STEPS_PER_BAR; s++) {
      t.bars[3][s] = t.bars[0][s];
    }
  }

  if (!fillId || fillId === 'none') return;

  if (fillId === 'snare') {
    if (!tracks.snare.unlocked) return;
    tracks.snare.bars[3][5] = '2';
    tracks.snare.bars[3][6] = '2';
    tracks.snare.bars[3][7] = '3';
    return;
  }

  if (fillId === 'flam') {
    if (!tracks.snare.unlocked || !hasSnareRimshot(tracks.snare)) return;
    tracks.snare.bars[3][4] = 'f';
    tracks.snare.bars[3][5] = 'r2';
    tracks.snare.bars[3][6] = 'r';
    tracks.snare.bars[3][7] = 'f';
    if (tracks.lotom.unlocked) {
      tracks.lotom.bars[3][7] = '1';
    }
    return;
  }

  if (fillId === 'toms') {
    const unlockedToms = (['hitom', 'midtom', 'lotom'] as const).filter((id) => tracks[id].unlocked);
    if (unlockedToms.length < 2) return;

    if (tracks.snare.unlocked) {
      tracks.snare.bars[3][6] = null;
    }

    if (unlockedToms.length === 3) {
      tracks.hitom.bars[3][4] = '2';
      tracks.midtom.bars[3][5] = '2';
      tracks.midtom.bars[3][6] = '1';
      tracks.lotom.bars[3][6] = 'g';
      tracks.lotom.bars[3][7] = '3';
    } else {
      const [tHigh, tLow] = unlockedToms;
      tracks[tHigh].bars[3][4] = '2';
      tracks[tHigh].bars[3][5] = '1';
      tracks[tLow].bars[3][6] = '2';
      tracks[tLow].bars[3][7] = '3';
    }
    return;
  }

  if (fillId === 'cymbal') {
    if (!tracks.hihat.unlocked || !tracks.china.unlocked || !tracks.splash.unlocked) return;
    tracks.hihat.bars[3][4] = 'o';
    tracks.hihat.bars[3][5] = null;
    tracks.hihat.bars[3][6] = 'p';
    tracks.china.bars[3][6] = '1';
    tracks.splash.bars[3][7] = '1';
    return;
  }

  if (fillId === 'double') {
    if (!tracks.kick.unlocked || !tracks.snare.unlocked) return;
    tracks.kick.bars[3][4] = '2';
    tracks.kick.bars[3][5] = '2';
    tracks.kick.bars[3][6] = '3';
    tracks.snare.bars[3][7] = 'f';
    if (tracks.china.unlocked) {
      tracks.china.bars[3][6] = '1';
    }
    return;
  }

  if (fillId === 'linear') {
    const unlockedToms = (['hitom', 'midtom', 'lotom'] as const).filter((id) => tracks[id].unlocked);
    if (!tracks.kick.unlocked || !tracks.snare.unlocked || !hasSnareRimshot(tracks.snare) || unlockedToms.length === 0) {
      return;
    }
    for (const id of ['kick', 'snare', ...unlockedToms] as WeaponId[]) {
      for (let s = 4; s < STEPS_PER_BAR; s++) {
        tracks[id].bars[3][s] = null;
      }
    }
    tracks.kick.bars[3][4] = '1';
    tracks.snare.bars[3][4] = 'g';
    if (tracks.hitom.unlocked && tracks.midtom.unlocked) {
      tracks.hitom.bars[3][5] = '1';
      tracks.midtom.bars[3][5] = 'g';
    } else {
      tracks[unlockedToms[0]].bars[3][5] = '2';
    }
    tracks.kick.bars[3][6] = '1';
    if (tracks.lotom.unlocked) {
      tracks.lotom.bars[3][6] = 'g';
    } else {
      tracks.snare.bars[3][6] = 'g';
    }
    tracks.snare.bars[3][7] = 'r2';
  }
}

export function generateUpgradeChoices(state: UpgradeContext): UpgradeCard[] {
  const { tracks, bpm, player, swing, activeBar4Fill = 'none', bonusesWon } = state;

  const kick = tracks.kick;
  const snare = tracks.snare;
  const hihat = tracks.hihat;
  const ride = tracks.ride;
  const crash = tracks.crash;
  const china = tracks.china;
  const splash = tracks.splash;
  const hitom = tracks.hitom;
  const midtom = tracks.midtom;
  const lotom = tracks.lotom;

  const k0 = kick.bars[0];
  const s0 = snare.bars[0];
  const h0 = hihat.bars[0];
  const r0 = ride.bars[0];

  const hasKick = kick.unlocked;
  const hasSnare = snare.unlocked;
  const hasRim = hasSnareRimshot(snare);
  const hasTimekeeper = hihat.unlocked || ride.unlocked;
  const kickCount = hasKick ? k0.filter(isCellActive).length : 0;
  const snareCount = hasSnare ? s0.filter(isCellActive).length : 0;
  const unlockedWeapons = WEAPON_ORDER.filter((id) => tracks[id].unlocked);
  const unlockedToms = (['hitom', 'midtom', 'lotom'] as const).filter((id) => tracks[id].unlocked);

  const hasDoubleKick = trackHasAny(kick, (v) => v === '2' || v === '3');
  const hasGhostSnares = trackHasAny(snare, (v) => v === 'g' || v === '1g');
  const hasTrapHats = trackHasAny(hihat, (v) => v === 'c2');
  const hasBar2RimFlair =
    hasRim && (snare.bars[1][5] === 'r2' || (isRimCell(snare.bars[1][1]) && !isRimCell(snare.bars[0][1])));
  const hasBar3SplashFlair = splash.unlocked && isCellActive(splash.bars[2][6]) && !isCellActive(splash.bars[0][6]);

  // ==================== STAGE 1: FOUNDATION BRANCHES ====================
  const foundationCards: UpgradeCard[] = [];

  if (snareCount === 1 && isCellActive(s0[0])) {
    foundationCards.push({
      id: 'branch_snare_backbeat',
      group: 'snare',
      priority: 10,
      weapon: 'snare',
      color: WEAPON_DEFS.snare.color,
      badge: 'SNARE SHIFT • BACKBEAT',
      title: 'Backbeat Snare (2 & 4)',
      subtitle: 'Shifts Snare to Beats 2 & 4 (2× Fire Rate!)',
      description: 'Moves your Snare into the iconic Rock, Funk & Jazz backbeat pocket cracking on 2 and 4.',
      previewSteps: [2, 6],
      apply(game) {
        setPatternAllBars(game.tracks.snare, [null, null, '1', null, null, null, '1', null]);
        game.audio.previewHit('snare', 1.0);
      }
    });

    foundationCards.push({
      id: 'branch_snare_halftime',
      group: 'snare',
      priority: 9,
      weapon: 'snare',
      color: WEAPON_DEFS.snare.color,
      badge: 'SNARE SHIFT • HALF-TIME',
      title: 'Half-Time Snare (Beat 3 • Lv.2)',
      subtitle: 'Shifts Snare to Beat 3 with Heavy Double-Shot Power!',
      description:
        'Opens the Hip-Hop, Boom-Bap & Heavy Breakdown path — shifts your Snare to Beat 3 & upgrades it to Level 2!',
      previewSteps: [4],
      apply(game) {
        setPatternAllBars(game.tracks.snare, [null, null, null, null, '1', null, null, null]);
        game.tracks.snare.level = Math.max(2, game.tracks.snare.level + 1);
        game.audio.previewHit('snare', 1.05);
      }
    });

    foundationCards.push({
      id: 'branch_snare_dembow',
      group: 'snare',
      priority: 7,
      weapon: 'snare',
      color: WEAPON_DEFS.snare.color,
      badge: 'SNARE SHIFT • DEMBOW',
      title: 'Dembow Snare (2-& & 4)',
      subtitle: 'Shifts Snare to "2-&" & Beat 4 — Classic Latin / Dancehall!',
      description: 'Syncopated Dembow / Reggaeton snare cadence (pairs wildly with Four-on-the-Floor Kick!).',
      previewSteps: [3, 6],
      apply(game) {
        setPatternAllBars(game.tracks.snare, [null, null, null, '1', null, null, '1', null]);
        game.audio.previewHit('snare', 1.0);
      }
    });
  } else if (hasSnare && !isCellActive(s0[3]) && bonusesWon >= 2) {
    foundationCards.push({
      id: 'snare_add_2and',
      group: 'snare',
      priority: 6,
      weapon: 'snare',
      color: WEAPON_DEFS.snare.color,
      badge: 'LATIN SYNCOPATION',
      title: 'Dembow Accent (2-&)',
      subtitle: 'Adds Directed Snare Shot on "2-&"',
      description: 'Adds the signature Dembow / Reggaeton offbeat snare hit right after Beat 2!',
      previewSteps: [3],
      apply(game) {
        addCells(game.tracks.snare, [[3, '1']]);
        game.audio.previewHit('snare', 1.0);
      }
    });
  }

  if (!hasKick) {
    foundationCards.push({
      id: 'branch_kick_1_3',
      group: 'kick',
      priority: 10,
      weapon: 'kick',
      color: WEAPON_DEFS.kick.color,
      badge: 'UNLOCK KICK • CLASSIC',
      title: 'Bass Kick Thruster (1 & 3)',
      subtitle: 'Unlocks 0-DMG Rear-Facing Pushback Cone on Beats 1 & 3',
      description:
        'Pure rear flank guard (100% shove in back 60°, 50% on rear wings, 0 in front) — protects your back while you aim forward.',
      previewSteps: [0, 4],
      apply(game) {
        addCells(game.tracks.kick, [
          [0, '1'],
          [4, '1']
        ]);
        game.audio.previewHit('kick', 1.0);
      }
    });

    foundationCards.push({
      id: 'branch_kick_four_floor',
      group: 'kick',
      priority: 9,
      weapon: 'kick',
      color: WEAPON_DEFS.kick.color,
      badge: 'UNLOCK KICK • HOUSE / DISCO',
      title: 'Four-on-the-Floor Kick (1, 2, 3, 4)',
      subtitle: 'Unlocks Bass Kick Thrusters on Every Quarter Beat!',
      description: 'Opens the House, Techno, Disco & Punk path — steady 0-DMG rear-guard bass shoves on 1, 2, 3, and 4.',
      previewSteps: [0, 2, 4, 6],
      apply(game) {
        addCells(game.tracks.kick, [
          [0, '1'],
          [2, '1'],
          [4, '1'],
          [6, '1']
        ]);
        game.audio.previewHit('kick', 1.0);
      }
    });

    foundationCards.push({
      id: 'branch_kick_shift_sync',
      group: 'kick',
      priority: 8,
      weapon: 'kick',
      color: WEAPON_DEFS.kick.color,
      badge: 'UNLOCK KICK • SYNCOPATED',
      title: 'Syncopated Kick (1, 2-&, 3-&)',
      subtitle: 'Unlocks Bouncy Breakbeat / Funk / Boom-Bap Bass Pocket',
      description: 'Syncopated offbeat rear bass thrusters on 1, 2-&, and 3-& for instant head-nodding groove.',
      previewSteps: [0, 3, 5],
      apply(game) {
        addCells(game.tracks.kick, [
          [0, '1'],
          [3, '1'],
          [5, '1']
        ]);
        game.audio.previewHit('kick', 1.0);
      }
    });

    foundationCards.push({
      id: 'branch_kick_onedrop',
      group: 'kick',
      priority: 7,
      weapon: 'kick',
      color: WEAPON_DEFS.kick.color,
      badge: 'UNLOCK KICK • REGGAE',
      title: 'Reggae One-Drop Kick (Beat 3)',
      subtitle: 'Leaves Beat 1 Empty — Heavy Lv.2 Kick Drops on Beat 3!',
      description: 'Classic Jamaican One-Drop! Pair with Snare or Rimshot on Beat 3 to discover Reggae One-Drop!',
      previewSteps: [4],
      apply(game) {
        setPatternAllBars(game.tracks.kick, [null, null, null, null, '1', null, null, null]);
        game.tracks.kick.level = Math.max(2, game.tracks.kick.level + 1);
        game.audio.previewHit('kick', 1.05);
      }
    });
  } else if (kickCount === 2 && isCellActive(k0[0]) && isCellActive(k0[4])) {
    foundationCards.push({
      id: 'kick_rock_3and',
      group: 'kick',
      priority: 6,
      weapon: 'kick',
      color: WEAPON_DEFS.kick.color,
      badge: 'ROCK SYNCOPATION',
      title: 'Rock Double-Kick (3-&)',
      subtitle: 'Adds Kick Pulse on "3-&" → "Boom, Chack, Boom-Boom, Chack!"',
      description: 'Adds the iconic rock bass pickup right before Beat 4 without changing anything else.',
      previewSteps: [5],
      apply(game) {
        addCells(game.tracks.kick, [[5, '1']]);
        game.audio.previewHit('kick', 1.0);
      }
    });

    foundationCards.push({
      id: 'kick_funk_2and',
      group: 'kick',
      priority: 6,
      weapon: 'kick',
      color: WEAPON_DEFS.kick.color,
      badge: 'FUNK / BOOM-BAP',
      title: 'Offbeat Kick (2-&)',
      subtitle: 'Adds Syncopated Kick Pulse on "2-&"',
      description: 'Drops a groovy bass pulse right after Beat 2 for instant Funk or Boom-Bap bounce.',
      previewSteps: [3],
      apply(game) {
        addCells(game.tracks.kick, [[3, '1']]);
        game.audio.previewHit('kick', 1.0);
      }
    });
  }

  if (!hihat.unlocked) {
    foundationCards.push({
      id: 'branch_hat_quarters',
      group: 'timekeeper',
      priority: hasSnare ? 9 : 7,
      weapon: 'hihat',
      color: WEAPON_DEFS.hihat.color,
      badge: 'TIMEKEEPER • INNER RING',
      title: 'Closed Hi-Hat Ring (1, 2, 3, 4)',
      subtitle: 'Short-Range Bracketing Ring + Tight Shrapnel Inside Your Inner Ring',
      description: 'Concentrated short-range Hi-Hat ring & crisp shrapnel (0 pushback) — evolves into 360° Diffuse Open Hats & Snapping Clamps!',
      previewSteps: [0, 2, 4, 6],
      apply(game) {
        addCells(game.tracks.hihat, [
          [0, 'c'],
          [2, 'c'],
          [4, 'c'],
          [6, 'c']
        ]);
        game.audio.previewHit('hihat', 0.95, 'closed');
      }
    });

    foundationCards.push({
      id: 'branch_hat_offbeats',
      group: 'timekeeper',
      priority: hasSnare || kickCount >= 3 ? 8 : 6,
      weapon: 'hihat',
      color: WEAPON_DEFS.hihat.color,
      badge: 'TIMEKEEPER • DIFFUSE 360°',
      title: 'Offbeat Open Hi-Hats ("&")',
      subtitle: 'Short-Range 360° Diffuse Shrapnel Emanating Out to Your Inner Ring!',
      description: 'Classic "un-TSSS-un-TSSS" bounce — sprays light 360° diffuse shrapnel out to your Hi-Hat ring (0 pushback)!',
      previewSteps: [1, 3, 5, 7],
      previewCells: { 1: 'o', 3: 'o', 5: 'o', 7: 'o' },
      apply(game) {
        addCells(game.tracks.hihat, [
          [1, 'o'],
          [3, 'o'],
          [5, 'o'],
          [7, 'o']
        ]);
        game.audio.previewHit('hihat', 1.0, 'open');
      }
    });
  }

  if (!ride.unlocked) {
    foundationCards.push({
      id: 'branch_ride_frost',
      group: 'timekeeper',
      priority: hasSnare ? 8 : 6,
      weapon: 'ride',
      color: WEAPON_DEFS.ride.color,
      badge: 'TIMEKEEPER • FROST / FREEZE',
      title: 'Frost Ride Cymbal (1, 2, 3, 4)',
      subtitle: 'Unlocks Icy Shimmer Fans that Chill & Freeze Enemies!',
      description: 'Slows enemies by 55% with frost crystals — 3 hits freeze them solid! Evolves into Jazz Swing Ride.',
      previewSteps: [0, 2, 4, 6],
      apply(game) {
        addCells(game.tracks.ride, [
          [0, '1'],
          [2, '1'],
          [4, '1'],
          [6, '1']
        ]);
        game.audio.previewHit('ride', 1.0);
      }
    });
  }

  // ==================== STAGE 2: ORGANIC EVOLUTIONS & RATCHETS ====================
  const evolutionCards: UpgradeCard[] = [];

  if (hihat.unlocked) {
    const hasQuarters = isCellActive(h0[0]) && isCellActive(h0[2]) && isCellActive(h0[4]) && isCellActive(h0[6]);
    const hasOffbeats = isCellActive(h0[1]) && isCellActive(h0[3]) && isCellActive(h0[5]) && isCellActive(h0[7]);
    const hasPedal = trackHasAny(hihat, (v) => v === 'p');

    if (hasQuarters && !hasOffbeats) {
      evolutionCards.push({
        id: 'evo_hat_eighths',
        group: 'hihat',
        priority: 9,
        weapon: 'hihat',
        color: WEAPON_DEFS.hihat.color,
        badge: 'EVOLVE HI-HAT • 8THS',
        title: 'Double-Time 8th Hi-Hats',
        subtitle: 'Adds Closed Shrapnel Cones on All "&" Offbeats',
        description: 'Doubles your Hi-Hat shrapnel cone rate into relentless 1 & 2 & 3 & 4 & drive!',
        previewSteps: [1, 3, 5, 7],
        apply(game) {
          addCells(game.tracks.hihat, [
            [1, 'c'],
            [3, 'c'],
            [5, 'c'],
            [7, 'c']
          ]);
          game.audio.previewHit('hihat', 0.9, 'closed');
        }
      });
    }

    if (!hasTrapHats && hasOffbeats) {
      evolutionCards.push({
        id: 'evo_hat_trap_16ths',
        group: 'hihat',
        priority: 8,
        weapon: 'hihat',
        color: WEAPON_DEFS.hihat.color,
        badge: 'RATCHET • 16TH HI-HAT ROLLS',
        title: '16th-Note Trap Hi-Hats (··)',
        subtitle: 'Upgrades "1-&" & "3-&" to Rapid 16th-Note Doublets on the Grid!',
        description: 'Splits your Hi-Hat cells into tight 16th-note metallic bursts — visibly doubled right on the grid!',
        previewSteps: [1, 5],
        previewCells: { 1: 'c2', 5: 'c2' },
        apply(game) {
          for (let b = 0; b < BARS_PER_PHRASE; b++) {
            if (game.tracks.hihat.bars[b][1] !== 'o' && game.tracks.hihat.bars[b][1] !== 'p') {
              game.tracks.hihat.bars[b][1] = 'c2';
            }
            if (game.tracks.hihat.bars[b][5] !== 'o' && game.tracks.hihat.bars[b][5] !== 'p') {
              game.tracks.hihat.bars[b][5] = 'c2';
            }
          }
          game.audio.previewHit('hihat', 0.9, 'closed');
        }
      });
    }

    if (!hasPedal) {
      evolutionCards.push({
        id: 'evo_hat_pedal_clamp',
        group: 'hihat',
        priority: 9,
        weapon: 'hihat',
        color: WEAPON_DEFS.hihat.color,
        badge: 'HI-HAT PEDAL • CLAMP',
        title: 'Pedal Clamp Chicks (Beats 1 & 3)',
        subtitle: 'Upgrades Beats 1 & 3 to Pedal Clamps (✕) — Roots & Slams Open Shards!',
        description: 'Snaps twin silver cymbal jaws inward to pin enemies in place & trigger mega Choke-Clamps!',
        previewSteps: [0, 4],
        previewCells: { 0: 'p', 4: 'p' },
        apply(game) {
          addCells(game.tracks.hihat, [
            [0, 'p'],
            [4, 'p']
          ]);
          game.audio.previewHit('hihat', 1.0, 'pedal');
        }
      });
    }

    if (h0[7] !== 'o') {
      evolutionCards.push({
        id: 'evo_hat_open_4and',
        group: 'hihat',
        priority: 8,
        weapon: 'hihat',
        color: WEAPON_DEFS.hihat.color,
        badge: 'OPEN SHARD RING → CHOKE',
        title: 'Open Hi-Hat Ring (4-&)',
        subtitle: 'Opens 360° Suspended Shards on "4-&" → Snaps Shut on Beat 1!',
        description: 'Expands spinning metallic shards on 4-& that violently snap inward on Beat 1!',
        previewSteps: [7],
        previewCells: { 7: 'o' },
        apply(game) {
          addCells(game.tracks.hihat, [[7, 'o']]);
          if (!isCellActive(game.tracks.hihat.bars[0][0])) {
            addCells(game.tracks.hihat, [[0, 'p']]);
          }
          game.audio.previewHit('hihat', 1.0, 'open');
        }
      });
    } else if (h0[3] !== 'o') {
      evolutionCards.push({
        id: 'evo_hat_open_2and',
        group: 'hihat',
        priority: 7,
        weapon: 'hihat',
        color: WEAPON_DEFS.hihat.color,
        badge: 'DOUBLE SHARD CHOKE',
        title: 'Second Open Shard Ring (2-&)',
        subtitle: 'Opens 360° Shards on "2-&" → Twin Inward Clamps Every Bar!',
        description: 'Adds a second 360° suspended shard burst on 2-& slamming shut on Beat 3.',
        previewSteps: [3],
        previewCells: { 3: 'o' },
        apply(game) {
          addCells(game.tracks.hihat, [[3, 'o']]);
          if (!isCellActive(game.tracks.hihat.bars[0][4])) {
            addCells(game.tracks.hihat, [[4, 'p']]);
          }
          game.audio.previewHit('hihat', 1.0, 'open');
        }
      });
    }
  }

  if (ride.unlocked) {
    if (!isCellActive(r0[3]) || !isCellActive(r0[7])) {
      evolutionCards.push({
        id: 'evo_ride_spang',
        group: 'ride',
        priority: 9,
        weapon: 'ride',
        color: WEAPON_DEFS.ride.color,
        badge: 'EVOLVE RIDE • JAZZ CADENCE',
        title: 'Frost Ride Bow Skip-Notes (2-& & 4-&)',
        subtitle: 'Adds Wide Icy Bow Fans on "2-&" & "4-&" → Faster Crowd Chills!',
        description: 'Completes the classic "ding, ding-a-ding" ride bow cadence and spreads frost across waves.',
        previewSteps: [3, 7],
        apply(game) {
          addCells(game.tracks.ride, [
            [3, '1'],
            [7, '1']
          ]);
          game.audio.previewHit('ride', 0.9);
        }
      });
    }

    if (!isRideBellCell(r0[0]) || !isRideBellCell(r0[4])) {
      evolutionCards.push({
        id: 'evo_ride_bell_downbeats',
        group: 'ride',
        priority: 9,
        weapon: 'ride',
        color: '#d8fbff',
        badge: 'RIDE BELL • TIGHT FOCUS (▲)',
        title: 'Ride Bell Downbeats (▲ on 1 & 3)',
        subtitle: 'Turns Beats 1 & 3 into Cutting Bell Pings — Tight Crystal Focus!',
        description:
          'Bow stays wide on 2 & 4 while Bell (▲) fires tight, high-speed crystal lances on 1 & 3 to rapidly Freeze Brutes & Orbiters!',
        previewSteps: [0, 4],
        previewCells: { 0: 'b', 4: 'b' },
        apply(game) {
          addCells(game.tracks.ride, [
            [0, 'b'],
            [4, 'b']
          ]);
          game.audio.previewHit('ride', 1.0, 'bell');
        }
      });
    }

    if (!isRideBellCell(r0[3]) || !isRideBellCell(r0[7])) {
      evolutionCards.push({
        id: 'evo_ride_bell_latin',
        group: 'ride',
        priority: 8,
        weapon: 'ride',
        color: '#d8fbff',
        badge: 'RIDE BELL • LATIN / FUNK (▲)',
        title: 'Syncopated Ride Bell (▲ on 2-& & 4-&)',
        subtitle: 'Adds Cutting Offbeat Bell Pings on "2-&" & "4-&"!',
        description:
          'Sharp Songo / Latin ride bell accents on the offbeats — tight concentrated frost darts between your wide Bow fans!',
        previewSteps: [3, 7],
        previewCells: { 3: 'b', 7: 'b' },
        apply(game) {
          addCells(game.tracks.ride, [
            [3, 'b'],
            [7, 'b']
          ]);
          game.audio.previewHit('ride', 1.0, 'bell');
        }
      });
    }
  }

  if (hasKick && !hasDoubleKick && bonusesWon >= 2 && kickCount >= 2) {
    evolutionCards.push({
      id: 'evo_double_kick',
      group: 'kick',
      priority: 8,
      weapon: 'kick',
      color: WEAPON_DEFS.kick.color,
      badge: 'RATCHET • DOUBLE PEDAL (2×)',
      title: 'Double Bass Pedal (2× on 3)',
      subtitle: 'Upgrades Beat 3 Kick Into a 16th-Note Doublet (▮▮) on the Grid!',
      description: 'Splits your Beat-3 Kick cell into a rapid double-pedal pulse right on the grid!',
      previewSteps: [4],
      previewCells: { 4: '2' },
      apply(game) {
        const targetStep = isCellActive(game.tracks.kick.bars[0][5]) ? 5 : 4;
        addCells(game.tracks.kick, [[targetStep, '2']]);
        game.audio.previewHit('kick', 1.0);
      }
    });
  }

  if (hasSnare && !hasGhostSnares && bonusesWon >= 2) {
    evolutionCards.push({
      id: 'evo_ghost_snares',
      group: 'feel',
      priority: 8,
      weapon: 'snare',
      color: WEAPON_DEFS.snare.color,
      badge: 'SNARE ARTICULATION • GHOST NOTES',
      title: '16th-Note Ghost Snares (g)',
      subtitle: 'Soft Off-16th Taps → Broad, Wide-Radius Low-Damage Snare Pulses!',
      description:
        'Keeps every main snare crack intact while weaving soft, wide-diameter ghost pulses between beats on 1-&, 2-&, and 3-&.',
      previewSteps: [1, 3, 5],
      previewCells: { 1: 'g', 3: 'g', 5: 'g' },
      apply(game) {
        for (const s of [1, 3, 5]) {
          for (let b = 0; b < BARS_PER_PHRASE; b++) {
            const cur = game.tracks.snare.bars[b][s];
            if (!cur) game.tracks.snare.bars[b][s] = 'g';
            else if (cur === '1') game.tracks.snare.bars[b][s] = '1g';
          }
        }
        game.audio.previewHit('snare', 0.55);
      }
    });
  }

  if (hasTimekeeper && bonusesWon >= 2 && swing < 0.15) {
    evolutionCards.push({
      id: 'feel_add_pocket_swing',
      group: 'swing',
      priority: 7,
      weapon: null,
      color: '#00e5ff',
      badge: 'FEEL SHIFT • POCKET',
      title: 'Add Groove Pocket (28% Swing)',
      subtitle: 'Gently Swings "&" Offbeats — Keeps Every Note You Built!',
      description: 'Bends your offbeats slightly late for a warm Funk / Hip-Hop pocket.',
      apply(game) {
        game.setSwingAmount(0.28);
      }
    });

    evolutionCards.push({
      id: 'feel_add_jazz_swing',
      group: 'swing',
      priority: 7,
      weapon: null,
      color: '#ffe047',
      badge: 'FEEL SHIFT • SWING',
      title: 'Swing Your Beat (62% Shuffle)',
      subtitle: 'Bends "&" Offbeats into Classic Swing — Keeps All Notes!',
      description: 'Transforms your exact custom beat into a bouncy Jazz/Blues shuffle (+24% offbeat damage)!',
      apply(game) {
        game.setSwingAmount(0.62);
      }
    });
  }

  // ==================== STAGE 3: NEW WEAPONS & PREREQUISITE-GATED FILLS ====================
  const accentCards: UpgradeCard[] = [];

  if (!china.unlocked && bonusesWon >= 1) {
    accentCards.push({
      id: 'unlock_china',
      group: 'china',
      priority: 9,
      weapon: 'china',
      color: WEAPON_DEFS.china.color,
      badge: 'NEW CYMBAL • FLAME ARC',
      title: 'Unlock China Flame Arc (B1 & B3)',
      subtitle: 'Swells to Max Arc Width at Your Aim Depth & Ignites Crowds!',
      description:
        'Roaring China cymbal firing a depth-peaking flame crescent on Beat 3 of Bars 1 & 3 that burns enemies over time!',
      previewSteps: [4],
      previewBarLabel: 'B1 & B3',
      apply(game) {
        addCells(game.tracks.china, [[4, '1']], [0, 2]);
        game.audio.previewHit('china', 1.0);
      }
    });
  }

  if (!splash.unlocked && bonusesWon >= 1) {
    accentCards.push({
      id: 'unlock_splash',
      group: 'splash',
      priority: 9,
      weapon: 'splash',
      color: WEAPON_DEFS.splash.color,
      badge: 'NEW CYMBAL • BEAT GRENADE',
      title: 'Unlock Splash Grenade (2-& & 4-&)',
      subtitle: 'Lobbed 1 Beat Early Straight to Your Aim Reticle Depth!',
      description: 'Lobs an arcing grenade right to your aim depth with a countdown ring that explodes on the Splash beat!',
      previewSteps: [3, 7],
      apply(game) {
        addCells(game.tracks.splash, [
          [3, '1'],
          [7, '1']
        ]);
        game.audio.previewHit('splash', 1.0);
      }
    });
  }

  if (!midtom.unlocked && bonusesWon >= 1) {
    accentCards.push({
      id: 'unlock_midtom',
      group: 'midtom',
      priority: 9,
      weapon: 'midtom',
      color: WEAPON_DEFS.midtom.color,
      badge: 'NEW TOM • SPLITTING BOUNCE',
      title: 'Unlock Mid Tom (2-& & 4-&)',
      subtitle: 'Bouncy Mid-Tom Orb that SPLITS Into 2 Orbs on Bounce!',
      description: 'Ricochets off the first enemy and forks into two separate bouncing orbs tearing through swarms!',
      previewSteps: [3, 7],
      apply(game) {
        addCells(game.tracks.midtom, [
          [3, '1'],
          [7, '1']
        ]);
        game.audio.previewHit('midtom', 1.0);
      }
    });
  }

  if (!crash.unlocked && bonusesWon >= 1) {
    accentCards.push({
      id: 'unlock_crash',
      group: 'crash',
      priority: 8,
      weapon: 'crash',
      color: WEAPON_DEFS.crash.color,
      badge: 'BAR-1 & 3 FLAIR • MELEE CLEAVE',
      title: 'Unlock Crash Cleave (B1 & B3)',
      subtitle: 'Wide Golden Melee Slash on Beat 1 of Bars 1 & 3!',
      description: 'Crashes down across a huge golden melee arc at the top of Bars 1 and 3 — visible right on the 4-bar grid.',
      previewSteps: [0],
      previewBarLabel: 'B1 & B3',
      apply(game) {
        addCells(game.tracks.crash, [[0, '1']], [0, 2]);
        game.audio.previewHit('crash', 1.0);
      }
    });
  }

  if (hasSnare && !hasRim && bonusesWon >= 1) {
    accentCards.push({
      id: 'unlock_rim',
      group: 'rim',
      priority: 9,
      weapon: 'snare',
      color: '#7be8ff',
      badge: 'SNARE ARTICULATION • RIMSHOT ◆',
      title: 'Snare Rimshot Shrapnel (1-& & 3-&)',
      subtitle: 'Adds Rimshot Cracks (◆) on Your Snare Row → Tight Shrapnel Spray!',
      description:
        'Breaks your Snare shot into a tight, punchy cyan-white shrapnel burst on 1-& & 3-& — directly on the SNARE grid row!',
      previewSteps: [1, 5],
      previewCells: { 1: 'r', 5: 'r' },
      apply(game) {
        game.tracks.snare.rimUnlocked = true;
        addCells(game.tracks.snare, [
          [1, 'r'],
          [5, 'r']
        ]);
        game.audio.previewHit('rim', 1.0);
      }
    });
  }

  if (!hitom.unlocked && bonusesWon >= 2) {
    accentCards.push({
      id: 'unlock_hitom',
      group: 'hitom',
      priority: 8,
      weapon: 'hitom',
      color: WEAPON_DEFS.hitom.color,
      badge: 'NEW TOM • PINBALL RICOCHET',
      title: 'Unlock High Tom (3-&)',
      subtitle: 'Ultra-Fast Rack Tom • 7-Bounce Pinball Ricochet Orb',
      description: 'Zips at blazing speed across up to 7 enemies with crackling violet bounce arcs.',
      previewSteps: [5],
      apply(game) {
        addCells(game.tracks.hitom, [[5, '1']]);
        game.audio.previewHit('hitom', 1.0);
      }
    });
  }

  if (!lotom.unlocked && bonusesWon >= 2) {
    accentCards.push({
      id: 'unlock_lotom',
      group: 'lotom',
      priority: 8,
      weapon: 'lotom',
      color: WEAPON_DEFS.lotom.color,
      badge: 'NEW TOM • HEAVY PUSHBACK',
      title: 'Unlock Floor Tom (4-&)',
      subtitle: 'Slow Booming Cannonball • Massive Quake Shove on Every Bounce!',
      description: 'Slow, heavy floor-tom orb that sends crowds flying backward with shockwave shoves on every impact!',
      previewSteps: [7],
      apply(game) {
        addCells(game.tracks.lotom, [[7, '1']]);
        game.audio.previewHit('lotom', 1.0);
      }
    });
  }

  if (hasRim && !hasBar2RimFlair && bonusesWon >= 2) {
    accentCards.push({
      id: 'flair_bar2_rim',
      group: 'flair',
      priority: 8,
      weapon: 'snare',
      color: '#7be8ff',
      badge: 'BAR-2 FLAIR • RIMSHOT DOUBLET',
      title: 'Bar-2 Rimshot Flair (◆◆ on 3-&)',
      subtitle: 'Writes a 16th-Note Rimshot Shrapnel Doublet on Bar 2 Exclusively!',
      description: 'Upgrades your Snare Rimshot on Bar 2 with a razor-sharp double shrapnel spray — visible live on Bar 2!',
      previewSteps: [1, 5],
      previewCells: { 1: 'r', 5: 'r2' },
      previewBarLabel: 'BAR 2',
      apply(game) {
        setTrackCell(game.tracks.snare, 1, 'r', [1]);
        setTrackCell(game.tracks.snare, 5, 'r2', [1]);
        game.audio.previewHit('rim', 1.0);
      }
    });
  }

  if (splash.unlocked && !hasBar3SplashFlair && bonusesWon >= 2) {
    accentCards.push({
      id: 'flair_bar3_splash',
      group: 'flair',
      priority: 8,
      weapon: 'splash',
      color: WEAPON_DEFS.splash.color,
      badge: 'BAR-3 FLAIR • GRENADE BUILD',
      title: 'Bar-3 Splash Bomb Flair (Beat 4)',
      subtitle: 'Writes a Bar-3 Beat-4 Splash Grenade Leading Into Your Bar-4 Fill!',
      description: 'Automatically lobs a Splash Grenade on Bar-3 Beat 3 that detonates on Beat 4 right before Bar 4!',
      previewSteps: [6],
      previewBarLabel: 'BAR 3',
      apply(game) {
        setTrackCell(game.tracks.splash, 6, '1', [2]);
        game.audio.previewHit('splash', 1.0);
      }
    });
  }

  // ==================== STRICTLY PREREQUISITE-GATED BAR-4 FILLS ====================
  if (bonusesWon >= 1) {
    if (hasSnare && activeBar4Fill !== 'snare') {
      accentCards.push({
        id: 'fill_bar4_snare',
        group: 'fill',
        priority: activeBar4Fill === 'none' ? 8 : 5,
        weapon: 'snare',
        color: WEAPON_DEFS.snare.color,
        badge: 'BAR-4 FILL • 2× & TRIPLET ROLL',
        title: 'Bar-4 Crescendo Snare Roll',
        subtitle: 'Bar 4 (3-&: 2×, 4: 2×, 4-&: 3× Triplet!) • Visible on Grid',
        description: 'Writes a building doublet-to-triplet Snare roll onto Bar 4 launching straight into Bar 1!',
        previewSteps: [5, 6, 7],
        previewCells: { 5: '2', 6: '2', 7: '3' },
        previewBarLabel: 'BAR 4',
        apply(game) {
          game.applyBar4Fill('snare');
          game.audio.previewHit('snare', 1.0);
        }
      });
    }

    if (hasSnare && hasRim && activeBar4Fill !== 'flam') {
      accentCards.push({
        id: 'fill_bar4_flam',
        group: 'fill',
        priority: activeBar4Fill === 'none' ? 9 : 6,
        weapon: 'snare',
        color: '#7be8ff',
        badge: 'BAR-4 FILL • FLAM & RIM BREAK',
        title: 'Bar-4 Flam & Rimshot Break',
        subtitle: 'Requires Snare Rimshot • Flams (FL) + Rimshot Shrapnel (◆◆)!',
        description: 'Writes Snare Flams on Beats 3 & 4-& interlaced with Rimshot shrapnel bursts right on your Snare row on Bar 4!',
        previewSteps: [4, 5, 6, 7],
        previewCells: { 4: 'f', 5: 'r2', 6: 'r', 7: 'f' },
        previewBarLabel: 'BAR 4',
        apply(game) {
          game.applyBar4Fill('flam');
          game.audio.previewHit('rim', 1.0);
        }
      });
    }

    if (unlockedToms.length >= 2) {
      const is3Tom = unlockedToms.length === 3;
      const alreadyHasFull3Tom =
        activeBar4Fill === 'toms' &&
        is3Tom &&
        tracks.hitom.bars[3][4] === '2' &&
        tracks.midtom.bars[3][5] === '2' &&
        tracks.lotom.bars[3][7] === '3';

      if (!alreadyHasFull3Tom) {
        const tomNames = unlockedToms.map((id) => WEAPON_DEFS[id].shortName).join(' → ');
        accentCards.push({
          id: is3Tom ? 'fill_bar4_toms_3' : 'fill_bar4_toms_2',
          group: 'fill',
          priority: activeBar4Fill === 'none' ? 9 : 7,
          weapon: unlockedToms[0],
          color: WEAPON_DEFS[unlockedToms[0]].color,
          badge: is3Tom ? 'BAR-4 FILL • 3-TOM MASTER' : 'BAR-4 FILL • 2-TOM CASCADE',
          title: is3Tom ? 'Bar-4 3-Tom Master Cascade' : 'Bar-4 Tom Cascade Fill',
          subtitle: `Bar 4: ${tomNames} (2× Doublets → 3× Triplet Finale!)`,
          description: `Writes a descending ${is3Tom ? '3-tom' : '2-tom'} bounce roll directly onto Bar 4 using your unlocked Toms!`,
          previewSteps: [4, 5, 6, 7],
          previewCells: { 4: '2', 5: is3Tom ? '2' : '1', 6: is3Tom ? '1' : '2', 7: '3' },
          previewBarLabel: 'BAR 4',
          apply(game) {
            game.applyBar4Fill('toms');
            game.audio.previewHit(unlockedToms[0], 1.0);
          }
        });
      }
    }

    if (hihat.unlocked && china.unlocked && splash.unlocked && activeBar4Fill !== 'cymbal') {
      accentCards.push({
        id: 'fill_bar4_cymbal',
        group: 'fill',
        priority: activeBar4Fill === 'none' ? 9 : 7,
        weapon: 'china',
        color: WEAPON_DEFS.china.color,
        badge: 'BAR-4 FILL • CYMBAL FIREWORKS',
        title: 'Bar-4 Cymbal Fireworks Fill',
        subtitle: 'Requires Hat + China + Splash • Open ○ → Clamp ✕ + Flame → Bomb!',
        description:
          'Writes an Open Hi-Hat swell on 3, Pedal Clamp + China Flame Arc on 4, and Splash Bomb on 4-& onto Bar 4!',
        previewSteps: [4, 6, 7],
        previewCells: { 4: 'o', 6: 'p', 7: '1' },
        previewBarLabel: 'BAR 4',
        apply(game) {
          game.applyBar4Fill('cymbal');
          game.audio.previewHit('china', 1.0);
        }
      });
    }

    if (hasKick && hasSnare && activeBar4Fill !== 'double') {
      accentCards.push({
        id: 'fill_bar4_double',
        group: 'fill',
        priority: activeBar4Fill === 'none' ? 8 : 6,
        weapon: 'kick',
        color: WEAPON_DEFS.kick.color,
        badge: 'BAR-4 FILL • METAL GALLOP',
        title: 'Bar-4 Double-Bass Gallop',
        subtitle: `Bar 4: Kick 2× · 2× · 3× Triplet + Snare Flam${china.unlocked ? ' + China!' : '!'}`,
        description: 'Writes a thundering double-bass & triplet kick breakdown directly onto Bar 4!',
        previewSteps: [4, 5, 6, 7],
        previewCells: { 4: '2', 5: '2', 6: '3', 7: 'f' },
        previewBarLabel: 'BAR 4',
        apply(game) {
          game.applyBar4Fill('double');
          game.audio.previewHit('kick', 1.0);
        }
      });
    }

    if (hasKick && hasSnare && hasRim && unlockedToms.length >= 1 && activeBar4Fill !== 'linear') {
      accentCards.push({
        id: 'fill_bar4_linear',
        group: 'fill',
        priority: activeBar4Fill === 'none' ? 9 : 7,
        weapon: null,
        color: '#ff4fd8',
        badge: 'BAR-4 FILL • LINEAR GOSPEL CHOP',
        title: 'Bar-4 Linear Funk Chop',
        subtitle: 'Requires Kick + Snare Rimshot + Tom • Interlocking Zero-Overlap Chop!',
        description:
          'Writes a virtuoso linear fill across Kick, Ghost Snare, your unlocked Toms & Rimshot ◆◆ directly onto Bar 4!',
        previewSteps: [4, 5, 6, 7],
        previewCells: { 4: '1', 5: '2', 6: '1', 7: 'r2' },
        previewBarLabel: 'BAR 4',
        apply(game) {
          game.applyBar4Fill('linear');
          game.audio.previewHit(unlockedToms[0], 1.0);
        }
      });
    }
  }

  // ==================== STAGE 4: UNIVERSAL ENHANCERS ====================
  const enhancerCards: UpgradeCard[] = [];

  const bonusMap: Record<WeaponId, string> = {
    kick: '+16% rear wave reach & +20% rear pushback force (0 DMG utility).',
    snare: '+1 extra directed bolt, wider Ghost pulse, +1 Rimshot shrapnel pellet & +22% damage.',
    hihat: '+1 shrapnel pellet, wider Open ring & +30% Pedal Clamp burst.',
    ride: '+1 extra Frost crystal dart per fan & +24% damage.',
    crash: 'Wider golden melee cleave arc & +30% damage.',
    china: 'Wider traveling flame arc, hotter burn DPS & longer ignite duration.',
    splash: '+16% grenade blast radius & +28% AoE explosion damage.',
    hitom: '+2 extra rapid ricochet bounces & +25% damage.',
    midtom: '+1 extra bounce on split orbs & +26% damage.',
    lotom: '+16% quake bounce radius, +1 bounce & +28% damage.'
  };

  for (const id of shuffle(unlockedWeapons)) {
    const track = tracks[id];
    const def = WEAPON_DEFS[id];
    const nextLv = track.level + 1;
    enhancerCards.push({
      id: `level_${id}_${nextLv}`,
      group: 'power',
      weapon: id,
      color: def.color,
      badge: `OVERDRIVE LV.${nextLv}`,
      title: `Overdrive ${def.name}`,
      subtitle: `Level ${track.level} → ${nextLv} • Powers up all ${def.shortName} hits`,
      description: bonusMap[id],
      apply(game) {
        game.tracks[id].level += 1;
        game.audio.previewHit(id, 1.0);
      }
    });
  }

  if (bpm < 170) {
    enhancerCards.push({
      id: `tempo_${bpm}`,
      group: 'tempo',
      priority: 8,
      weapon: null,
      color: '#ff4fd8',
      badge: 'TEMPO UP',
      title: 'Tempo +10 BPM',
      subtitle: `${bpm} BPM → ${bpm + 10} BPM`,
      description:
        'Accelerates your entire custom groove without altering a single note — unlocks Punk, House, Techno & Breakbeat tempos!',
      apply(game) {
        game.setBpm(game.bpm + 10);
      }
    });
  }

  if (swing < 0.15) {
    enhancerCards.push({
      id: 'groove_pocket_swing',
      group: 'swing',
      priority: 8,
      weapon: null,
      color: '#00e5ff',
      badge: 'FEEL SHIFT • POCKET',
      title: 'Groove Pocket (28% Swing)',
      subtitle: 'Gently Swings "&" Offbeats — Keeps Every Note!',
      description: 'Bends your offbeats late for Funk, Boom-Bap, and Neo-Soul pocket grooves.',
      apply(game) {
        game.setSwingAmount(0.28);
      }
    });
    enhancerCards.push({
      id: 'groove_full_swing',
      group: 'swing',
      priority: 8,
      weapon: null,
      color: '#ffe047',
      badge: 'FEEL SHIFT • JAZZ SWING',
      title: 'Full Triplet Swing (62%)',
      subtitle: 'Classic Jazz & Blues Shuffle — Keeps Every Note!',
      description: 'Transforms your exact custom beat into bouncy triplet swing (+24% offbeat damage)!',
      apply(game) {
        game.setSwingAmount(0.62);
      }
    });
  } else if (swing < 0.5) {
    enhancerCards.push({
      id: 'groove_deep_swing',
      group: 'swing',
      priority: 8,
      weapon: null,
      color: '#ffe047',
      badge: 'FEEL SHIFT • FULL SWING',
      title: 'Deepen to Full Swing (62%)',
      subtitle: 'Pushes Groove Pocket into Full Jazz / Blues Swing!',
      description: 'Keeps every note intact while bending offbeats into full triplet swing (+24% offbeat damage).',
      apply(game) {
        game.setSwingAmount(0.62);
      }
    });
  }

  if (unlockedWeapons.length > 0) {
    const id = unlockedWeapons[Math.floor(Math.random() * unlockedWeapons.length)];
    const def = WEAPON_DEFS[id];
    enhancerCards.push({
      id: `sculpt_${id}`,
      group: 'freestyle',
      priority: 7,
      weapon: id,
      color: def.color,
      badge: 'SCULPT BEAT',
      title: `Sculpt ${def.shortName} Grid`,
      subtitle: def.quadState
        ? 'Cycle ANY beat (Off → · → ·· → ○ → ✕) on 1 & 2 & 3 & 4 &'
        : id === 'snare'
          ? 'Cycle ANY beat (Off → 1× → Rim ◆ → Ghost g → 2× → 3×)'
          : 'Toggle or Ratchet ANY beat (Off → 1× → 2× → 3× → Off)',
      description: `Add, double, triplet, or clear a ${def.name} step to craft exact Discography grooves!`,
      requiresStepPick: true,
      allowToggleAny: true,
      applyAtStep(game, stepIndex) {
        const t = game.tracks[id];
        const cur = t.bars[0][stepIndex];
        if (def.quadState) {
          const cycle: CellValue[] = [null, 'c', 'c2', 'o', 'p'];
          const next = cycle[(cycle.indexOf(cur) + 1) % cycle.length];
          setTrackCell(t, stepIndex, next, ALL_BARS);
          if (next === 'c' || next === 'c2') game.audio.previewHit(id, 0.9, 'closed');
          else if (next === 'o') game.audio.previewHit(id, 1.0, 'open');
          else if (next === 'p') game.audio.previewHit(id, 1.0, 'pedal');
        } else if (id === 'snare') {
          const cycle: CellValue[] = [null, '1', 'r', 'g', '2', '3'];
          const idx = cycle.indexOf(cur);
          const next = idx === -1 ? null : cycle[(idx + 1) % cycle.length];
          if (next === 'r') t.rimUnlocked = true;
          setTrackCell(t, stepIndex, next, ALL_BARS);
          if (next === 'r') game.audio.previewHit('rim', 1.0);
          else if (next === 'g') game.audio.previewHit('snare', 0.5);
          else if (next) game.audio.previewHit('snare', 0.95);
        } else if (id === 'ride') {
          const cycle: CellValue[] = [null, '1', 'b', '2', '3'];
          const idx = cycle.indexOf(cur);
          const next = idx === -1 ? null : cycle[(idx + 1) % cycle.length];
          setTrackCell(t, stepIndex, next, ALL_BARS);
          if (next === 'b') game.audio.previewHit('ride', 1.0, 'bell');
          else if (next) game.audio.previewHit('ride', 0.95);
        } else {
          const cycle: CellValue[] = [null, '1', '2', '3'];
          const idx = cycle.indexOf(cur);
          const next = idx === -1 ? null : cycle[(idx + 1) % cycle.length];
          setTrackCell(t, stepIndex, next, ALL_BARS);
          if (next) game.audio.previewHit(id, 0.95);
        }
      }
    });
  }

  if (player.hp < player.maxHp * 0.72) {
    enhancerCards.push({
      id: 'heal_boost',
      group: 'heal',
      weapon: null,
      color: '#52ff8a',
      badge: 'RECOVERY',
      title: 'Catch Your Breath',
      subtitle: 'Restore +45 HP & +15 Max HP',
      description: 'Repairs your shields and boosts movement speed slightly.',
      apply(game) {
        game.player.maxHp += 15;
        game.player.hp = Math.min(game.player.maxHp, game.player.hp + 45);
        game.player.speed = Math.min(300, game.player.speed + 10);
      }
    });
  }

  // ==================== SMART 3-CARD SELECTION ====================
  const allCards = [...foundationCards, ...evolutionCards, ...accentCards, ...enhancerCards];
  const category = state.bonusCategory ?? null;

  if (category) {
    const matchesCategory = (c: UpgradeCard): boolean => {
      if (category === 'kick') return c.weapon === 'kick';
      if (category === 'snare') return c.weapon === 'snare';
      if (category === 'hihat') return c.weapon === 'hihat';
      if (category === 'cymbals') return c.weapon !== null && ['ride', 'china', 'crash', 'splash'].includes(c.weapon);
      if (category === 'toms') return c.weapon !== null && ['hitom', 'midtom', 'lotom'].includes(c.weapon);
      if (category === 'groove')
        return ['tempo', 'swing', 'freestyle', 'heal', 'feel'].includes(c.group) || (c.group === 'fill' && !c.weapon);
      return false;
    };

    const matching = shuffle(allCards.filter(matchesCategory)).sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
    const selected: UpgradeCard[] = [];
    for (const c of matching) {
      if (selected.length >= 3) break;
      if (!selected.includes(c)) selected.push(c);
    }

    for (const c of shuffle([...enhancerCards, ...allCards])) {
      if (selected.length >= 3) break;
      if (!selected.includes(c)) selected.push(c);
    }
    return selected;
  }

  const selected: UpgradeCard[] = [];
  const usedGroups = new Set<string>();

  const pickOneFrom = (list: UpgradeCard[]): boolean => {
    const candidates = shuffle(list).sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
    for (const c of candidates) {
      if (!usedGroups.has(c.group) && !selected.includes(c)) {
        selected.push(c);
        usedGroups.add(c.group);
        return true;
      }
    }
    return false;
  };

  if (bonusesWon <= 2) {
    pickOneFrom(foundationCards.filter((c) => c.group === 'snare'));
    pickOneFrom(foundationCards.filter((c) => c.group === 'kick'));
    pickOneFrom(foundationCards.filter((c) => c.group === 'timekeeper'));
    if (selected.length < 3) pickOneFrom(evolutionCards);
    if (selected.length < 3) pickOneFrom(accentCards);
    if (selected.length < 3) pickOneFrom(foundationCards);
  } else {
    pickOneFrom(evolutionCards);
    pickOneFrom([...accentCards, ...foundationCards]);
    pickOneFrom(enhancerCards);
  }

  const fallbackAll = shuffle([...evolutionCards, ...accentCards, ...foundationCards, ...enhancerCards]);
  for (const c of fallbackAll) {
    if (selected.length >= 3) break;
    if (!selected.includes(c)) {
      selected.push(c);
    }
  }

  return selected;
}
