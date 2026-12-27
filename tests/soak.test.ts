import { describe, expect, it } from 'vitest';
import { createParkWorld, createTrailsWorld } from '../src/core';
import { ANIMAL, EXPLORER } from '../src/core/config';
import type { Dir, ParkId, ParkWorld, TrailsWorld, Vec, WorldBase } from '../src/shared/types';
import { rng } from './helpers';

const DIRS: Dir[] = ['up', 'down', 'left', 'right'];

function checkNumbers(w: WorldBase) {
  const values = [w.score, w.lives, w.timeLeftMs, w.filmLeft, w.explorer.x, w.explorer.y,
    w.explorer.facing.x, w.explorer.facing.y,
    w.combo, w.dust, w.fruitLeft, w.camera.range,
    ...w.fruit.flatMap((f) => [f.x, f.y, f.progress]),
    ...w.animals.flatMap((a) => [a.x, a.y, a.facing.x, a.facing.y, a.alertness])];
  if (!values.every(Number.isFinite)) throw new Error(`not finite: ${values}`);
}

function checkTrails(w: TrailsWorld) {
  checkNumbers(w);
  for (const p of [w.explorer, ...w.animals] as Vec[]) {
    const inside = p.x > 0 && p.y > 0 && p.x < w.width && p.y < w.height;
    const key = `${Math.floor(p.x)},${Math.floor(p.y)}`;
    if (!inside || w.walls.has(key) || w.bushes.has(key)) throw new Error(`in wall ${p.x},${p.y}`);
    // Always on a trail's centre line.
    if (Math.abs((p.x % 1) - 0.5) > 1e-6 && Math.abs((p.y % 1) - 0.5) > 1e-6) throw new Error(`off line ${p.x},${p.y}`);
  }
}

function checkPark(w: ParkWorld) {
  checkNumbers(w);
  const actors = [{ p: w.explorer as Vec, r: EXPLORER.radius }, ...w.animals.map((a) => ({ p: a as Vec, r: ANIMAL[a.id].radius }))];
  for (const { p, r } of actors) {
    if (p.x < r - 1e-6 || p.y < r - 1e-6 || p.x > w.width - r + 1e-6 || p.y > w.height - r + 1e-6) {
      throw new Error(`outside ${p.x},${p.y}`);
    }
    const river = w.river;
    if (river && Math.abs(p.y - river.y) < river.width / 2 + r - 1e-6 &&
        !river.fords.some((f) => Math.abs(p.x - f.x) <= f.width / 2 - r + 1e-6)) {
      throw new Error(`in the river at ${p.x},${p.y}`);
    }
    for (const o of w.props) {
      if (o.kind !== 'grass' && Math.hypot(o.x - p.x, o.y - p.y) < o.radius + r - 1e-6) {
        throw new Error(`inside ${o.kind} at ${p.x},${p.y}`);
      }
    }
  }
}

const seen = new Set<string>();
function play(w: WorldBase, random: () => number, steer: () => void, check: () => void) {
  check();
  for (let frame = 0; frame < 3000 && !w.over; frame++) {
    if (random() < 0.05) steer();
    if (random() < 0.02) w.takePhoto();
    if (random() < 0.01) w.throwFruit();
    const dt = random() < 0.01 ? 2000 : random() * 80;
    for (const e of w.update(dt)) seen.add(e.type);
    check();
  }
}

describe('soak', () => {
  it('trails: many random rounds stay sane', () => {
    for (let seed = 0; seed < 150; seed++) {
      const random = rng(seed + 1000);
      const w = createTrailsWorld(1 + (seed % 7), rng(seed));
      play(w, random, () => (random() < 0.1 ? w.stop() : w.queueDir(DIRS[Math.floor(random() * 4)]!)), () => checkTrails(w));
      expect(w.over).toBe(true);
    }
  }, 60_000);

  it('park: many random rounds stay sane', () => {
    for (let seed = 0; seed < 150; seed++) {
      const random = rng(seed + 5000);
      const w = createParkWorld(1 + (seed % 7), rng(seed));
      play(w, random, () => w.setMove({ x: random() * 4 - 2, y: random() < 0.02 ? NaN : random() * 4 - 2 }), () => checkPark(w));
      expect(w.over).toBe(true);
    }
  }, 60_000);

  const combos = (['savanna', 'mara', 'amboseli', 'tsavo', 'nakuru'] as ParkId[]).flatMap((park) =>
    [false, true].flatMap((night) => [0.6, 0.8, 1].map((speed) => ({ park, night, speed }))));

  it.each(combos)('$park, night $night, speed $speed', (options) => {
    for (let seed = 0; seed < 6; seed++) {
      const random = rng(seed + 9000);
      const t = createTrailsWorld(1 + (seed % 5), rng(seed), { ...options, fixedStep: seed % 2 === 1 });
      play(t, random, () => (random() < 0.1 ? t.stop() : t.queueDir(DIRS[Math.floor(random() * 4)]!)), () => checkTrails(t));
      const p = createParkWorld(1 + (seed % 5), rng(seed), { ...options, fixedStep: seed % 2 === 1 });
      let heading = { x: 0, y: -1 };
      play(p, random, () => (heading = { x: random() * 2 - 1, y: random() * 2 - 1.3 }, p.setMove(heading)), () => checkPark(p));
      expect([t.over, p.over]).toEqual([true, true]);
    }
  }, 60_000);

  it('random play reaches alerts, charges, hits and sunsets', () => {
    for (const type of [
      'dot', 'alert', 'charge', 'hit', 'sunset', 'fruitThrown', 'fruitLanded', 'eating', 'bushCrushed',
      'herdWarning', 'herd', 'dustStart', 'dustEnd', 'flamingos',
    ]) expect(seen).toContain(type);
  });
});
