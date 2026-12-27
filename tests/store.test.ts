import { describe, expect, it } from 'vitest';
import { createStore, parseSave, SAVE_KEY } from '../src/ui/store';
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
const fresh = { version: 1, bestScore: { trails: 0, park: 0 }, album: {}, muted: false };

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
      version: 1,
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
