import { describe, expect, it } from 'vitest';
import { isNickname } from '../src/online/names';
import { createStore, parseSave, SAVE_KEY, unlockedParks } from '../src/ui/store';
import type { PhotoResult } from '../src/shared/types';

function memory(initial?: string) {
  const map = new Map<string, string>(initial === undefined ? [] : [[SAVE_KEY, initial]]);
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
  };
}
const photo = (score: number, rating: PhotoResult['rating'] = 'good'): PhotoResult => ({
  animal: 'lion', rating, score, distance: 2, mood: 'roaming', facingCamera: false,
});
const fresh = {
  version: 1, bestScore: { trails: 0, park: 0 }, album: {}, muted: false,
  speed: 1, night: false, park: 'savanna', wins: [], nickname: null, daily: null,
};

describe('save store', () => {
  it('starts empty', () => {
    expect(createStore(memory()).get()).toEqual(fresh);
  });

  it('persists across instances', () => {
    const storage = memory();
    const a = createStore(storage);
    a.recordPhoto(photo(300, 'great'));
    a.recordScore('park', 900);
    a.setMuted(true);
    expect(createStore(storage).get()).toEqual({
      ...fresh,
      bestScore: { trails: 0, park: 900 },
      album: { lion: { rating: 'great', score: 300 } },
      muted: true,
    });
  });

  it('keeps only the best photo per animal', () => {
    const store = createStore(memory());
    store.recordPhoto(photo(500, 'cover'));
    store.recordPhoto(photo(100, 'blurry'));
    expect(store.get().album.lion).toEqual({ rating: 'cover', score: 500 });
  });

  it('reports a new best only when the score beats the old one', () => {
    const store = createStore(memory());
    expect(store.recordScore('trails', 0)).toBe(false);
    expect(store.recordScore('trails', 100)).toBe(true);
    expect(store.recordScore('trails', 100)).toBe(false);
    expect(store.recordScore('trails', NaN)).toBe(false);
    expect(store.get().bestScore.trails).toBe(100);
  });

  it('tolerates corrupt data', () => {
    for (const raw of ['', '{', 'null', '5', '"x"', '[]', '{"version":2,"muted":true}']) {
      expect(parseSave(raw)).toEqual(fresh);
    }
    const partial = JSON.stringify({
      version: 1,
      bestScore: { trails: 'lots', park: 20 },
      album: { lion: { rating: 'superb', score: 1 }, rhino: { rating: 'good', score: 7 }, dog: {} },
      muted: 'yes',
    });
    expect(parseSave(partial)).toEqual({
      ...fresh,
      bestScore: { trails: 0, park: 20 },
      album: { rhino: { rating: 'good', score: 7 } },
    });
  });

  it('works when storage throws or is missing', () => {
    const blocked = {
      getItem: (): string => { throw new Error('SecurityError'); },
      setItem: (): void => { throw new Error('QuotaExceeded'); },
    };
    for (const storage of [blocked, null]) {
      const store = createStore(storage);
      expect(store.recordScore('trails', 10)).toBe(true);
      expect(store.get().bestScore.trails).toBe(10);
    }
  });
});

describe('saves from the first release', () => {
  /** Exactly what the released game wrote to localStorage. */
  const released = JSON.stringify({
    version: 1,
    bestScore: { trails: 2310, park: 4120 },
    album: { lion: { rating: 'cover', score: 1980 }, rhino: { rating: 'good', score: 420 } },
    muted: true,
  });

  it('keeps the album and best scores, through later writes too', () => {
    const storage = memory(released);
    const store = createStore(storage);
    store.setSpeed(0.8);
    store.recordWin('savanna');
    store.startDaily('2026-12-27');
    store.nickname();
    store.recordPhoto(photo(50, 'blurry'));
    const saved = createStore(storage).get();
    expect(saved.bestScore).toEqual({ trails: 2310, park: 4120 });
    expect(saved.album).toEqual({ lion: { rating: 'cover', score: 1980 }, rhino: { rating: 'good', score: 420 } });
    expect(saved.muted).toBe(true);
    expect(saved.version).toBe(1);
  });

  it('keeps the best rating even when a combo shot outscores it', () => {
    const store = createStore(memory(released));
    store.recordPhoto(photo(5000, 'good'));
    expect(store.get().album.lion).toEqual({ rating: 'cover', score: 5000 });
  });
});

describe('unlocks, nickname and daily try', () => {
  it('opens one park per win, in order', () => {
    const store = createStore(memory());
    store.setPark('mara');
    expect(store.get().park).toBe('savanna');
    expect(store.recordWin('savanna')).toBe('mara');
    expect(store.recordWin('savanna')).toBeNull();
    store.setPark('mara');
    expect(store.get().park).toBe('mara');
    expect(store.recordWin('mara')).toBe('amboseli');
    expect(unlockedParks(store.get().wins)).toEqual(['savanna', 'mara', 'amboseli']);
  });

  it('generates a nickname once and can reroll it', () => {
    const storage = memory();
    const name = createStore(storage).nickname();
    expect(isNickname(name)).toBe(true);
    expect(createStore(storage).nickname()).toBe(name);
    const store = createStore(storage);
    expect(store.rerollNickname()).toBe(store.nickname());
  });

  it('records one daily score only', () => {
    const storage = memory();
    const store = createStore(storage);
    store.startDaily('2026-12-27');
    expect(createStore(storage).get().daily).toEqual({ date: '2026-12-27', score: null });
    store.finishDaily('2026-12-27', 900);
    store.finishDaily('2026-12-27', 5000);
    expect(store.get().daily).toEqual({ date: '2026-12-27', score: 900 });
  });
});
