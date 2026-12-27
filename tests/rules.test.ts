import { describe, expect, it } from 'vitest';
import { photographed, targetsForLevel } from '../src/core';
import { ROUND } from '../src/core/config';
import { evaluateShot, type Shot } from '../src/core/photo';
import type { GameEvent } from '../src/shared/types';
import { animal, emptyPark, pose, put, trails } from './helpers';

const shot = (over: Partial<Shot> = {}): Shot => ({
  animal: 'lion', distance: 3, offCentre: 0, mood: 'roaming', facingCamera: false, repeat: false, ...over,
});

/** A park with the lion `gap` tiles directly above the explorer. */
function faceOff(gap = 3, level = 1) {
  const w = emptyPark(level);
  put(w.explorer, 15, 30);
  w.explorer.facing = { x: 0, y: -1 };
  w.animals.forEach((a, i) => {
    pose(a, { x: 2 + i * 3, y: 2 }, { x: 0, y: -1 });
    a.calmMs = 1e9;
  });
  const lion = animal(w, 'lion');
  pose(lion, { x: 15, y: 30 - gap });
  return { w, lion };
}

const run = (w: { update(ms: number): GameEvent[] }, ms: number) => w.update(ms);

describe('photo rating', () => {
  it('rewards closeness, centring, facing and mood', () => {
    expect(evaluateShot(shot({ distance: 5.8 })).rating).toBe('blurry');
    expect(evaluateShot(shot({ distance: 4, offCentre: 0.5 })).rating).toBe('good');
    expect(evaluateShot(shot()).rating).toBe('great');
    expect(evaluateShot(shot({ distance: 1.5, facingCamera: true })).rating).toBe('cover');
    expect(evaluateShot(shot({ distance: 2 })).score).toBeGreaterThan(evaluateShot(shot({ distance: 4 })).score);
    expect(evaluateShot(shot({ mood: 'resting' })).score).toBeGreaterThan(evaluateShot(shot()).score);
    expect(evaluateShot(shot({ facingCamera: true })).score).toBeGreaterThan(evaluateShot(shot()).score);
    expect(evaluateShot(shot({ repeat: true })).score).toBeLessThan(evaluateShot(shot()).score);
  });

  it('frames only what is ahead, in range and unobstructed', () => {
    const { w, lion } = faceOff();
    w.explorer.facing = { x: 0, y: 1 };
    expect(w.takePhoto()).toBeNull();
    w.explorer.facing = { x: 0, y: -1 };
    lion.y = 20;
    expect(w.takePhoto()).toBeNull();
    lion.y = 27;
    const solids = (w as unknown as { solids: object[] }).solids;
    solids.push({ kind: 'bush', x: 15, y: 28.5, radius: 0.6 });
    expect(w.takePhoto()).toBeNull();
    expect(w.filmLeft).toBe(10);
    solids.length = 0;
    const photo = w.takePhoto()!;
    expect(photo).toMatchObject({ animal: 'lion', facingCamera: true, distance: 3 });
    expect(w.filmLeft).toBe(9);
    expect(w.score).toBe(photo.score);
    expect(w.photos).toEqual([photo]);
  });

  it('walls block the camera on the trails', () => {
    const w = trails();
    const lion = animal(w, 'lion');
    pose(lion, { x: 7.5, y: 16.5 });
    w.explorer.facing = { x: 0, y: -1 };
    expect(w.walls.has('7,16')).toBe(false);
    expect(w.takePhoto()).not.toBeNull();
    put(w.explorer, 1.5, 17.5);
    put(lion, 6.5, 17.5);
    w.explorer.facing = { x: 1, y: 0 };
    expect(w.takePhoto()).toBeNull();
  });
});

describe('alert, charge and hit', () => {
  it('goes alert, then charges, then bowls you over', () => {
    const { w, lion } = faceOff(4);
    const events: GameEvent[] = [];
    for (let i = 0; i < 400 && !events.some((e) => e.type === 'hit'); i++) events.push(...run(w, 16));
    expect(events.map((e) => e.type)).toEqual(['alert', 'charge', 'hit']);
    expect(w.lives).toBe(2);
    expect(w.explorer.invulnerableMs).toBeGreaterThan(2000);
    expect(lion.mood).toBe('roaming');
    expect(lion.alertness).toBe(0);
    expect(run(w, 2000).filter((e) => e.type === 'hit')).toHaveLength(0);
  });

  it('gives a first-level player time to react', () => {
    const { w, lion } = faceOff(4);
    run(w, 1000);
    expect(lion.mood).not.toBe('charging');
  });

  it('calms down when you leave its sight, and grass hides you', () => {
    const { w, lion } = faceOff(4);
    run(w, 1200);
    expect(lion.alertness).toBeGreaterThan(0.35);
    w.props.push({ kind: 'grass', x: 15, y: 30, radius: 1 });
    run(w, 5000);
    expect(w.explorer.hidden).toBe(true);
    expect(lion.alertness).toBe(0);
    expect(lion.mood).not.toBe('alert');
  });

  it('does not see behind itself', () => {
    const { w, lion } = faceOff(4);
    lion.facing = { x: 0, y: -1 };
    (w as unknown as { roam(): void }).roam = () => {};
    run(w, 3000);
    expect(lion.alertness).toBe(0);
  });

  it('gives up a charge after a while', () => {
    const { w, lion } = faceOff(4);
    lion.alertness = 1;
    w.explorer.invulnerableMs = 1e9;
    run(w, 100);
    w.explorer.invulnerableMs = 0;
    run(w, 16);
    lion.mood = 'charging';
    lion.chargeLeftMs = 10;
    run(w, 32);
    expect(lion.mood).not.toBe('charging');
  });

  it('rhino is safe to stand still by, but hears you move', () => {
    const w = emptyPark(5);
    put(w.explorer, 15, 30);
    w.animals.forEach((a) => {
      pose(a, { x: 3, y: 3 });
      a.calmMs = 1e9;
    });
    const rhino = animal(w, 'rhino');
    pose(rhino, { x: 15, y: 26 }, { x: 0, y: -1 });
    (w as unknown as { roam(): void }).roam = () => {};
    run(w, 4000);
    expect(rhino.alertness).toBe(0);
    for (let i = 0; i < 20 && rhino.mood !== 'charging'; i++) {
      w.setMove({ x: i % 2 ? 1 : -1, y: 0 });
      run(w, 200);
    }
    expect(rhino.mood).toBe('charging');
    w.setMove({ x: 0, y: 0 });
    run(w, 2000);
    expect(rhino.mood).not.toBe('charging');
    expect(w.lives).toBe(3);
  });

  it('buffalo cannot turn quickly', () => {
    const w = emptyPark(4);
    put(w.explorer, 15, 30);
    w.animals.forEach((a) => {
      pose(a, { x: 3, y: 3 });
      a.calmMs = 1e9;
    });
    const buffalo = animal(w, 'buffalo');
    pose(buffalo, { x: 15, y: 25 });
    buffalo.alertness = 1;
    run(w, 16);
    expect(buffalo.mood).toBe('charging');
    w.explorer.x = 24;
    run(w, 3000);
    expect(w.lives).toBe(3);
  });

  it('leopard hides out of reach of the camera and climbs down again', () => {
    const w = trails(2);
    const leopard = animal(w, 'leopard');
    pose(leopard, { x: 7.5, y: 16.5 });
    w.explorer.facing = { x: 0, y: -1 };
    animal(w, 'lion').calmMs = 1e9;
    put(animal(w, 'lion'), 1.5, 1.5);
    leopard.facing = { x: 0, y: -1 };
    put(w.explorer, 1.5, 17.5);
    leopard.hideMs = 0;
    run(w, 200);
    expect(leopard.hidden).toBe(true);
    put(w.explorer, 7.5, 17.5);
    leopard.calmMs = 1e9;
    expect(w.takePhoto()).toBeNull();
    put(w.explorer, 1.5, 1.5);
    run(w, 6000);
    expect(leopard.hidden).toBe(false);
  });
});

describe('winning and losing', () => {
  it('knows the targets per level', () => {
    expect(targetsForLevel(1)).toEqual(['lion']);
    expect(targetsForLevel(3)).toEqual(['lion', 'leopard', 'elephant']);
    expect(targetsForLevel(9)).toHaveLength(5);
  });

  it('wins once every target has a sharp photo', () => {
    const { w, lion } = faceOff(5.8);
    expect(w.takePhoto()!.rating).toBe('blurry');
    expect(w.over).toBe(false);
    lion.y = 28;
    w.takePhoto();
    expect(w.over).toBe(true);
    expect(w.won).toBe(true);
    expect(photographed(w.photos)).toEqual(['lion']);
    expect(run(w, 16)).toEqual([{ type: 'allPhotographed' }]);
    expect(w.takePhoto()).toBeNull();
  });

  it('ends at sunset', () => {
    const { w } = faceOff();
    animal(w, 'lion').calmMs = 1e9;
    expect(run(w, ROUND.durationMs - 100)).toEqual([]);
    expect(run(w, 1000)).toEqual([{ type: 'sunset' }]);
    expect(w.over).toBe(true);
    expect(w.won).toBe(false);
    expect(w.timeLeftMs).toBe(0);
    expect(run(w, 1000)).toEqual([]);
  });

  it('ends when the film runs out', () => {
    const { w } = faceOff(5.8);
    for (let i = 0; i < 10; i++) expect(w.takePhoto()).not.toBeNull();
    expect(w.over).toBe(true);
    expect(w.won).toBe(false);
    expect(run(w, 16)).toEqual([{ type: 'sunset' }]);
  });

  it('is game over after the third hit', () => {
    const { w, lion } = faceOff(3);
    const events: GameEvent[] = [];
    for (let i = 0; i < 3; i++) {
      w.explorer.invulnerableMs = 0;
      pose(lion, { x: 15, y: 29.5 });
      lion.mood = 'charging';
      lion.chargeLeftMs = 1000;
      events.push(...run(w, 16));
    }
    expect(events.map((e) => e.type)).toEqual(['hit', 'hit', 'hit', 'gameOver']);
    expect(w.lives).toBe(0);
    expect(w.over).toBe(true);
  });
});
