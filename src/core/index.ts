/** Game rules: pure TypeScript, no Phaser or DOM. */
import type { ParkWorld } from '../shared/types';
import type { DailyChallenge } from './daily';
import { createRng, type Rng } from './math';
import type { CoreWorld, RoundOptions } from './world';
import { Park } from './park';
import { Trails, type CoreTrailsWorld } from './trails';

export { photographed, targetsForLevel } from './photo';
export { dailyChallenge, type DailyChallenge } from './daily';
export { createRng } from './math';
export { PARKS, type ParkTheme } from './config';
export type { CoreTrailsWorld } from './trails';
export type { Rng } from './math';
export type { Aim, CoreWorld, RoundOptions } from './world';
export type CoreParkWorld = ParkWorld & CoreWorld;

export function createTrailsWorld(level: number, rng: Rng = Math.random, options?: RoundOptions): CoreTrailsWorld {
  return new Trails(level, rng, options);
}

export function createParkWorld(level: number, rng: Rng = Math.random, options?: RoundOptions): CoreParkWorld {
  return new Park(level, rng, options);
}

/** The world for a daily safari. Only the player's speed setting may differ between players. */
export function createDailyWorld(day: DailyChallenge, speed = 1): CoreTrailsWorld | CoreParkWorld {
  const create = day.mode === 'trails' ? createTrailsWorld : createParkWorld;
  return create(day.level, createRng(day.seed), { park: day.park, night: day.night, speed, fixedStep: true });
}
