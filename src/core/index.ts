/** Game rules: pure TypeScript, no Phaser or DOM. */
import type { ParkWorld } from '../shared/types';
import type { Rng } from './math';
import { Park } from './park';
import { Trails, type CoreTrailsWorld } from './trails';

export { photographed, targetsForLevel } from './photo';
export type { CoreTrailsWorld } from './trails';
export type { Rng } from './math';

export function createTrailsWorld(level: number, rng: Rng = Math.random): CoreTrailsWorld {
  return new Trails(level, rng);
}

export function createParkWorld(level: number, rng: Rng = Math.random): ParkWorld {
  return new Park(level, rng);
}
