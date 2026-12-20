// DrumShot — Rarity-Tiered Musical Tech Tree (White < Green < Blue < Purple < Gold)
// 3-Roll Starter Beat Draft + Gradual Rhythm Scaling + Dedicated Damage Upgrades + Gated Fills!

import { BARS_PER_PHRASE, STEPS_PER_BAR } from './audio';
import type {
  Bar4FillId,
  CellValue,
  RarityId,
  TrackMap,
  TrackState,
  UpgradeCard,
  UpgradeContext,
  WeaponId
} from './types';
import {
  RARITY_TIERS,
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

function makeCard(
  rarity: RarityId,
  card: Omit<UpgradeCard, 'rarity' | 'color' | 'badge'> & { badge: string }
): UpgradeCard {
  const tier = RARITY_TIERS[rarity];
  return {
    ...card,
    rarity,
    color: tier.color,
    badge: `${tier.label} • ${card.badge}`
  };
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

// ==================== 3-ROLL STARTER BEAT DRAFT ====================
// Lets the player build a low-level 3-element starter kit before Wave 1 starts!
export function generateStarterDraftChoices(tracks: TrackMap, rollIndex: number): UpgradeCard[] {
  if (rollIndex === 0) {
    // Roll 1: Pick your primary low-level damage voice (all balanced for early orbiter & wave power!)
    return [
      makeCard('common', {
        id: 'starter_snare_2_4',
        group: 'starter_1',
        weapon: 'snare',
        badge: 'STARTER 1/3 • SNARE',
        title: 'Snare Backbeat (Beats 2 & 4)',
        subtitle: 'Piercing Directed Snare Bolts on Beats 2 & 4',
        description: 'Classic 2-and-4 piercing snare bolts slicing cleanly through crowds down your aim line.',
        previewSteps: [2, 6],
        apply(game) {
          addCells(game.tracks.snare, [
            [2, '1'],
            [6, '1']
          ]);
        }
      }),
      makeCard('common', {
        id: 'starter_snare_3',
        group: 'starter_1',
        weapon: 'snare',
        badge: 'STARTER 1/3 • HALF-TIME',
        title: 'Half-Time Snare (Beat 3)',
        subtitle: 'Heavy Piercing Snare Cannon on Beat 3 (+55% DMG)',
        description: 'Opens Boom-Bap, Trap & Breakdown grooves with one massive high-damage Beat-3 snare bolt.',
        previewSteps: [4],
        apply(game) {
          addCells(game.tracks.snare, [[4, '1']]);
          game.tracks.snare.damageBonus += 0.55;
        }
      }),
      makeCard('common', {
        id: 'starter_ride_bow',
        group: 'starter_1',
        weapon: 'ride',
        badge: 'STARTER 1/3 • RIDE BOW',
        title: 'Frost Ride Bow (Beats 1 & 3)',
        subtitle: 'Wide Icy Crystal Fans that Chill & Slow Waves',
        description: 'Starts with frosty Ride Bow fans on 1 & 3 — tap on beat for +25% bonus damage!',
        previewSteps: [0, 4],
        apply(game) {
          addCells(game.tracks.ride, [
            [0, '1'],
            [4, '1']
          ]);
        }
      })
    ];
  }

  if (rollIndex === 1) {
    // Roll 2: Pick your low-level rhythm partner (Kick, Closed Hat, or Snare complement)
    const pool: UpgradeCard[] = [
      makeCard('common', {
        id: 'starter_kick_1',
        group: 'starter_2',
        weapon: 'kick',
        badge: 'STARTER 2/3 • BASS KICK',
        title: 'Bass Kick Pulse (Beat 1)',
        subtitle: 'Energy-Budget 300° Rear Pushback Cushion on Beat 1',
        description: 'Concentrates full knockback energy on a lone flanker, or divides it evenly across crowds.',
        previewSteps: [0],
        apply(game) {
          addCells(game.tracks.kick, [[0, '1']]);
        }
      }),
      makeCard('common', {
        id: 'starter_hat_closed',
        group: 'starter_2',
        weapon: 'hihat',
        badge: 'STARTER 2/3 • CLOSED HAT',
        title: 'Closed Hi-Hat Ring (Beats 1 & 3)',
        subtitle: 'Crisp Inner-Ring Damage Pulse at Diameter d',
        description: 'Short-range glowing ring pulse at d — ready to evolve into 0→2d Open & d→2d Pedal hats.',
        previewSteps: [0, 4],
        apply(game) {
          addCells(game.tracks.hihat, [
            [0, 'c'],
            [4, 'c']
          ]);
        }
      })
    ];

    if (tracks.snare.unlocked) {
      const hasBoth24 = isCellActive(tracks.snare.bars[0][2]) && isCellActive(tracks.snare.bars[0][6]);
      if (hasBoth24) {
        pool.push(
          makeCard('common', {
            id: 'starter_snare_ghosts',
            group: 'starter_2',
            weapon: 'snare',
            badge: 'STARTER 2/3 • GHOST SNARE',
            title: 'Snare Ghost Pocket (2-& & 4-&)',
            subtitle: 'Wide Soft Piercing Ghost Orbs on Offbeats',
            description: 'Layers funky offbeat Ghost orbs between your 2-and-4 snare backbeats.',
            previewSteps: [3, 7],
            previewCells: { 3: 'g', 7: 'g' },
            apply(game) {
              addCells(game.tracks.snare, [
                [3, 'g'],
                [7, 'g']
              ]);
            }
          })
        );
      } else {
        pool.push(
          makeCard('common', {
            id: 'starter_snare_partner',
            group: 'starter_2',
            weapon: 'snare',
            badge: 'STARTER 2/3 • SNARE',
            title: 'Snare Offbeat Ghost (4-&)',
            subtitle: 'Adds a Wide Ghost Pulse + +15% Snare DMG',
            description: 'Complements your Half-Time Beat-3 Snare with a funky turnaround ghost pulse.',
            previewSteps: [7],
            previewCells: { 7: 'g' },
            apply(game) {
              addCells(game.tracks.snare, [[7, 'g']]);
              game.tracks.snare.damageBonus += 0.15;
            }
          })
        );
      }
    } else {
      pool.push(
        makeCard('common', {
          id: 'starter_snare_unlock_2',
          group: 'starter_2',
          weapon: 'snare',
          badge: 'STARTER 2/3 • SNARE',
          title: 'Snare Shot (Beat 2)',
          subtitle: 'Piercing Directed Snare Bolt on Beat 2',
          description: 'Adds a crisp directed snare shot alongside your Ride Bow foundation.',
          previewSteps: [2],
          apply(game) {
            addCells(game.tracks.snare, [[2, '1']]);
          }
        })
      );
    }

    return pool;
  }

  // Roll 3: Pick a 3rd distinct low-level flavor element (1-bar or 1-step accent!)
  const flavorPool: UpgradeCard[] = [];

  if (!tracks.hihat.unlocked) {
    flavorPool.push(
      makeCard('uncommon', {
        id: 'starter_hat_open_1',
        group: 'starter_3',
        weapon: 'hihat',
        badge: 'STARTER 3/3 • OPEN HAT',
        title: 'Open Hi-Hat Accent (4-&)',
        subtitle: 'Light 360° Diffuse Shrapnel (0 → 2d) on "4-&"',
        description: 'Gentle diffuse shrapnel burst out to 2d right before Beat 1.',
        previewSteps: [7],
        previewCells: { 7: 'o' },
        apply(game) {
          addCells(game.tracks.hihat, [[7, 'o']]);
        }
      })
    );
  }

  if (!tracks.crash.unlocked) {
    flavorPool.push(
      makeCard('uncommon', {
        id: 'starter_crash_b1',
        group: 'starter_3',
        weapon: 'crash',
        badge: 'STARTER 3/3 • CRASH CYMBAL',
        title: 'Crash Cleave (Bar-1 Beat 1)',
        subtitle: 'Tap On Beat to Stretch Arc Depth + +25% Bonus DMG!',
        description: 'Sweeping melee cleave on Bar 1 downbeat — closer taps hit wider & harder, farther taps stretch longer!',
        previewSteps: [0],
        previewBarLabel: 'BAR 1',
        apply(game) {
          addCells(game.tracks.crash, [[0, '1']], [0]);
        }
      })
    );
  }

  if (!tracks.china.unlocked) {
    flavorPool.push(
      makeCard('uncommon', {
        id: 'starter_china_b1',
        group: 'starter_3',
        weapon: 'china',
        badge: 'STARTER 3/3 • CHINA FLAME',
        title: 'China Flame Arc (Bar-1 Beat 3)',
        subtitle: 'Tap On Beat to Place Flame Peak + +25% Bonus DMG!',
        description: 'Traveling Burn DoT flame arc on Bar 1 Beat 3 — tap on beat to peak right on top of a pack!',
        previewSteps: [4],
        previewBarLabel: 'BAR 1',
        apply(game) {
          addCells(game.tracks.china, [[4, '1']], [0]);
        }
      })
    );
  }

  if (!tracks.splash.unlocked) {
    flavorPool.push(
      makeCard('uncommon', {
        id: 'starter_splash_b1',
        group: 'starter_3',
        weapon: 'splash',
        badge: 'STARTER 3/3 • SPLASH BLAST',
        title: 'Splash Blast (Bar-1 Beat 4)',
        subtitle: 'Tap On Beat to Detonate at Cursor + +25% Bonus DMG!',
        description: 'Telegraphs 1 beat early and blasts on Beat 4 — click on beat to drop it right where you point!',
        previewSteps: [6],
        previewBarLabel: 'BAR 1',
        apply(game) {
          addCells(game.tracks.splash, [[6, '1']], [0]);
        }
      })
    );
  }

  if (!tracks.hitom.unlocked) {
    flavorPool.push(
      makeCard('uncommon', {
        id: 'starter_hitom_4and',
        group: 'starter_3',
        weapon: 'hitom',
        badge: 'STARTER 3/3 • HIGH TOM',
        title: 'High Tom Pinball (4-&)',
        subtitle: 'Fast Bouncing Ricochet Orb on "4-&"',
        description: 'Snappy pinball orb bouncing across enemies at the end of each bar.',
        previewSteps: [7],
        apply(game) {
          addCells(game.tracks.hitom, [[7, '1']]);
        }
      })
    );
  }

  if (!tracks.kick.unlocked) {
    flavorPool.push(
      makeCard('uncommon', {
        id: 'starter_kick_3rd',
        group: 'starter_3',
        weapon: 'kick',
        badge: 'STARTER 3/3 • BASS KICK',
        title: 'Bass Kick Pulse (Beat 1)',
        subtitle: 'Energy-Budget 300° Rear Pushback Cushion on Beat 1',
        description: 'Protects your back and sides with shared pushback energy.',
        previewSteps: [0],
        apply(game) {
          addCells(game.tracks.kick, [[0, '1']]);
        }
      })
    );
  }

  return shuffle(flavorPool).slice(0, 3);
}

// ==================== RARITY-TIERED IN-RUN UPGRADES ====================
export function generateUpgradeChoices(state: UpgradeContext): UpgradeCard[] {
  const { tracks, bpm, player, swing, activeBar4Fill = 'none', bonusesWon } = state;
  const targetRarity: RarityId = state.bonusRarity ?? 'common';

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
  const unlockedWeapons = WEAPON_ORDER.filter((id) => tracks[id].unlocked);
  const unlockedToms = (['hitom', 'midtom', 'lotom'] as const).filter((id) => tracks[id].unlocked);

  const hasDoubleKick = trackHasAny(kick, (v) => v === '2' || v === '3');
  const hasGhostSnares = trackHasAny(snare, (v) => v === 'g' || v === '1g');
  const hasTrapHats = trackHasAny(hihat, (v) => v === 'c2');
  const hasBar2RimFlair =
    hasRim && (snare.bars[1][5] === 'r2' || (isRimCell(snare.bars[1][1]) && !isRimCell(snare.bars[0][1])));
  const hasBar3SplashFlair = splash.unlocked && isCellActive(splash.bars[2][6]) && !isCellActive(splash.bars[0][6]);

  const pool: UpgradeCard[] = [];

  // ==================== COMMON (WHITE) — Gradual 1-Step Unlocks & Light Additions ====================
  if (!hasSnare) {
    pool.push(
      makeCard('common', {
        id: 'unlock_snare_2',
        group: 'snare',
        priority: 9,
        weapon: 'snare',
        badge: 'UNLOCK • SNARE',
        title: 'Snare Shot (Beat 2)',
        subtitle: 'Unlocks Piercing Directed Snare Bolt on Beat 2',
        description: 'Clean piercing shot down your aim line.',
        previewSteps: [2],
        apply(game) {
          addCells(game.tracks.snare, [[2, '1']]);
        }
      })
    );
  } else {
    if (!isCellActive(s0[6])) {
      pool.push(
        makeCard('common', {
          id: 'snare_add_4',
          group: 'snare',
          priority: 9,
          weapon: 'snare',
          badge: 'SNARE • +1 BEAT',
          title: 'Snare Backbeat (Add Beat 4)',
          subtitle: 'Adds Piercing Snare Shot on Beat 4',
          description: 'Completes or expands your Snare pocket with a crisp Beat-4 crack.',
          previewSteps: [6],
          apply(game) {
            addCells(game.tracks.snare, [[6, '1']]);
          }
        })
      );
    }
    if (!isCellActive(s0[2])) {
      pool.push(
        makeCard('common', {
          id: 'snare_add_2',
          group: 'snare',
          priority: 8,
          weapon: 'snare',
          badge: 'SNARE • +1 BEAT',
          title: 'Snare Backbeat (Add Beat 2)',
          subtitle: 'Adds Piercing Snare Shot on Beat 2',
          description: 'Adds a driving Beat-2 snare bolt straight along your aim line.',
          previewSteps: [2],
          apply(game) {
            addCells(game.tracks.snare, [[2, '1']]);
          }
        })
      );
    }
    if (!isCellActive(s0[3])) {
      pool.push(
        makeCard('common', {
          id: 'snare_add_2and',
          group: 'snare',
          priority: 6,
          weapon: 'snare',
          badge: 'LATIN SYNCOPATION',
          title: 'Dembow Snare Accent (2-&)',
          subtitle: 'Adds Directed Snare Shot on "2-&"',
          description: 'Signature Latin / Reggaeton offbeat snare right after Beat 2!',
          previewSteps: [3],
          apply(game) {
            addCells(game.tracks.snare, [[3, '1']]);
          }
        })
      );
    }
  }

  if (!hasKick) {
    pool.push(
      makeCard('common', {
        id: 'unlock_kick_1',
        group: 'kick',
        priority: 9,
        weapon: 'kick',
        badge: 'UNLOCK • BASS KICK',
        title: 'Bass Kick Cushion (Beat 1)',
        subtitle: 'Energy-Budget 300° Rear Pushback on Beat 1',
        description: 'Blasts lone flankers far away or shares pushback evenly across a crowd (0 front push).',
        previewSteps: [0],
        apply(game) {
          addCells(game.tracks.kick, [[0, '1']]);
        }
      })
    );
  } else {
    if (!isCellActive(k0[4])) {
      pool.push(
        makeCard('common', {
          id: 'kick_add_3',
          group: 'kick',
          priority: 9,
          weapon: 'kick',
          badge: 'KICK • +1 BEAT',
          title: 'Bass Kick (Add Beat 3)',
          subtitle: 'Adds Energy-Budget Rear Kick on Beat 3',
          description: 'Builds the classic 1 & 3 bass drum foundation.',
          previewSteps: [4],
          apply(game) {
            addCells(game.tracks.kick, [[4, '1']]);
          }
        })
      );
    }
    if (!isCellActive(k0[5])) {
      pool.push(
        makeCard('common', {
          id: 'kick_add_3and',
          group: 'kick',
          priority: 7,
          weapon: 'kick',
          badge: 'ROCK SYNCOPATION',
          title: 'Rock Pickup Kick (3-&)',
          subtitle: 'Adds Bass Kick on "3-&" → "Boom, Chack, Boom-Boom!"',
          description: 'Classic rock bass pickup right before Beat 4.',
          previewSteps: [5],
          apply(game) {
            addCells(game.tracks.kick, [[5, '1']]);
          }
        })
      );
    }
    if (!isCellActive(k0[3])) {
      pool.push(
        makeCard('common', {
          id: 'kick_add_2and',
          group: 'kick',
          priority: 7,
          weapon: 'kick',
          badge: 'FUNK / BOOM-BAP',
          title: 'Offbeat Kick (2-&)',
          subtitle: 'Adds Syncopated Bass Kick on "2-&"',
          description: 'Groovy bass pickup right after Beat 2 for instant Funk or Boom-Bap bounce.',
          previewSteps: [3],
          apply(game) {
            addCells(game.tracks.kick, [[3, '1']]);
          }
        })
      );
    }
  }

  if (!hihat.unlocked) {
    pool.push(
      makeCard('common', {
        id: 'unlock_hat_1_3',
        group: 'hihat',
        priority: 8,
        weapon: 'hihat',
        badge: 'UNLOCK • HI-HAT',
        title: 'Closed Hi-Hat Ring (1 & 3)',
        subtitle: 'Crisp Glowing Damage Ring at Inner Diameter d',
        description: 'Pure inner-ring damage pulse at d (0 freeze, 0 pushback).',
        previewSteps: [0, 4],
        apply(game) {
          addCells(game.tracks.hihat, [
            [0, 'c'],
            [4, 'c']
          ]);
        }
      })
    );
  } else if (!isCellActive(h0[2]) || !isCellActive(h0[6])) {
    pool.push(
      makeCard('common', {
        id: 'hat_add_2_4',
        group: 'hihat',
        priority: 8,
        weapon: 'hihat',
        badge: 'HI-HAT • QUARTERS',
        title: 'Closed Hi-Hat (Add Beats 2 & 4)',
        subtitle: 'Completes Quarter-Note Inner Ring Pulses (1, 2, 3, 4)',
        description: 'Steady quarter-note Closed Hi-Hat ring pulses at inner diameter d.',
        previewSteps: [2, 6],
        apply(game) {
          addCells(game.tracks.hihat, [
            [2, 'c'],
            [6, 'c']
          ]);
        }
      })
    );
  }

  if (!ride.unlocked) {
    pool.push(
      makeCard('common', {
        id: 'unlock_ride_1_3',
        group: 'ride',
        priority: 8,
        weapon: 'ride',
        badge: 'UNLOCK • RIDE BOW',
        title: 'Frost Ride Bow (Beats 1 & 3)',
        subtitle: 'Wide Icy Shimmer Fans that Chill Waves (+25% On-Beat Tap!)',
        description: 'Slows enemies by 55% — 3 hits freeze them solid! Tap on beat for +25% bonus damage.',
        previewSteps: [0, 4],
        apply(game) {
          addCells(game.tracks.ride, [
            [0, '1'],
            [4, '1']
          ]);
        }
      })
    );
  } else if (!isCellActive(r0[2]) || !isCellActive(r0[6])) {
    pool.push(
      makeCard('common', {
        id: 'ride_add_2_4',
        group: 'ride',
        priority: 8,
        weapon: 'ride',
        badge: 'RIDE • QUARTERS',
        title: 'Ride Bow (Add Beats 2 & 4)',
        subtitle: 'Steady Quarter-Note Frost Ride Fans (1, 2, 3, 4)',
        description: 'Doubles your Frost Ride cadence across every beat.',
        previewSteps: [2, 6],
        apply(game) {
          addCells(game.tracks.ride, [
            [2, '1'],
            [6, '1']
          ]);
        }
      })
    );
  }

  // Low-level single-bar Cymbal & Tom unlocks at Common/Uncommon so progression feels gradual!
  if (!crash.unlocked) {
    pool.push(
      makeCard('common', {
        id: 'unlock_crash_b1',
        group: 'crash',
        priority: 7,
        weapon: 'crash',
        badge: 'UNLOCK • CRASH',
        title: 'Crash Cleave (Bar-1 Beat 1)',
        subtitle: 'Tap On Beat to Stretch Arc Depth + +25% Bonus DMG!',
        description: 'Golden melee cleave on Bar 1 — closer taps are wider & heavier, farther taps stretch longer!',
        previewSteps: [0],
        previewBarLabel: 'BAR 1',
        apply(game) {
          addCells(game.tracks.crash, [[0, '1']], [0]);
        }
      })
    );
  }

  if (!china.unlocked) {
    pool.push(
      makeCard('common', {
        id: 'unlock_china_b1',
        group: 'china',
        priority: 7,
        weapon: 'china',
        badge: 'UNLOCK • CHINA FLAME',
        title: 'China Flame Arc (Bar-1 Beat 3)',
        subtitle: 'Tap On Beat to Place Flame Peak + +25% Bonus DMG!',
        description: 'Traveling Burn DoT flame arc on Bar 1 Beat 3.',
        previewSteps: [4],
        previewBarLabel: 'BAR 1',
        apply(game) {
          addCells(game.tracks.china, [[4, '1']], [0]);
        }
      })
    );
  }

  if (!splash.unlocked) {
    pool.push(
      makeCard('common', {
        id: 'unlock_splash_b1',
        group: 'splash',
        priority: 7,
        weapon: 'splash',
        badge: 'UNLOCK • SPLASH',
        title: 'Splash Blast (Bar-1 Beat 4)',
        subtitle: 'Tap On Beat to Detonate at Cursor + +25% Bonus DMG!',
        description: 'Telegraphs 1 beat early, detonates on Beat 4 — tap on beat to place it anywhere!',
        previewSteps: [6],
        previewBarLabel: 'BAR 1',
        apply(game) {
          addCells(game.tracks.splash, [[6, '1']], [0]);
        }
      })
    );
  }

  if (!hitom.unlocked) {
    pool.push(
      makeCard('common', {
        id: 'unlock_hitom_4and',
        group: 'hitom',
        priority: 7,
        weapon: 'hitom',
        badge: 'UNLOCK • HIGH TOM',
        title: 'High Tom Pinball (4-&)',
        subtitle: 'Ultra-Fast Ricochet Orb on "4-&"',
        description: 'Pinballs rapidly across crowds at the end of every bar.',
        previewSteps: [7],
        apply(game) {
          addCells(game.tracks.hitom, [[7, '1']]);
        }
      })
    );
  }

  // ==================== UNCOMMON (GREEN) — Articulations, 2-Step Patterns & Cymbal Cadence ====================
  if (hasSnare && !hasRim) {
    pool.push(
      makeCard('uncommon', {
        id: 'unlock_snare_rim',
        group: 'snare',
        priority: 9,
        weapon: 'snare',
        badge: 'SNARE ARTICULATION • RIMSHOT ◆',
        title: 'Snare Rimshot (◆ on 1-&)',
        subtitle: 'Tight Piercing Cyan-White Shrapnel Spray on "1-&"',
        description: 'Loud, cracking rimshot written directly on the SNARE row!',
        previewSteps: [1],
        previewCells: { 1: 'r' },
        apply(game) {
          game.tracks.snare.rimUnlocked = true;
          addCells(game.tracks.snare, [[1, 'r']]);
        }
      })
    );
  }

  if (hihat.unlocked && h0[7] !== 'o') {
    pool.push(
      makeCard('uncommon', {
        id: 'hat_open_4and',
        group: 'hihat',
        priority: 8,
        weapon: 'hihat',
        badge: 'HI-HAT • OPEN (0 → 2d)',
        title: 'Open Hi-Hat Burst (4-&)',
        subtitle: 'Light 0 → 2d Diffuse Spray on "4-&" → Clamps to d on Beat 1!',
        description: 'Sprays diffuse shrapnel to 2d on 4-&, contracting cleanly onto ring d when closed on Beat 1.',
        previewSteps: [7],
        previewCells: { 7: 'o' },
        apply(game) {
          addCells(game.tracks.hihat, [[7, 'o']]);
          if (!isCellActive(game.tracks.hihat.bars[0][0])) {
            addCells(game.tracks.hihat, [[0, 'c']]);
          }
        }
      })
    );
  }

  if (hihat.unlocked && !trackHasAny(hihat, (v) => v === 'p')) {
    pool.push(
      makeCard('uncommon', {
        id: 'hat_pedal_1_3',
        group: 'hihat',
        priority: 8,
        weapon: 'hihat',
        badge: 'HI-HAT • PEDAL (d → 2d)',
        title: 'Hi-Hat Pedal Chicks (1 & 3)',
        subtitle: 'Sprays Diffuse Band d → 2d & Clamps Ringing Open Hats!',
        description: 'Authentic bronze foot-chick spraying outward from inner ring d to outer ring 2d.',
        previewSteps: [0, 4],
        previewCells: { 0: 'p', 4: 'p' },
        apply(game) {
          addCells(game.tracks.hihat, [
            [0, 'p'],
            [4, 'p']
          ]);
        }
      })
    );
  }

  if (ride.unlocked && (!isRideBellCell(r0[0]) || !isRideBellCell(r0[4]))) {
    pool.push(
      makeCard('uncommon', {
        id: 'ride_bell_1_3',
        group: 'ride',
        priority: 9,
        weapon: 'ride',
        badge: 'RIDE BELL • TIGHT FOCUS (▲)',
        title: 'Ride Bell Downbeats (▲ on 1 & 3)',
        subtitle: 'Cutting Bell Pings — Tight Crystal Lances for Rapid Freezes!',
        description: 'Turns Beats 1 & 3 into concentrated frost crystal lances (+25% damage on timed tap!).',
        previewSteps: [0, 4],
        previewCells: { 0: 'b', 4: 'b' },
        apply(game) {
          addCells(game.tracks.ride, [
            [0, 'b'],
            [4, 'b']
          ]);
        }
      })
    );
  }

  if (ride.unlocked && (!isCellActive(r0[3]) || !isCellActive(r0[7]))) {
    pool.push(
      makeCard('uncommon', {
        id: 'ride_spang_skip',
        group: 'ride',
        priority: 8,
        weapon: 'ride',
        badge: 'RIDE • JAZZ CADENCE',
        title: 'Ride Bow Skip-Notes (2-& & 4-&)',
        subtitle: 'Adds Wide Frost Ride Fans on "2-&" & "4-&"',
        description: 'Completes the classic "ding, ding-a-ding" ride pattern!',
        previewSteps: [3, 7],
        apply(game) {
          addCells(game.tracks.ride, [
            [3, '1'],
            [7, '1']
          ]);
        }
      })
    );
  }

  if (crash.unlocked && !isCellActive(crash.bars[2][0])) {
    pool.push(
      makeCard('uncommon', {
        id: 'crash_bars_1_3',
        group: 'crash',
        priority: 7,
        weapon: 'crash',
        badge: 'CRASH • PHRASE CADENCE',
        title: 'Crash Cleave (Add Bar 3 Beat 1)',
        subtitle: 'Doubles Crash Frequency (Bars 1 & 3)',
        description: 'Adds a second Crash Cleave halfway through every 4-bar phrase.',
        previewSteps: [0],
        previewBarLabel: 'BARS 1 & 3',
        apply(game) {
          addCells(game.tracks.crash, [[0, '1']], [0, 2]);
        }
      })
    );
  }

  if (china.unlocked && !isCellActive(china.bars[2][4])) {
    pool.push(
      makeCard('uncommon', {
        id: 'china_bars_1_3',
        group: 'china',
        priority: 7,
        weapon: 'china',
        badge: 'CHINA • PHRASE CADENCE',
        title: 'China Flame (Add Bar 3 Beat 3)',
        subtitle: 'Doubles China Flame Arc Frequency (Bars 1 & 3)',
        description: 'Launches roasting Burn arcs on Bars 1 & 3.',
        previewSteps: [4],
        previewBarLabel: 'BARS 1 & 3',
        apply(game) {
          addCells(game.tracks.china, [[4, '1']], [0, 2]);
        }
      })
    );
  }

  if (splash.unlocked && !isCellActive(splash.bars[2][6])) {
    pool.push(
      makeCard('uncommon', {
        id: 'splash_bars_1_3',
        group: 'splash',
        priority: 7,
        weapon: 'splash',
        badge: 'SPLASH • PHRASE CADENCE',
        title: 'Splash Blast (Add Bar 3 Beat 4)',
        subtitle: 'Doubles Splash Blast Frequency (Bars 1 & 3)',
        description: 'Adds a second tap-placed Splash explosion on Bar 3 Beat 4.',
        previewSteps: [6],
        previewBarLabel: 'BARS 1 & 3',
        apply(game) {
          addCells(game.tracks.splash, [[6, '1']], [0, 2]);
        }
      })
    );
  }

  if (!midtom.unlocked) {
    pool.push(
      makeCard('uncommon', {
        id: 'unlock_midtom',
        group: 'midtom',
        priority: 7,
        weapon: 'midtom',
        badge: 'UNLOCK • MID TOM',
        title: 'Mid Tom Split-Bounce (2-&)',
        subtitle: 'Medium-Speed Orb that SPLITS into 2 on First Hit!',
        description: 'Rich acoustic mid-tom orb that forks into twin ricochets across packs.',
        previewSteps: [3],
        apply(game) {
          addCells(game.tracks.midtom, [[3, '1']]);
        }
      })
    );
  }

  if (swing < 0.2) {
    pool.push(
      makeCard('uncommon', {
        id: 'groove_pocket_swing',
        group: 'swing',
        priority: 6,
        weapon: null,
        badge: 'GROOVE FEEL • POCKET',
        title: 'Funk Pocket Swing (28%)',
        subtitle: 'Adds Smooth Head-Nodding Bounce + +10% All Damage',
        description: 'Unlocks Neo-Soul & 90s Boom-Bap grooves while gently lifting all offbeat hits.',
        apply(game) {
          game.setSwingAmount(0.28);
          game.player.globalDamageMult += 0.1;
        }
      })
    );
  }

  // ==================== RARE (BLUE) — Richer Patterns, Ratchets & Floor Tom ====================
  if (hasKick && (!isCellActive(k0[2]) || !isCellActive(k0[6]))) {
    pool.push(
      makeCard('rare', {
        id: 'kick_four_floor',
        group: 'kick',
        priority: 8,
        weapon: 'kick',
        badge: 'KICK • HOUSE / DISCO',
        title: 'Four-on-the-Floor Kick (1, 2, 3, 4)',
        subtitle: 'Energy-Budget Rear Kick on Every Quarter Beat!',
        description: 'Opens House, Techno, Disco & Motown grooves with relentless rear-flank security.',
        previewSteps: [0, 2, 4, 6],
        apply(game) {
          addCells(game.tracks.kick, [
            [0, '1'],
            [2, '1'],
            [4, '1'],
            [6, '1']
          ]);
        }
      })
    );
  }

  if (hasKick && !hasDoubleKick) {
    pool.push(
      makeCard('rare', {
        id: 'kick_double_pedal',
        group: 'kick',
        priority: 8,
        weapon: 'kick',
        badge: 'RATCHET • DOUBLE PEDAL (2×)',
        title: 'Double Bass Pedal (2× on Beat 3)',
        subtitle: 'Splits Beat-3 Kick Into a 16th-Note Doublet (▮▮)',
        description: 'Double kick burst on Beat 3 — unlocks Double-Bass Metal grooves!',
        previewSteps: [4],
        previewCells: { 4: '2' },
        apply(game) {
          const targetStep = isCellActive(game.tracks.kick.bars[0][5]) ? 5 : 4;
          addCells(game.tracks.kick, [[targetStep, '2']]);
        }
      })
    );
  }

  if (hasSnare && !hasGhostSnares) {
    pool.push(
      makeCard('rare', {
        id: 'snare_ghost_pocket',
        group: 'snare',
        priority: 8,
        weapon: 'snare',
        badge: 'SNARE • GHOST NOTES (g)',
        title: '16th-Note Ghost Snares (g)',
        subtitle: 'Adds Wide Translucent Piercing Pocket Pulses on 1-& & 2-&',
        description: 'Soft funky ghost taps between beats that carve wide piercing lanes through waves.',
        previewSteps: [1, 3],
        previewCells: { 1: 'g', 3: 'g' },
        apply(game) {
          for (const st of [1, 3]) {
            const cur = game.tracks.snare.bars[0][st];
            setTrackCell(game.tracks.snare, st, isCellActive(cur) ? '1g' : 'g', ALL_BARS);
          }
        }
      })
    );
  }

  if (hihat.unlocked && (!isCellActive(h0[1]) || !isCellActive(h0[3]) || !isCellActive(h0[5]) || !isCellActive(h0[7]))) {
    pool.push(
      makeCard('rare', {
        id: 'hat_eighths',
        group: 'hihat',
        priority: 8,
        weapon: 'hihat',
        badge: 'HI-HAT • 8TH DRIVE',
        title: 'Double-Time 8th Closed Hats',
        subtitle: 'Fills All "&" Offbeats with Inner-Ring Pulses at d',
        description: 'Relentless 1 & 2 & 3 & 4 & drive right on your inner ring.',
        previewSteps: [1, 3, 5, 7],
        apply(game) {
          for (const st of [1, 3, 5, 7]) {
            if (!isCellActive(game.tracks.hihat.bars[0][st])) {
              addCells(game.tracks.hihat, [[st, 'c']]);
            }
          }
        }
      })
    );
  }

  if (hihat.unlocked && h0[7] === 'o' && h0[3] !== 'o') {
    pool.push(
      makeCard('rare', {
        id: 'hat_open_2and',
        group: 'hihat',
        priority: 7,
        weapon: 'hihat',
        badge: 'HI-HAT • DOUBLE OPEN → CLAMP',
        title: 'Second Open Hi-Hat (2-&)',
        subtitle: 'Adds 0 → 2d Diffuse Burst on "2-&" → Clamps to d on Beat 3!',
        description: 'Twin open-to-close contractions every single bar!',
        previewSteps: [3],
        previewCells: { 3: 'o' },
        apply(game) {
          addCells(game.tracks.hihat, [[3, 'o']]);
          if (!isCellActive(game.tracks.hihat.bars[0][4])) {
            addCells(game.tracks.hihat, [[4, 'c']]);
          }
        }
      })
    );
  }

  if (hihat.unlocked && !hasTrapHats && isCellActive(h0[1]) && isCellActive(h0[5])) {
    pool.push(
      makeCard('rare', {
        id: 'hat_trap_16ths',
        group: 'hihat',
        priority: 7,
        weapon: 'hihat',
        badge: 'RATCHET • 16TH HATS (··)',
        title: '16th-Note Trap Hi-Hats (··)',
        subtitle: 'Upgrades "1-&" & "3-&" to Rapid 16th-Note Inner-Ring Doublets',
        description: 'Tight rapid-fire closed ring doublets on the grid!',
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
        }
      })
    );
  }

  if (ride.unlocked && (!isRideBellCell(r0[3]) || !isRideBellCell(r0[7]))) {
    pool.push(
      makeCard('rare', {
        id: 'ride_bell_latin',
        group: 'ride',
        priority: 8,
        weapon: 'ride',
        badge: 'RIDE BELL • LATIN / SONGO (▲)',
        title: 'Syncopated Ride Bell (▲ on 2-& & 4-&)',
        subtitle: 'Sharp Offbeat Bell Pings — Tight Frost Lances!',
        description: 'Unlocks Songo / Latin Bell grooves and rapid offbeat Freezes (+25% on timed tap!).',
        previewSteps: [3, 7],
        previewCells: { 3: 'b', 7: 'b' },
        apply(game) {
          addCells(game.tracks.ride, [
            [3, 'b'],
            [7, 'b']
          ]);
        }
      })
    );
  }

  if (!lotom.unlocked) {
    pool.push(
      makeCard('rare', {
        id: 'unlock_lotom',
        group: 'lotom',
        priority: 8,
        weapon: 'lotom',
        badge: 'UNLOCK • FLOOR TOM',
        title: 'Floor Tom Cannonball (4-&)',
        subtitle: 'Heavy Booming Quake Ricochet on "4-&"',
        description: 'Deep acoustic floor tom blasting AoE shockwaves on every bounce!',
        previewSteps: [7],
        apply(game) {
          addCells(game.tracks.lotom, [[7, '1']]);
        }
      })
    );
  }

  if (swing < 0.45) {
    pool.push(
      makeCard('rare', {
        id: 'groove_full_swing',
        group: 'swing',
        priority: 7,
        weapon: null,
        badge: 'GROOVE FEEL • SWING',
        title: 'Full Jazz Swing (54%)',
        subtitle: 'Triplet Jazz Shuffle + +18% All Offbeat Power',
        description: 'Unlocks Jazz Spang-a-Lang, Blues Shuffle & Big Band Shout grooves!',
        apply(game) {
          game.setSwingAmount(0.54);
          game.player.globalDamageMult += 0.14;
        }
      })
    );
  }

  // ==================== EPIC (PURPLE) — Phrase Flairs & Bar-4 Fills ====================
  if (hasRim && !hasBar2RimFlair) {
    pool.push(
      makeCard('epic', {
        id: 'flair_bar2_rim',
        group: 'flair',
        priority: 8,
        weapon: 'snare',
        badge: 'BAR-2 FLAIR • RIMSHOT ◆◆',
        title: 'Bar-2 Rimshot Flair (1-& & 3-&)',
        subtitle: 'Writes Syncopated ◆ & ◆◆ Rimshot Spray onto Bar 2!',
        description: 'Gives Bar 2 its own distinct syncopated rimshot crack across the 4-bar phrase.',
        previewSteps: [1, 5],
        previewCells: { 1: 'r', 5: 'r2' },
        previewBarLabel: 'BAR 2 ONLY',
        apply(game) {
          game.tracks.snare.rimUnlocked = true;
          addCells(
            game.tracks.snare,
            [
              [1, 'r'],
              [5, 'r2']
            ],
            [1]
          );
        }
      })
    );
  }

  if (splash.unlocked && !hasBar3SplashFlair) {
    pool.push(
      makeCard('epic', {
        id: 'flair_bar3_splash',
        group: 'flair',
        priority: 8,
        weapon: 'splash',
        badge: 'BAR-3 FLAIR • SPLASH BOMB',
        title: 'Bar-3 Splash Accent (Beat 4)',
        subtitle: 'Writes Extra Tap-Placed Splash Blast onto Bar 3 (+20% DMG)',
        description: 'Adds a high-impact Bar-3 turnaround blast — tap on Beat 4 to place + +25% bonus!',
        previewSteps: [6],
        previewBarLabel: 'BAR 3 ONLY',
        apply(game) {
          addCells(game.tracks.splash, [[6, '1']], [2]);
          game.tracks.splash.damageBonus += 0.2;
        }
      })
    );
  }

  if (hasSnare && activeBar4Fill !== 'snare') {
    pool.push(
      makeCard('epic', {
        id: 'fill_bar4_snare',
        group: 'fill',
        priority: 8,
        weapon: 'snare',
        badge: 'BAR-4 FILL • SNARE ROLL',
        title: 'Bar-4 Snare Roll (2× · 2× · 3×)',
        subtitle: 'Writes a 16th-to-Triplet Snare Machine-Gun Roll onto Bar 4!',
        description: 'Unleashes rapid piercing snare bolts across the final 2 beats of every 4-bar phrase.',
        previewSteps: [5, 6, 7],
        previewCells: { 5: '2', 6: '2', 7: '3' },
        previewBarLabel: 'BAR 4',
        apply(game) {
          game.applyBar4Fill('snare');
        }
      })
    );
  }

  if (hasSnare && hasRim && activeBar4Fill !== 'flam') {
    pool.push(
      makeCard('epic', {
        id: 'fill_bar4_flam',
        group: 'fill',
        priority: 8,
        weapon: 'snare',
        badge: 'BAR-4 FILL • FLAM BREAK',
        title: 'Bar-4 Flam & Rimshot Break',
        subtitle: 'Flams + ◆◆ Rimshot Sprays across Bar 4!',
        description: 'Writes a cracking jazz/funk Flam & Rimshot breakdown directly onto Bar 4.',
        previewSteps: [4, 5, 6, 7],
        previewCells: { 4: 'f', 5: 'r2', 6: 'r', 7: 'f' },
        previewBarLabel: 'BAR 4',
        apply(game) {
          game.applyBar4Fill('flam');
        }
      })
    );
  }

  if (hasKick && hasSnare && activeBar4Fill !== 'double') {
    pool.push(
      makeCard('epic', {
        id: 'fill_bar4_double',
        group: 'fill',
        priority: 8,
        weapon: 'kick',
        badge: 'BAR-4 FILL • METAL GALLOP',
        title: 'Bar-4 Double-Bass Gallop',
        subtitle: 'Kick 2× · 2× · 3× Triplet + Snare Flam on Bar 4!',
        description: 'Thundering metal double-bass breakdown directly on Bar 4.',
        previewSteps: [4, 5, 6, 7],
        previewCells: { 4: '2', 5: '2', 6: '3', 7: 'f' },
        previewBarLabel: 'BAR 4',
        apply(game) {
          game.applyBar4Fill('double');
        }
      })
    );
  }

  // ==================== LEGENDARY (GOLD) — Master Fills & Sculpt Grid ====================
  if (unlockedToms.length >= 2 && activeBar4Fill !== 'toms') {
    const is3Tom = unlockedToms.length === 3;
    pool.push(
      makeCard('legendary', {
        id: 'fill_bar4_toms',
        group: 'fill',
        priority: 9,
        weapon: unlockedToms[0],
        badge: is3Tom ? 'BAR-4 FILL • 3-TOM MASTER' : 'BAR-4 FILL • TOM CASCADE',
        title: is3Tom ? 'Bar-4 3-Tom Master Cascade' : 'Bar-4 Tom Cascade Fill',
        subtitle: 'Descending Doublet-to-Triplet Tom Roll on Bar 4!',
        description: 'Fills the arena with a cascading multi-tom ricochet roll at the end of every phrase.',
        previewSteps: [4, 5, 6, 7],
        previewCells: { 4: '2', 5: is3Tom ? '2' : '1', 6: is3Tom ? '1' : '2', 7: '3' },
        previewBarLabel: 'BAR 4',
        apply(game) {
          game.applyBar4Fill('toms');
        }
      })
    );
  }

  if (hihat.unlocked && china.unlocked && splash.unlocked && activeBar4Fill !== 'cymbal') {
    pool.push(
      makeCard('legendary', {
        id: 'fill_bar4_cymbal',
        group: 'fill',
        priority: 9,
        weapon: 'china',
        badge: 'BAR-4 FILL • CYMBAL FIREWORKS',
        title: 'Bar-4 Cymbal Fireworks Fill',
        subtitle: 'Open ○ → Pedal ✕ + China Flame → Splash Bomb on Bar 4!',
        description: 'Explosive multi-cymbal Bar-4 finale — time your taps for massive +25% chains!',
        previewSteps: [4, 6, 7],
        previewCells: { 4: 'o', 6: 'p', 7: '1' },
        previewBarLabel: 'BAR 4',
        apply(game) {
          game.applyBar4Fill('cymbal');
        }
      })
    );
  }

  if (hasKick && hasSnare && hasRim && unlockedToms.length >= 1 && activeBar4Fill !== 'linear') {
    pool.push(
      makeCard('legendary', {
        id: 'fill_bar4_linear',
        group: 'fill',
        priority: 9,
        weapon: null,
        badge: 'BAR-4 FILL • LINEAR CHOP',
        title: 'Bar-4 Linear Gospel Chop',
        subtitle: 'Interlocking Kick · Ghost · Toms · Rimshot ◆◆ on Bar 4!',
        description: 'Virtuoso zero-overlap linear fill written across your entire unlocked kit.',
        previewSteps: [4, 5, 6, 7],
        previewCells: { 4: '1', 5: '2', 6: '1', 7: 'r2' },
        previewBarLabel: 'BAR 4',
        apply(game) {
          game.applyBar4Fill('linear');
        }
      })
    );
  }

  // Sculpt a Grid Step (Legendary precision builder!)
  if (unlockedWeapons.length > 0) {
    const sculptId = unlockedWeapons[Math.floor(Math.random() * unlockedWeapons.length)];
    const sDef = WEAPON_DEFS[sculptId];
    pool.push(
      makeCard('legendary', {
        id: `sculpt_${sculptId}`,
        group: 'freestyle',
        priority: 8,
        weapon: sculptId,
        badge: 'SCULPT BEAT • CUSTOM GRID',
        title: `Sculpt ${sDef.shortName} Grid`,
        subtitle: sDef.quadState
          ? 'Cycle ANY beat (Off → · → ·· → ○ → ✕) + +25% DMG'
          : sculptId === 'snare'
            ? 'Cycle ANY beat (Off → 1× → Rim ◆ → Ghost g → 2× → 3×) + +25% DMG'
            : sculptId === 'ride'
              ? 'Cycle ANY beat (Off → Bow → Bell ▲ → 2× → 3×) + +25% DMG'
              : 'Toggle or Ratchet ANY beat (Off → 1× → 2× → 3×) + +25% DMG',
        description: `Craft exact Discography grooves by editing any ${sDef.shortName} step + permanent +25% power!`,
        requiresStepPick: true,
        allowToggleAny: true,
        applyAtStep(game, stepIndex) {
          const t = game.tracks[sculptId];
          t.damageBonus += 0.25;
          const cur = t.bars[0][stepIndex];
          if (sDef.quadState) {
            const cycle: CellValue[] = [null, 'c', 'c2', 'o', 'p'];
            const next = cycle[(cycle.indexOf(cur) + 1) % cycle.length];
            setTrackCell(t, stepIndex, next, ALL_BARS);
          } else if (sculptId === 'snare') {
            const cycle: CellValue[] = [null, '1', 'r', 'g', '2', '3'];
            const idx = cycle.indexOf(cur);
            const next = idx === -1 ? null : cycle[(idx + 1) % cycle.length];
            if (next === 'r') t.rimUnlocked = true;
            setTrackCell(t, stepIndex, next, ALL_BARS);
          } else if (sculptId === 'ride') {
            const cycle: CellValue[] = [null, '1', 'b', '2', '3'];
            const idx = cycle.indexOf(cur);
            const next = idx === -1 ? null : cycle[(idx + 1) % cycle.length];
            setTrackCell(t, stepIndex, next, ALL_BARS);
          } else {
            const cycle: CellValue[] = [null, '1', '2', '3'];
            const idx = cycle.indexOf(cur);
            const next = idx === -1 ? null : cycle[(idx + 1) % cycle.length];
            setTrackCell(t, stepIndex, next, ALL_BARS);
          }
        }
      })
    );
  }

  // ==================== DEDICATED DAMAGE, POWER, TEMPO & RECOVERY CARDS (ALL 5 RARITIES) ====================
  const tierDef = RARITY_TIERS[targetRarity];
  const pct = Math.round(tierDef.dmgBoost * 100);
  const kitPct = Math.round(tierDef.dmgBoost * 55);
  const grantsLevel = targetRarity === 'rare' || targetRarity === 'epic' || targetRarity === 'legendary';
  const bpmGain = targetRarity === 'common' ? 4 : targetRarity === 'uncommon' ? 6 : targetRarity === 'rare' ? 8 : 10;

  // 1. Targeted Weapon Damage / Power Upgrades (2 different unlocked weapons so choices stay rich!)
  const shuffledOwned = shuffle(unlockedWeapons);
  for (const id of shuffledOwned.slice(0, 2)) {
    const def = WEAPON_DEFS[id];
    const isKick = id === 'kick';
    pool.push(
      makeCard(targetRarity, {
        id: `dmg_${targetRarity}_${id}`,
        group: `dmg_${id}`,
        priority: 6,
        weapon: id,
        badge: isKick ? 'KICK ENERGY' : 'WEAPON DAMAGE',
        title: isKick
          ? `${def.shortName} Energy +${pct}%${grantsLevel ? ' & Reach' : ''}`
          : `${def.shortName} Power +${pct}%${grantsLevel ? ' & Lv.Up' : ''}`,
        subtitle: isKick
          ? `+${pct}% Bass Kick Energy Budget${grantsLevel ? ` (Lv.${tracks[id].level + 1})` : ''}`
          : `+${pct}% ${def.shortName} Damage${grantsLevel ? ` + Level ${tracks[id].level + 1} Upgrade` : ''}`,
        description: isKick
          ? 'Increases the total pushback energy pool shared across your 300° Bass Kick arc.'
          : `Tunes your ${def.name} harder without crowding your rhythm grid.`,
        apply(game) {
          game.tracks[id].damageBonus += tierDef.dmgBoost;
          if (grantsLevel) {
            game.tracks[id].level += 1;
          }
        }
      })
    );
  }

  // 2. Full-Kit Global Damage Tuning
  pool.push(
    makeCard(targetRarity, {
      id: `kit_power_${targetRarity}`,
      group: 'kit_power',
      priority: 6,
      weapon: null,
      badge: 'KIT TUNING • ALL DRUMS',
      title: `Full Kit Power +${kitPct}%`,
      subtitle: `Boosts Every Drum's Damage by +${kitPct}%`,
      description: 'Clean universal damage scaling across your entire drum kit.',
      apply(game) {
        game.player.globalDamageMult += kitPct / 100;
      }
    })
  );

  // 3. Tempo Rush (if below 165 BPM)
  if (bpm < 165) {
    pool.push(
      makeCard(targetRarity, {
        id: `tempo_${targetRarity}`,
        group: 'tempo',
        priority: 5,
        weapon: null,
        badge: 'TEMPO RUSH',
        title: `+${bpmGain} BPM (${bpm} → ${Math.min(176, bpm + bpmGain)})`,
        subtitle: 'Faster Tempo = Higher Fire Rate for Every Drum!',
        description: 'Speeds up the whole sequencer clock and tightens your groove energy.',
        apply(game) {
          game.setBpm(game.bpm + bpmGain);
        }
      })
    );
  }

  // 4. Recovery / Shield Repair when hurt
  if (player.hp < player.maxHp * 0.78) {
    const healAmt = 30 + tierDef.rank * 12;
    const maxHpGain = 8 + tierDef.rank * 4;
    pool.push(
      makeCard(targetRarity, {
        id: `heal_${targetRarity}`,
        group: 'heal',
        priority: 7,
        weapon: null,
        badge: 'RECOVERY',
        title: `Catch Your Breath (+${healAmt} HP)`,
        subtitle: `Restore +${healAmt} HP & +${maxHpGain} Max HP`,
        description: 'Repairs your shields and adds a small burst of movement speed.',
        apply(game) {
          game.player.maxHp += maxHpGain;
          game.player.hp = Math.min(game.player.maxHp, game.player.hp + healAmt);
          game.player.speed = Math.min(300, game.player.speed + 6);
        }
      })
    );
  }

  // ==================== SMART 3-CARD SELECTION BY RARITY ====================
  // Prefer cards matching targetRarity, mixing at least 1 rhythm card + 1 damage/tuning card when available!
  const targetRank = tierDef.rank;
  const sortByCloseness = (cards: UpgradeCard[]) =>
    shuffle(cards).sort((a, b) => {
      const da = Math.abs(RARITY_TIERS[a.rarity].rank - targetRank);
      const db = Math.abs(RARITY_TIERS[b.rarity].rank - targetRank);
      if (da !== db) return da - db;
      return (b.priority ?? 0) - (a.priority ?? 0);
    });

  const rhythmCards = sortByCloseness(
    pool.filter((c) => !c.group.startsWith('dmg_') && c.group !== 'kit_power' && c.group !== 'heal')
  );
  const powerCards = sortByCloseness(
    pool.filter((c) => c.group.startsWith('dmg_') || c.group === 'kit_power' || c.group === 'heal')
  );

  const selected: UpgradeCard[] = [];
  const usedGroups = new Set<string>();
  const tryAdd = (list: UpgradeCard[], maxCount = 1): void => {
    let added = 0;
    for (const c of list) {
      if (added >= maxCount || selected.length >= 3) break;
      if (usedGroups.has(c.group) || selected.includes(c)) continue;
      selected.push(c);
      usedGroups.add(c.group);
      added++;
    }
  };

  // Offer 2 rhythmic/beat cards + 1 dedicated damage/power card (or 1 rhythm + 2 power later when kit is full!)
  const rhythmQuota = bonusesWon >= 8 ? 1 : 2;
  tryAdd(rhythmCards, rhythmQuota);
  tryAdd(powerCards, 3 - selected.length);
  tryAdd(sortByCloseness(pool), 3 - selected.length);

  return selected;
}
