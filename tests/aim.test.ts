import { describe, expect, it } from 'vitest';
import { createParkWorld } from '../src/core';
import type { Animal } from '../src/core/world';

describe('aim', () => {
  it('previews exactly the photo the shutter takes, without using film', () => {
    const world = createParkWorld(1, () => 0.5);
    const lion = world.animals[0] as Animal;
    lion.x = world.explorer.x;
    lion.y = world.explorer.y - 2;
    const film = world.filmLeft;
    const aim = world.aim();
    expect(aim?.animal).toBe(lion);
    expect(world.filmLeft).toBe(film);
    expect(world.takePhoto()).toEqual(aim?.photo);
  });

  it('is empty when nothing is in frame', () => {
    const world = createParkWorld(1, () => 0.5);
    const lion = world.animals[0] as Animal;
    lion.x = world.explorer.x;
    lion.y = world.explorer.y - 20;
    expect(world.aim()).toBeNull();
  });
});
