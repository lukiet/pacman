import type { Vec } from '../shared/types';

export type Rng = () => number;

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
export const distance = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.y - b.y);
export const between = (rng: Rng, [lo, hi]: readonly [number, number]): number => lo + rng() * (hi - lo);
export const pick = <T>(rng: Rng, items: readonly T[]): T =>
  items[Math.min(items.length - 1, Math.floor(rng() * items.length))]!;

/** Unit vector from a to b; `fallback` when they coincide. */
export function toward(a: Vec, b: Vec, fallback: Vec = { x: 1, y: 0 }): Vec {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  return len > 1e-6 ? { x: dx / len, y: dy / len } : { x: fallback.x, y: fallback.y };
}

/** Angle between two unit vectors, 0..PI. */
export const angleBetween = (a: Vec, b: Vec): number => Math.acos(clamp(a.x * b.x + a.y * b.y, -1, 1));

/** Rotate unit vector `from` toward unit vector `to` by at most `max` radians. */
export function rotateToward(from: Vec, to: Vec, max: number): Vec {
  const a = Math.atan2(from.y, from.x);
  let diff = Math.atan2(to.y, to.x) - a;
  diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  const next = a + clamp(diff, -max, max);
  return { x: Math.cos(next), y: Math.sin(next) };
}

/** Does the segment a-b pass through the circle? */
export function segmentHitsCircle(a: Vec, b: Vec, c: Vec, radius: number): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? clamp(((c.x - a.x) * dx + (c.y - a.y) * dy) / len2, 0, 1) : 0;
  return Math.hypot(a.x + dx * t - c.x, a.y + dy * t - c.y) < radius;
}

/** Small seeded generator (mulberry32): the same seed always gives the same stream. */
export function createRng(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
