/** Guards winnability: a careful scripted player must be able to finish every level. */
import { describe, expect, it } from 'vitest';
import { createParkWorld, createTrailsWorld } from '../src/core';
import { THEMED_PARKS } from '../src/shared/types';
import { playBot } from './bot';
import { rng } from './helpers';

const SEEDS = [1, 2, 3, 4, 5, 6];

describe.each([['park', createParkWorld], ['trails', createTrailsWorld]] as const)('%s', (_, create) => {
  it.each([1, 2, 3, 4, 5])('level %i can be won', (level) => {
    const results = SEEDS.map((s) => playBot(create(level, rng(s * 97 + level))));
    expect(results.filter((r) => r.won).length).toBeGreaterThanOrEqual(5);
  }, 60_000);

  it.each(THEMED_PARKS)('%s can be won, by day and night', (park) => {
    const results = SEEDS.map((s) => playBot(create(1 + (s % 5), rng(s), { park, night: s % 2 === 0 })));
    expect(results.filter((r) => r.won).length).toBeGreaterThanOrEqual(4);
  }, 60_000);
});
