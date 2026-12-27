import { describe, expect, it } from 'vitest';
import { createDailyWorld, createParkWorld, createTrailsWorld, dailyChallenge } from '../src/core';
import { COMBO, DUST, FRUIT, HERD, MISSIONS, NIGHT, PARKS, PHOTO, ROUND } from '../src/core/config';
import { MAX_SCORE } from '../src/online/boards';
import { TRAIL_MAPS } from '../src/core/maps';
import { evaluateShot } from '../src/core/photo';
import type { Park } from '../src/core/park';
import { Trails } from '../src/core/trails';
import { THEMED_PARKS, type GameEvent, type MissionId, type WorldBase } from '../src/shared/types';
import { animal, emptyPark, pose, put, rng } from './helpers';

/** Run `ms` of real time in frames, collecting events. */
function run(w: WorldBase, ms: number, frame = 16): GameEvent[] {
  const events: GameEvent[] = [];
  for (let t = 0; t < ms && !w.over; t += frame) events.push(...w.update(frame));
  return events;
}
const types = (events: GameEvent[]) => events.map((e) => e.type);
const inner = <T>(w: object) => w as T;
const still = (w: object) => (inner<{ roam(): void }>(w).roam = () => {});

/** An empty park, explorer at (15,30) looking up, everyone else far away and oblivious. */
function scene(level = 1, mission: MissionId | false = false, night = false) {
  const w = emptyPark(level, 1, { mission, night });
  put(w.explorer, 15, 30);
  w.animals.forEach((a, i) => {
    pose(a, { x: 3 + i * 3, y: 3 }, { x: 0, y: -1 });
    a.calmMs = 1e9;
  });
  still(w);
  const lion = animal(w, 'lion');
  pose(lion, { x: 15, y: 27 });
  lion.calmMs = 1e9;
  return { w, lion };
}

describe('fruit', () => {
  it('is limited, lands ahead and draws the nearest animal to eat it', () => {
    const { w, lion } = scene();
    pose(lion, { x: 21, y: 26 }, { x: 1, y: 0 });
    inner<{ roam?: unknown }>(w).roam = () => {};
    expect(w.throwFruit()).toBe(true);
    expect(w.fruitLeft).toBe(FRUIT.supply - 1);
    expect(w.fruit[0]).toMatchObject({ x: 15, y: 26.5, progress: 0, eater: null });
    const events = run(w, 6000);
    expect(types(events)).toEqual(['fruitThrown', 'fruitLanded', 'eating']);
    expect(lion.mood).toBe('eating');
    expect(w.fruit[0]).toMatchObject({ progress: 1, eater: 'lion' });
    // It now faces the fruit, and so the player beyond it.
    w.explorer.facing = { x: 1, y: 0 };
    w.explorer.x = lion.x - 2;
    w.explorer.y = lion.y;
    expect(w.aim()?.photo.mood).toBe('eating');
    run(w, FRUIT.eatMs + 100);
    expect(w.fruit).toHaveLength(0);
    expect(lion.mood).toBe('roaming');
  });

  it('runs out, stops a charge and vanishes if nobody comes', () => {
    const { w, lion } = scene();
    lion.mood = 'charging';
    lion.chargeLeftMs = 3000;
    lion.y = 22;
    w.throwFruit();
    run(w, 600);
    expect(lion.mood).not.toBe('charging');
    w.throwFruit();
    w.throwFruit();
    expect(w.throwFruit()).toBe(false);
    lion.x = 2;
    lion.y = 2;
    put(w.explorer, 25, 35);
    run(w, FRUIT.eatMs + FRUIT.seekMs + FRUIT.lifeMs + 2000);
    expect(w.fruit).toHaveLength(0);
  });

  it('stops short of a wall on the trails and is reached along them', () => {
    const w = new Trails(1, rng(1), { mission: false });
    const lion = animal(w, 'lion');
    lion.calmMs = 1e9;
    w.queueDir('down'); // blocked: turns the explorer only
    w.update(16);
    w.throwFruit();
    expect(w.fruit[0]).toMatchObject({ x: 7.5, y: 17.5 });
    put(w.explorer, 1.5, 1.5);
    pose(lion, { x: 1.5, y: 17.5 });
    put(lion, 7.5, 15.5);
    lion.calmMs = 1e9;
    expect(types(run(w, 9000))).toContain('eating');
  });
});

describe('elephants and bushes', () => {
  it('crushes bushes in the park, which then stop blocking', () => {
    const { w } = scene(3);
    const elephant = animal(w, 'elephant');
    pose(elephant, { x: 10, y: 20 }, { x: 1, y: 0 });
    elephant.calmMs = 1e9;
    const bush = { kind: 'bush' as const, x: 12, y: 20, radius: 0.7 };
    w.props.push(bush);
    inner<{ solids: unknown[] }>(w).solids.push(bush);
    expect(w.canSee({ x: 12, y: 18 }, { x: 12, y: 22 })).toBe(false);
    delete inner<{ roam?: unknown }>(w).roam;
    inner<{ plans: Map<unknown, unknown> }>(w).plans.set(elephant, { target: { x: 14, y: 20 }, ms: 9000, stuckMs: 0 });
    expect(run(w, 4000)).toContainEqual({ type: 'bushCrushed', x: 12, y: 20 });
    expect(w.props).not.toContain(bush);
    expect(w.canSee({ x: 12, y: 18 }, { x: 12, y: 22 })).toBe(true);
  });

  it('opens a bushed trail when the elephant gets there', () => {
    const w = new Trails(3, rng(1), { mission: false });
    expect(w.bushes.has('10,2')).toBe(true);
    for (const a of w.animals) a.calmMs = 1e9;
    const elephant = animal(w, 'elephant');
    put(elephant, 10.5, 1.5);
    const events = run(w, 300);
    expect(events).toContainEqual({ type: 'bushCrushed', x: 10.5, y: 2.5 });
    expect(w.bushes.has('10,2')).toBe(false);
  });

  it('keeps every trail map complete with its bushes standing', () => {
    for (const map of TRAIL_MAPS) expect(map.join('').split('B').length - 1).toBeGreaterThanOrEqual(3);
  });
});

describe('combos', () => {
  it('multiplies sharp shots of different animals and resets on a blurry one', () => {
    const { w, lion } = scene(3);
    const first = w.takePhoto()!;
    expect(first.combo).toBeUndefined();
    const leopard = animal(w, 'leopard');
    put(lion, 2, 2);
    put(leopard, 15, 27);
    const second = w.takePhoto()!;
    expect(second.combo).toBe(2);
    expect(w.combo).toBe(2);
    const plain = evaluateShot({
      animal: 'leopard', distance: 3, offCentre: 0, mood: 'roaming', facingCamera: false, repeat: false,
    });
    expect(Math.abs(second.score - plain.score * 1.5)).toBeLessThanOrEqual(10);
    expect(w.update(0).find((e) => e.type === 'combo')).toMatchObject({ count: 2 });
    put(leopard, 15, 24.2);
    expect(w.takePhoto()!.rating).toBe('blurry');
    expect(w.combo).toBe(0);
    put(leopard, 15, 27);
    expect(w.takePhoto()!.combo).toBeUndefined();
  });
});

describe('missions', () => {
  it('has one per round, chosen by the seed, or none', () => {
    const w = createParkWorld(1, rng(4));
    expect(Object.keys(MISSIONS)).toContain(w.mission!.id);
    expect(createParkWorld(1, rng(4)).mission).toEqual(w.mission);
    expect(createParkWorld(1, rng(4), { mission: false }).mission).toBeNull();
  });

  it('pays for a resting lion', () => {
    const { w, lion } = scene(1, 'restingLion');
    lion.mood = 'resting';
    const photo = w.takePhoto()!;
    expect(w.score).toBe(photo.score + MISSIONS.restingLion.bonus);
    expect(w.mission!.status).toBe('done');
    expect(types(w.update(0))).toEqual(['mission', 'allPhotographed']);
  });

  it('pays for winning unseen, and fails once spotted', () => {
    const { w } = scene(1, 'unseen');
    w.takePhoto();
    expect(w.mission!.status).toBe('done');

    const spotted = scene(1, 'unseen');
    spotted.lion.facing = { x: 0, y: 1 };
    spotted.lion.calmMs = 0;
    expect(types(run(spotted.w, 1500))).toContain('missionFailed');
    spotted.w.takePhoto();
    expect(spotted.w.mission!.status).toBe('failed');
  });

  it.each<[MissionId, (s: ReturnType<typeof scene>) => void]>([
    ['grassShot', ({ w, lion }) => {
      w.props.push({ kind: 'grass', x: 15, y: 30, radius: 1 });
      lion.y = 28;
      w.update(16);
    }],
    ['charging', ({ lion }) => { lion.mood = 'charging'; }],
    ['fruitSnack', ({ lion }) => { lion.mood = 'eating'; }],
  ])('completes %s', (id, arrange) => {
    const s = scene(1, id);
    arrange(s);
    s.w.takePhoto();
    expect(s.w.mission!.status).toBe('done');
  });
});

describe('sleeping animals', () => {
  it('are stirred by someone walking close, not by someone standing', () => {
    const { w, lion } = scene();
    pose(lion, { x: 15, y: 28 }, { x: 0, y: -1 });
    lion.resting = true;
    run(w, 3000);
    expect(lion.alertness).toBe(0);
    for (let i = 0; i < 20 && lion.mood !== 'alert'; i++) {
      w.setMove({ x: i % 2 ? 1 : -1, y: 0 });
      run(w, 200);
    }
    expect(lion.mood).toBe('alert');
  });

  it('give no cover without showing their face', () => {
    const shot = { animal: 'lion', distance: 1.5, offCentre: 0, mood: 'resting', repeat: false } as const;
    expect(evaluateShot({ ...shot, facingCamera: false }).rating).toBe('great');
    expect(evaluateShot({ ...shot, facingCamera: true }).rating).toBe('cover');
  });
});

describe('night', () => {
  it('shortens animal sight and limits the camera to the torch', () => {
    const day = scene();
    const night = scene(1, false, true);
    expect(day.w.torch).toBeNull();
    expect(night.w.torch).toEqual(night.w.camera);
    expect(night.w.sightRange(night.lion)).toBeLessThan(day.w.sightRange(day.lion));
    night.lion.y = 25;
    day.lion.y = 25;
    expect(day.w.aim()).not.toBeNull();
    expect(night.w.aim()).toBeNull();
    night.lion.y = 27;
    day.lion.y = 27;
    expect(night.w.aim()!.photo.score).toBeGreaterThan(day.w.aim()!.photo.score);
  });
});

describe('speed', () => {
  it('slows the whole game and is kept within 0.6 to 1', () => {
    expect(createParkWorld(1, rng(1), { speed: 0.1 }).speed).toBe(0.6);
    expect(createParkWorld(1, rng(1), { speed: 3 }).speed).toBe(1);
    expect(createParkWorld(1, rng(1), { speed: NaN }).speed).toBe(1);
    const w = createParkWorld(1, rng(1), { speed: 0.6 });
    w.update(1000);
    expect(w.timeLeftMs).toBeCloseTo(90_000 - 600);
  });
});

describe('parks', () => {
  it.each(THEMED_PARKS)('%s builds on both parts', (park) => {
    for (let seed = 0; seed < 30; seed++) {
      const w = createParkWorld(1 + (seed % 5), rng(seed), { park });
      const theme = PARKS[park];
      expect(w.park).toBe(park);
      expect(w.river !== null).toBe(theme.river === true);
      expect(w.animals).toHaveLength(w.targets.length + theme.residents.length);
      expect(w.flocks).toHaveLength(theme.flocks ?? 0);
      expect(createTrailsWorld(1 + (seed % 5), rng(seed), { park }).park).toBe(park);
    }
  });

  it('wades only at a ford', () => {
    const w = createParkWorld(1, rng(2), { park: 'mara' });
    for (const a of w.animals) animal(w as Park, a.id).calmMs = 1e9;
    const river = w.river!;
    const bank = river.y + river.width / 2;
    for (const [x, crosses] of [[river.fords[0]!.x, true], [15, false]] as const) {
      put(w.explorer, x, bank + 1);
      w.setMove({ x: 0, y: -1 });
      run(w, 1800);
      expect(w.explorer.y < river.y - river.width / 2).toBe(crosses);
    }
  });

  it('warns of the herd, which bowls over whoever stays in its path', () => {
    const w = createParkWorld(1, rng(2), { park: 'mara' });
    for (const a of w.animals) animal(w as Park, a.id).calmMs = 1e9;
    while (w.herd!.state === 'away' && !w.over) w.update(100);
    expect(w.herd!.state).toBe('warning');
    put(w.explorer, w.herd!.x, w.river!.y);
    const after = run(w, HERD.warningMs + 6000);
    expect(types(after)).toContain('herd');
    expect(after).toContainEqual({ type: 'trampled', livesLeft: 2 });
    expect(w.lives).toBe(2);
    expect(w.herd!.state).toBe('away');
  });

  it('dust cuts sight both ways and then clears', () => {
    const w = createParkWorld(1, rng(3), { park: 'amboseli' });
    for (const a of w.animals) animal(w as Park, a.id).calmMs = 1e9;
    const lion = w.animals[0]!;
    const clear = { camera: w.camera.range, sight: w.sightRange(lion) };
    run(w, DUST.everyMs[1] + DUST.rampMs + 100);
    expect(w.dust).toBe(1);
    expect(w.camera.range).toBeCloseTo(clear.camera * DUST.camera);
    expect(w.sightRange(lion)).toBeLessThan(clear.sight);
    expect(types(run(w, DUST.forMs[1]))).toContain('dustEnd');
  });

  it('flamingos take off and alert the animals', () => {
    const w = createParkWorld(1, rng(2), { park: 'nakuru', mission: false });
    const flock = w.flocks[0]!;
    const lion = w.animals[0]!;
    run(w, 2100);
    put(lion, flock.x + 8, flock.y);
    put(w.explorer, flock.x, flock.y + 1.2);
    w.setMove({ x: 0, y: -1 });
    const events = run(w, 100);
    expect(types(events)).toEqual(expect.arrayContaining(['flamingos', 'alert']));
    expect(flock.airborne).toBe(true);
    expect(lion.alertness).toBeGreaterThan(0.3);
  });

  it('brings animals to drink', () => {
    let drank = false;
    for (let seed = 0; seed < 10 && !drank; seed++) {
      const w = createParkWorld(5, rng(seed), { park: 'amboseli' });
      put(w.explorer, 1, 39);
      for (let t = 0; t < 80_000 && !drank; t += 100) {
        w.update(100);
        drank = w.animals.some((a) => a.mood === 'drinking');
      }
    }
    expect(drank).toBe(true);
  });
});

describe('daily safari', () => {
  it('is the same for a date and differs between dates', () => {
    expect(dailyChallenge('2026-12-27')).toEqual(dailyChallenge('2026-12-27'));
    const days = Array.from({ length: 60 }, (_, i) => dailyChallenge(`day-${i}`));
    expect(new Set(days.map((d) => d.seed)).size).toBe(60);
    expect(new Set(days.map((d) => d.mode))).toEqual(new Set(['trails', 'park']));
    expect(new Set(days.map((d) => d.park))).toEqual(new Set(THEMED_PARKS));
    expect(new Set(days.map((d) => d.night))).toEqual(new Set([true, false]));
  });

  it.each(['2026-12-27', '2027-01-02', '2027-03-14'])('%s plays out the same at any frame rate', (date) => {
    const play = (frame: number) => {
      const w = createDailyWorld(dailyChallenge(date));
      for (let t = 0; t < 19_200; t += frame) w.update(frame);
      return JSON.stringify([w.animals, w.explorer, w.score, w.lives, w.timeLeftMs, w.mission]);
    };
    expect(play(16)).toBe(play(48));
    expect(play(16)).toBe(play(64));
  });
});

describe('leaderboard limit', () => {
  it('is above the richest possible round', () => {
    const shot = (PHOTO.baseScore + PHOTO.closeScore + PHOTO.centreScore) *
      (1 + PHOTO.facingScoreBonus + PHOTO.moodScoreBonus) * PHOTO.ratingScore.cover;
    // As if every shot were a first photo of its animal at the longest combo.
    const photos = ROUND.film * shot * COMBO.max * NIGHT.scoreFactor;
    const mission = Math.max(...Object.values(MISSIONS).map((m) => m.bonus));
    const dots = Math.max(...TRAIL_MAPS.map((map) => [...map.join('')].filter((c) => c === '.').length));
    expect(MAX_SCORE).toBeGreaterThanOrEqual(photos + mission + dots * ROUND.dotScore);
  });
});
