/** The daily safari: everything about it follows from the date. */
import type { Mode } from '../shared/services';
import { THEMED_PARKS, type ParkId } from '../shared/types';
import { createRng, pick } from './math';

export interface DailyChallenge {
  date: string;
  mode: Mode;
  level: number;
  park: ParkId;
  night: boolean;
  seed: number;
}

/** FNV-1a. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** `dateString` is any stable name for the day, such as "2026-12-27". */
export function dailyChallenge(dateString: string): DailyChallenge {
  const seed = hash(dateString);
  const rng = createRng(seed ^ 0x5afa21);
  return {
    date: dateString,
    mode: pick(rng, ['trails', 'park'] as const),
    level: pick(rng, [2, 3, 4, 5]),
    park: pick(rng, THEMED_PARKS),
    night: rng() < 0.25,
    seed,
  };
}
