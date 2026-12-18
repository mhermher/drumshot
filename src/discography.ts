// 27-Groove Autodetectable Discography — 100% Data-Driven Directly From track.bars[0..3][0..7]!

import type {
  CellValue,
  GrooveCategoryDef,
  GrooveDefinition,
  GrooveState,
  TrackState
} from './types';
import { WEAPON_ORDER, isCellActive, isRideBellCell, isRimCell } from './weapons';

const STORAGE_KEY = 'beatSurvivor_discography_v1';

export const GROOVE_CATEGORIES: readonly GrooveCategoryDef[] = [
  { id: 'rock', label: 'Rock & Metal', color: '#ff5a36' },
  { id: 'funk', label: 'Funk & Soul', color: '#00e5ff' },
  { id: 'club', label: 'Club & Electronic', color: '#ff4fd8' },
  { id: 'jazz', label: 'Jazz & Blues', color: '#ffe047' },
  { id: 'hiphop', label: 'Hip-Hop, Reggae & Latin', color: '#3dff9e' },
  { id: 'master', label: 'Master Kit Feats', color: '#c06cff' }
];

function flattenTrackAnyBar(track: TrackState | undefined): CellValue[] {
  const out: CellValue[] = new Array<CellValue>(8).fill(null);
  if (!track || !track.unlocked) return out;
  for (let b = 0; b < 4; b++) {
    for (let s = 0; s < 8; s++) {
      if (isCellActive(track.bars[b][s]) && !out[s]) {
        out[s] = track.bars[b][s];
      }
    }
  }
  return out;
}

function trackHasValue(
  track: TrackState | undefined,
  predicate: (v: CellValue, bar: number, step: number) => boolean
): boolean {
  if (!track || !track.unlocked) return false;
  for (let b = 0; b < 4; b++) {
    for (let s = 0; s < 8; s++) {
      if (predicate(track.bars[b][s], b, s)) return true;
    }
  }
  return false;
}

function helpers(state: GrooveState) {
  const { tracks, swing = 0, bpm = 112 } = state;
  const k = tracks.kick.unlocked ? tracks.kick.bars[0] : [];
  const s = tracks.snare.unlocked ? tracks.snare.bars[0] : [];
  const h = tracks.hihat.unlocked ? tracks.hihat.bars[0] : [];
  const r = tracks.ride.unlocked ? tracks.ride.bars[0] : [];
  const snareAny = flattenTrackAnyBar(tracks.snare);

  const hasBackbeat = isCellActive(s[2]) && isCellActive(s[6]);
  const hasHalfTime = isCellActive(s[4]) && !isCellActive(s[2]) && !isCellActive(s[6]);
  const hasFourFloor = isCellActive(k[0]) && isCellActive(k[2]) && isCellActive(k[4]) && isCellActive(k[6]);
  const hasSyncKick = isCellActive(k[1]) || isCellActive(k[3]) || isCellActive(k[5]) || isCellActive(k[7]);
  const hasEighthHats =
    isCellActive(h[0]) &&
    isCellActive(h[1]) &&
    isCellActive(h[2]) &&
    isCellActive(h[3]) &&
    isCellActive(h[4]) &&
    isCellActive(h[5]) &&
    isCellActive(h[6]) &&
    isCellActive(h[7]);
  const hasOffbeatOpenHats = h[1] === 'o' || h[3] === 'o' || h[5] === 'o' || h[7] === 'o';
  const hasPedalHats = trackHasValue(tracks.hihat, (v) => v === 'p');
  const hasClosedHats = trackHasValue(tracks.hihat, (v) => v === 'c' || v === 'c2');
  const hasOpenHats = trackHasValue(tracks.hihat, (v) => v === 'o');
  const hasRideSpang =
    isCellActive(r[0]) &&
    isCellActive(r[2]) &&
    isCellActive(r[3]) &&
    isCellActive(r[4]) &&
    isCellActive(r[6]) &&
    isCellActive(r[7]);
  const hasAnyHat = trackHasValue(tracks.hihat, (v) => isCellActive(v));
  const hasAnyRide = trackHasValue(tracks.ride, (v) => isCellActive(v));
  const hasRideBell = trackHasValue(tracks.ride, (v) => isRideBellCell(v));
  const hasRideBow = trackHasValue(tracks.ride, (v) => isCellActive(v) && !isRideBellCell(v));
  const hasOffbeatRideBell = trackHasValue(tracks.ride, (v, _b, step) => isRideBellCell(v) && step % 2 === 1);
  const hasAnyRim = trackHasValue(tracks.snare, (v) => isRimCell(v));
  const hasGhostSnares = trackHasValue(tracks.snare, (v) => v === 'g' || v === '1g');
  const hasDoubleKick = trackHasValue(tracks.kick, (v) => v === '2' || v === '3');

  const hasBar4Fill = WEAPON_ORDER.some((id) => {
    const t = tracks[id];
    if (!t.unlocked) return false;
    for (let st = 4; st < 8; st++) {
      if (isCellActive(t.bars[3][st]) && t.bars[3][st] !== t.bars[0][st]) return true;
    }
    return false;
  });

  const hasBar4TomFill = (['hitom', 'midtom', 'lotom'] as const).some((id) => {
    const t = tracks[id];
    if (!t.unlocked) return false;
    for (let st = 4; st < 8; st++) {
      if (isCellActive(t.bars[3][st]) && t.bars[3][st] !== t.bars[0][st]) return true;
    }
    return false;
  });

  let uniqueBarsCount = 0;
  for (let b = 0; b < 4; b++) {
    let hasUnique = false;
    for (const id of WEAPON_ORDER) {
      const t = tracks[id];
      if (!t.unlocked) continue;
      for (let st = 0; st < 8; st++) {
        const v = t.bars[b][st];
        if (!isCellActive(v)) continue;
        let allSame = true;
        for (let ob = 0; ob < 4; ob++) {
          if (t.bars[ob][st] !== v) {
            allSame = false;
            break;
          }
        }
        if (!allSame) {
          hasUnique = true;
          break;
        }
      }
      if (hasUnique) break;
    }
    if (hasUnique) uniqueBarsCount++;
  }

  return {
    tracks,
    swing,
    bpm,
    k,
    s,
    h,
    r,
    snareAny,
    hasBackbeat,
    hasHalfTime,
    hasFourFloor,
    hasSyncKick,
    hasEighthHats,
    hasOffbeatOpenHats,
    hasPedalHats,
    hasClosedHats,
    hasOpenHats,
    hasRideSpang,
    hasAnyHat,
    hasAnyRide,
    hasRideBell,
    hasRideBow,
    hasOffbeatRideBell,
    hasAnyRim,
    hasGhostSnares,
    hasDoubleKick,
    hasBar4Fill,
    hasBar4TomFill,
    uniqueBarsCount
  };
}

export const DISCOGRAPHY: readonly GrooveDefinition[] = [
  // ==================== ROCK & METAL ====================
  {
    id: 'backbeat_basics',
    category: 'rock',
    name: 'Backbeat Basics',
    theme: 'rock',
    priority: 10,
    recipe: 'Kick on 1 & 3 + Snare on 2 & 4',
    check: (st) => {
      const x = helpers(st);
      return x.hasBackbeat && isCellActive(x.k[0]) && isCellActive(x.k[4]);
    }
  },
  {
    id: 'rock_and_roll',
    category: 'rock',
    name: 'Rock & Roll',
    theme: 'rock',
    priority: 30,
    recipe: 'Kick on 1, 3, 3-& + Snare on 2 & 4 + Hi-Hat (straight)',
    check: (st) => {
      const x = helpers(st);
      return (
        x.swing < 0.2 &&
        x.hasBackbeat &&
        isCellActive(x.k[0]) &&
        isCellActive(x.k[4]) &&
        isCellActive(x.k[5]) &&
        x.hasAnyHat
      );
    }
  },
  {
    id: 'punk_rock',
    category: 'rock',
    name: 'Punk Rock',
    theme: 'rock',
    priority: 45,
    recipe: 'Snare on 2 & 4 + 8th Hi-Hats + 132+ BPM',
    check: (st) => {
      const x = helpers(st);
      return x.swing < 0.2 && x.hasBackbeat && x.hasEighthHats && x.bpm >= 132;
    }
  },
  {
    id: 'double_bass_metal',
    category: 'rock',
    name: 'Double-Bass Metal',
    theme: 'rock',
    priority: 60,
    recipe: 'Kick Doublet (2×) + China Flame Arc + 124+ BPM',
    check: (st) => {
      const x = helpers(st);
      return x.hasDoubleKick && x.tracks.china.unlocked && x.bpm >= 124;
    }
  },
  {
    id: 'rock_bell_chorus',
    category: 'rock',
    name: 'Rock Bell Chorus',
    theme: 'rock',
    priority: 52,
    recipe: 'Ride Bell (▲) on Beats 1 & 3 + Snare on 2 & 4 + Kick',
    check: (st) => {
      const x = helpers(st);
      return x.hasBackbeat && x.tracks.kick.unlocked && isRideBellCell(x.r[0]) && isRideBellCell(x.r[4]);
    }
  },
  {
    id: 'power_ballad',
    category: 'rock',
    name: 'Arena Power Ballad',
    theme: 'rock',
    priority: 40,
    recipe: 'Half-Time Snare (3) + Crash Cleave + Floor Tom',
    check: (st) => {
      const x = helpers(st);
      return x.hasHalfTime && x.tracks.crash.unlocked && x.tracks.lotom.unlocked;
    }
  },

  // ==================== FUNK & SOUL ====================
  {
    id: 'motown_stomp',
    category: 'funk',
    name: 'Motown Stomp',
    theme: 'funk',
    priority: 35,
    recipe: 'Kick on 1, 2, 3, 4 + Snare on 2 & 4 + Closed Hi-Hats',
    check: (st) => {
      const x = helpers(st);
      return x.hasFourFloor && x.hasBackbeat && x.hasClosedHats && !x.hasOffbeatOpenHats;
    }
  },
  {
    id: 'funk_ghost_pocket',
    category: 'funk',
    name: 'Funk Ghost Pocket',
    theme: 'funk',
    priority: 48,
    recipe: 'Ghost Snares (g) + Syncopated Kick (&) + Snare 2 & 4',
    check: (st) => {
      const x = helpers(st);
      return x.hasGhostSnares && x.hasSyncKick && x.hasBackbeat;
    }
  },
  {
    id: 'james_brown_bark',
    category: 'funk',
    name: 'James Brown Bark',
    theme: 'funk',
    priority: 55,
    recipe: 'Ghost Snares + Open Hi-Hat (○) choked by Closed/Pedal Hat',
    check: (st) => {
      const x = helpers(st);
      return x.hasGhostSnares && x.hasOpenHats && (x.hasClosedHats || x.hasPedalHats);
    }
  },
  {
    id: 'neo_soul_pocket',
    category: 'funk',
    name: 'Neo-Soul Drunk Pocket',
    theme: 'funk',
    priority: 52,
    recipe: 'Pocket Swing (20–45%) + Syncopated Kick + Snare Rimshot (◆)',
    check: (st) => {
      const x = helpers(st);
      return x.swing >= 0.2 && x.swing <= 0.45 && x.hasSyncKick && x.hasAnyRim;
    }
  },

  // ==================== CLUB & ELECTRONIC ====================
  {
    id: 'chicago_house',
    category: 'club',
    name: 'Chicago House',
    theme: 'funk',
    priority: 46,
    recipe: 'Four-on-the-Floor Kick + Offbeat Open Hi-Hats (&) + 118+ BPM',
    check: (st) => {
      const x = helpers(st);
      return x.hasFourFloor && x.hasOffbeatOpenHats && x.bpm >= 118;
    }
  },
  {
    id: 'disco_choke',
    category: 'club',
    name: 'Disco Choke',
    theme: 'funk',
    priority: 56,
    recipe: 'Kick 1–4 + Snare 2 & 4 + Open (&) Hats + Pedal Clamps (✕)',
    check: (st) => {
      const x = helpers(st);
      return x.hasFourFloor && x.hasBackbeat && x.hasOffbeatOpenHats && x.hasPedalHats;
    }
  },
  {
    id: 'techno_rumble',
    category: 'club',
    name: 'Techno Rumble',
    theme: 'funk',
    priority: 44,
    recipe: 'Four-on-the-Floor Kick + Ride or Rimshot + 126+ BPM (no 2 & 4 Snare)',
    check: (st) => {
      const x = helpers(st);
      return x.hasFourFloor && !x.hasBackbeat && (x.hasAnyRide || x.hasAnyRim) && x.bpm >= 126;
    }
  },
  {
    id: 'amen_breakbeat',
    category: 'club',
    name: 'Amen Breakbeat',
    theme: 'rock',
    priority: 58,
    recipe: 'Syncopated Kick + Snare 2 & 4 + Ghost Snares + 132+ BPM',
    check: (st) => {
      const x = helpers(st);
      return x.hasSyncKick && x.hasBackbeat && x.hasGhostSnares && x.bpm >= 132;
    }
  },

  // ==================== JAZZ & BLUES ====================
  {
    id: 'jazz_spang_a_lang',
    category: 'jazz',
    name: 'Jazz Spang-a-Lang',
    theme: 'swing',
    priority: 62,
    recipe: 'Full Swing (45%+) + Ride (1, 2, 2-&, 3, 4, 4-&) + Pedal Hat (✕)',
    check: (st) => {
      const x = helpers(st);
      return x.swing >= 0.45 && x.hasRideSpang && x.hasPedalHats;
    }
  },
  {
    id: 'blues_shuffle',
    category: 'jazz',
    name: 'Chicago Blues Shuffle',
    theme: 'swing',
    priority: 42,
    recipe: 'Full Swing (45%+) + Kick 1 & 3 + Snare 2 & 4 + Hi-Hat',
    check: (st) => {
      const x = helpers(st);
      return x.swing >= 0.45 && isCellActive(x.k[0]) && isCellActive(x.k[4]) && x.hasBackbeat && x.hasAnyHat;
    }
  },
  {
    id: 'big_band_shout',
    category: 'jazz',
    name: 'Big Band Shout',
    theme: 'swing',
    priority: 54,
    recipe: 'Full Swing (45%+) + Crash Cleave + Bar-4 Tom Fill',
    check: (st) => {
      const x = helpers(st);
      return x.swing >= 0.45 && x.tracks.crash.unlocked && x.hasBar4TomFill;
    }
  },

  // ==================== HIP-HOP, REGGAE & LATIN ====================
  {
    id: 'boom_bap',
    category: 'hiphop',
    name: '90s Boom-Bap',
    theme: 'swing',
    priority: 50,
    recipe: 'Syncopated Kick (2-& or 3-&) + Pocket Swing (20%+) + Snare (2&4 or 3)',
    check: (st) => {
      const x = helpers(st);
      return x.swing >= 0.2 && (isCellActive(x.k[3]) || isCellActive(x.k[5])) && (x.hasBackbeat || x.hasHalfTime);
    }
  },
  {
    id: 'modern_trap',
    category: 'hiphop',
    name: 'Half-Time Trap',
    theme: 'funk',
    priority: 50,
    recipe: 'Half-Time Snare (3) + Full 8th/16th Hi-Hats + Splash or Rimshot',
    check: (st) => {
      const x = helpers(st);
      return x.hasHalfTime && x.hasEighthHats && (x.tracks.splash.unlocked || x.hasAnyRim);
    }
  },
  {
    id: 'reggae_one_drop',
    category: 'hiphop',
    name: 'Reggae One-Drop',
    theme: 'swing',
    priority: 64,
    recipe: 'Beat-1 Kick EMPTY + Kick AND Snare/Rimshot landing on Beat 3!',
    check: (st) => {
      const x = helpers(st);
      return (
        x.tracks.kick.unlocked &&
        !isCellActive(x.k[0]) &&
        isCellActive(x.k[4]) &&
        (isCellActive(x.snareAny[4]) || isCellActive(x.s[4]))
      );
    }
  },
  {
    id: 'dembow_reggaeton',
    category: 'hiphop',
    name: 'Dembow / Reggaeton',
    theme: 'rock',
    priority: 62,
    recipe: 'Kick 1, 2, 3, 4 + Snare/Rimshot on "2-&" and Beat 4!',
    check: (st) => {
      const x = helpers(st);
      const hasDembowHit = isCellActive(x.snareAny[3]) && isCellActive(x.snareAny[6]);
      return x.hasFourFloor && hasDembowHit;
    }
  },

  {
    id: 'songo_latin_bell',
    category: 'hiphop',
    name: 'Songo / Latin Bell',
    theme: 'funk',
    priority: 63,
    recipe: 'Syncopated Ride Bell (▲ on 2-& or 4-&) + Syncopated Kick or Snare Rimshot (◆)',
    check: (st) => {
      const x = helpers(st);
      return x.hasOffbeatRideBell && (x.hasSyncKick || x.hasAnyRim);
    }
  },

  // ==================== MASTER KIT FEATS ====================
  {
    id: 'ride_bow_bell_master',
    category: 'master',
    name: 'Ride Virtuoso (Bow & Bell)',
    theme: 'swing',
    priority: 58,
    recipe: 'Both Ride Bow (wide fan) AND Ride Bell (▲ tight focus) active together!',
    check: (st) => {
      const x = helpers(st);
      return x.hasRideBow && x.hasRideBell;
    }
  },
  {
    id: 'open_choke_master',
    category: 'master',
    name: 'Hi-Hat Virtuoso',
    theme: 'funk',
    priority: 57,
    recipe: 'Closed (·), Open (○), AND Pedal Clamp (✕) all active in one bar',
    check: (st) => {
      const x = helpers(st);
      return x.hasClosedHats && x.hasOpenHats && x.hasPedalHats;
    }
  },
  {
    id: 'elemental_groove',
    category: 'master',
    name: 'Elemental Groove',
    theme: 'rock',
    priority: 65,
    recipe: 'Frost Ride + China Flame Arc + Snare Rimshot (◆) all active together!',
    check: (st) => {
      const x = helpers(st);
      return x.tracks.ride.unlocked && x.tracks.china.unlocked && x.hasAnyRim;
    }
  },
  {
    id: 'three_tom_thunder',
    category: 'master',
    name: '3-Tom Thunder',
    theme: 'rock',
    priority: 60,
    recipe: 'High Tom + Mid Tom + Floor Tom all unlocked together',
    check: (st) => {
      const x = helpers(st);
      return x.tracks.hitom.unlocked && x.tracks.midtom.unlocked && x.tracks.lotom.unlocked;
    }
  },
  {
    id: 'master_of_phrasing',
    category: 'master',
    name: 'Master of Phrasing',
    theme: 'swing',
    priority: 70,
    recipe: 'Unique bar-specific flairs or fills written across 3+ different bars (B1–B4)!',
    check: (st) => {
      const x = helpers(st);
      return x.uniqueBarsCount >= 3 && x.hasBar4Fill;
    }
  }
];

export function loadDiscoveredGrooves(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    const arr: unknown = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

export function saveDiscoveredGrooves(set: Set<string>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...set]));
  } catch {
    // Ignore storage errors
  }
}

export function evaluateGrooves(state: GrooveState): GrooveDefinition[] {
  const matched: GrooveDefinition[] = [];
  for (const g of DISCOGRAPHY) {
    if (g.check(state)) {
      matched.push(g);
    }
  }
  matched.sort((a, b) => b.priority - a.priority);
  return matched;
}
