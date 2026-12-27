import { ANIMALS, type AnimalId, type PhotoResult, type Rating } from '../shared/types';
import type { SaveData, SaveStore } from '../shared/services';

export const SAVE_KEY = 'safari-adventure-save';
type Storageish = Pick<Storage, 'getItem' | 'setItem'>;

const RATINGS: readonly Rating[] = ['blurry', 'good', 'great', 'cover'];

const empty = (): SaveData => ({ version: 1, bestScore: { trails: 0, park: 0 }, album: {}, muted: false });
const isScore = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;
const obj = (v: unknown): Record<string, unknown> =>
  typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {};

/** Keeps whatever is valid in a stored save and drops the rest. */
export function parseSave(raw: string | null): SaveData {
  const data = empty();
  if (!raw) return data;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return data;
  }
  const root = obj(parsed);
  if (root.version !== 1) return data;
  const best = obj(root.bestScore);
  if (isScore(best.trails)) data.bestScore.trails = best.trails;
  if (isScore(best.park)) data.bestScore.park = best.park;
  const album = obj(root.album);
  for (const id of ANIMALS) {
    const { rating, score } = obj(album[id]);
    if (RATINGS.includes(rating as Rating) && isScore(score)) {
      data.album[id] = { rating: rating as Rating, score };
    }
  }
  data.muted = root.muted === true;
  return data;
}

function browserStorage(): Storageish | null {
  try {
    return globalThis.localStorage ?? null; // the getter itself throws when storage is blocked
  } catch {
    return null;
  }
}

/** Saves to localStorage; if that is unavailable the game still works for the session. */
export function createStore(storage: Storageish | null = browserStorage()): SaveStore {
  let data = empty();
  try {
    data = parseSave(storage?.getItem(SAVE_KEY) ?? null);
  } catch {
    // unreadable storage: start fresh
  }

  const persist = (): void => {
    try {
      storage?.setItem(SAVE_KEY, JSON.stringify(data));
    } catch {
      // blocked or full: keep the in-memory copy
    }
  };

  return {
    get: () => ({
      ...data,
      bestScore: { ...data.bestScore },
      album: { ...data.album } as Partial<Record<AnimalId, { rating: Rating; score: number }>>,
    }),
    recordPhoto(photo: PhotoResult) {
      if (!isScore(photo.score)) return;
      const old = data.album[photo.animal];
      if (old && old.score >= photo.score) return;
      data.album[photo.animal] = { rating: photo.rating, score: photo.score };
      persist();
    },
    recordScore(mode, score) {
      if (!isScore(score) || score <= data.bestScore[mode]) return false;
      data.bestScore[mode] = score;
      persist();
      return true;
    },
    setMuted(muted) {
      data.muted = muted;
      persist();
    },
  };
}
