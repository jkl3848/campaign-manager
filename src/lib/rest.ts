import type { Character } from '../types';
import { clampHope } from './hopeFear';
import { getTierForLevel } from './levelUp';

export type RestKind = 'short' | 'long';

export type DowntimeMoveId = 'wounds' | 'stress' | 'armor' | 'prepare' | 'project';

export interface DowntimeMove {
  id: DowntimeMoveId;
  name: string;
  description: string;
}

const SHORT_MOVES: DowntimeMove[] = [
  { id: 'wounds', name: 'Tend to Wounds', description: 'Clear 1d4 + Tier Hit Points.' },
  { id: 'stress', name: 'Clear Stress', description: 'Clear 1d4 + Tier Stress.' },
  { id: 'armor', name: 'Repair Armor', description: 'Clear 1d4 + Tier Armor Slots.' },
  { id: 'prepare', name: 'Prepare', description: 'Gain a Hope (2 Hope each if the party prepares together).' },
];

const LONG_MOVES: DowntimeMove[] = [
  { id: 'wounds', name: 'Tend to All Wounds', description: 'Clear all Hit Points.' },
  { id: 'stress', name: 'Clear All Stress', description: 'Clear all Stress.' },
  { id: 'armor', name: 'Repair All Armor', description: 'Clear all Armor Slots.' },
  { id: 'prepare', name: 'Prepare', description: 'Gain a Hope (2 Hope each if the party prepares together).' },
  { id: 'project', name: 'Work on a Project', description: 'Advance a long-term project with the GM.' },
];

export function downtimeMoves(kind: RestKind): DowntimeMove[] {
  return kind === 'short' ? SHORT_MOVES : LONG_MOVES;
}

export function downtimeMoveName(kind: RestKind, id: DowntimeMoveId): string {
  return downtimeMoves(kind).find((m) => m.id === id)?.name ?? id;
}

function rollD4(): number {
  return Math.floor(Math.random() * 4) + 1;
}

export interface RestOutcome {
  character: Character;
  /** One line per move describing what happened. */
  log: string[];
}

/**
 * Apply a rest's two downtime moves to a character. HP `current` counts
 * remaining HP; Stress and Armor count marked slots.
 */
export function applyRest(
  char: Character,
  kind: RestKind,
  moves: DowntimeMoveId[],
  options: { preparingTogether?: boolean; roll?: () => number } = {},
): RestOutcome {
  const roll = options.roll ?? rollD4;
  const tier = getTierForLevel(char.level);
  let updated: Character = { ...char };
  const log: string[] = [];

  /** Short rests clear 1d4 + Tier; long rests clear everything. */
  const clearAmount = (): { amount: number; detail: string } => {
    if (kind === 'long') return { amount: Infinity, detail: '' };
    const die = roll();
    return { amount: die + tier, detail: ` (d4 ${die} + Tier ${tier})` };
  };

  for (const move of moves) {
    const name = downtimeMoveName(kind, move);

    switch (move) {
      case 'wounds': {
        const { amount, detail } = clearAmount();
        const before = updated.hp.current;
        const current = Math.min(updated.hp.max, before + amount);
        updated = { ...updated, hp: { ...updated.hp, current } };
        log.push(`${name}: cleared ${current - before} HP${detail}.`);
        break;
      }
      case 'stress': {
        const { amount, detail } = clearAmount();
        const before = updated.stress.current;
        const current = Math.max(0, before - amount);
        updated = { ...updated, stress: { ...updated.stress, current } };
        log.push(`${name}: cleared ${before - current} Stress${detail}.`);
        break;
      }
      case 'armor': {
        const { amount, detail } = clearAmount();
        const before = updated.armorSlots.marked;
        const marked = Math.max(0, before - amount);
        updated = { ...updated, armorSlots: { ...updated.armorSlots, marked } };
        log.push(`${name}: repaired ${before - marked} Armor Slot${before - marked === 1 ? '' : 's'}${detail}.`);
        break;
      }
      case 'prepare': {
        const gain = options.preparingTogether ? 2 : 1;
        const before = updated.hope;
        const hope = clampHope(before + gain);
        updated = { ...updated, hope };
        log.push(`${name}: gained ${hope - before} Hope${options.preparingTogether ? ' (prepared with the party)' : ''}.`);
        break;
      }
      case 'project':
        log.push(`${name}: progress on a project (resolve with the GM).`);
        break;
    }
  }

  return { character: { ...updated, updatedAt: Date.now() }, log };
}

/** Fear the GM gains when the party rests: 1d4 (short) or 1d4 + number of PCs (long). */
export function rollRestFear(kind: RestKind, pcCount: number, roll: () => number = rollD4): {
  amount: number;
  detail: string;
} {
  const die = roll();
  if (kind === 'short') return { amount: die, detail: `d4 ${die}` };
  return { amount: die + pcCount, detail: `d4 ${die} + ${pcCount} PCs` };
}
