import type { AnimalId, Vec } from '../src/shared/types';
import { Park } from '../src/core/park';
import { Trails } from '../src/core/trails';
import type { Animal, RoundOptions } from '../src/core/world';

export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const trails = (level = 1, seed = 1) => new Trails(level, rng(seed));

export function put(actor: Vec, x: number, y: number): void {
  actor.x = x;
  actor.y = y;
}

export const animal = (w: Trails | Park, id: AnimalId): Animal => w.animals.find((a) => a.id === id)!;

/** An open, prop-free park for exact scenarios. */
export function emptyPark(level = 1, seed = 1, options?: RoundOptions): Park {
  const w = new Park(level, rng(seed), options);
  w.props.length = 0;
  (w as unknown as { solids: unknown[] }).solids.length = 0;
  return w;
}

/** Hold an animal still, asleep-free and unaware, `dist` tiles above the explorer, facing it. */
export function pose(a: Animal, at: Vec, facing: Vec = { x: 0, y: 1 }): void {
  put(a, at.x, at.y);
  a.facing = { ...facing };
  a.resting = false;
  a.mood = 'roaming';
  a.alertness = 0;
  a.calmMs = 0;
  a.phaseMs = 1e9;
  a.hideMs = 1e9;
  a.drinkMs = 0;
}
