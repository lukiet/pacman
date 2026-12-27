import { describe, expect, it } from 'vitest';
import { createTrailsWorld } from '../src/core';
import type { Dir } from '../src/shared/types';

/** Level 1 starts in a corridor that runs left and right. */
const stoppedBetweenTiles = () => {
  const world = createTrailsWorld(1, () => 0.5);
  world.queueDir('left');
  world.update(100);
  world.stop();
  world.update(100);
  return world;
};

describe('standing still between tiles', () => {
  it('holds position', () => {
    const world = stoppedBetweenTiles();
    const x = world.explorer.x;
    expect(x % 1).not.toBeCloseTo(0.5);
    world.update(500);
    expect(world.explorer.x).toBe(x);
  });

  it.each<[Dir, number]>([['left', -1], ['right', 1]])('moves off again going %s', (dir, sign) => {
    const world = stoppedBetweenTiles();
    const x = world.explorer.x;
    world.queueDir(dir);
    world.update(100);
    expect((world.explorer.x - x) * sign).toBeGreaterThan(0.2);
  });

  it('walks on to a junction before turning', () => {
    const world = stoppedBetweenTiles();
    const x = world.explorer.x;
    world.queueDir('up');
    world.update(100);
    expect(world.explorer.x).toBeLessThan(x);
  });
});
