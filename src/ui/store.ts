import { generateNickname, isNickname } from '../online/names';
import { ANIMALS, type AnimalId, type ParkId, type PhotoResult, type Rating } from '../shared/types';
import type { SaveData, SaveStore } from '../shared/services';

export const SAVE_KEY = 'safari-adventure-save';
type Storageish = Pick<Storage, 'getItem' | 'setItem'>;

const RATINGS: readonly Rating[] = ['blurry', 'good', 'great', 'cover'];
/** Parks open one at a time, by winning a safari in the one before. */
export const PARK_ORDER: readonly ParkId[] = ['savanna', 'mara', 'amboseli', 'tsavo', 'nakuru'];
export const unlockedParks = (wins: readonly ParkId[]): ParkId[] =>
  PARK_ORDER.filter((_, i) => i === 0 || wins.includes(PARK_ORDER[i - 1]!));

export const MIN_SPEED = 0.6;

const empty = (): SaveData => ({
  version: 1, bestScore: { trails: 0, park: 0 }, album: {}, muted: false,
  speed: 1, night: false, park: 'savanna', wins: [], nickname: null, daily: null,
});
const isScore = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;
const isDate = (d: unknown): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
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
  if (isScore(root.speed)) data.speed = Math.min(1, Math.max(MIN_SPEED, root.speed));
  data.night = root.night === true;
  if (Array.isArray(root.wins)) data.wins = PARK_ORDER.filter((p) => (root.wins as unknown[]).includes(p));
  if (unlockedParks(data.wins).includes(root.park as ParkId)) data.park = root.park as ParkId;
  if (isNickname(root.nickname)) data.nickname = root.nickname;
  const daily = obj(root.daily);
  if (isDate(daily.date)) data.daily = { date: daily.date, score: isScore(daily.score) ? daily.score : null };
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

  const newName = (): string => {
    data.nickname = generateNickname();
    persist();
    return data.nickname;
  };

  return {
    get: () => ({
      ...data,
      bestScore: { ...data.bestScore },
      album: { ...data.album } as Partial<Record<AnimalId, { rating: Rating; score: number }>>,
      wins: [...data.wins],
      daily: data.daily && { ...data.daily },
    }),
    /** The best score and the best rating are kept separately: a combo can outscore a cover. */
    recordPhoto(photo: PhotoResult) {
      if (!isScore(photo.score)) return;
      const old = data.album[photo.animal];
      const rating = old && RATINGS.indexOf(old.rating) > RATINGS.indexOf(photo.rating) ? old.rating : photo.rating;
      const score = Math.max(old?.score ?? 0, photo.score);
      if (old && old.rating === rating && old.score === score) return;
      data.album[photo.animal] = { rating, score };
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
    setSpeed(speed) {
      if (!Number.isFinite(speed)) return;
      data.speed = Math.min(1, Math.max(MIN_SPEED, speed));
      persist();
    },
    setNight(night) {
      data.night = night;
      persist();
    },
    setPark(park) {
      if (!unlockedParks(data.wins).includes(park)) return;
      data.park = park;
      persist();
    },
    recordWin(park) {
      if (data.wins.includes(park)) return null;
      const before = unlockedParks(data.wins);
      data.wins.push(park);
      persist();
      return unlockedParks(data.wins).find((p) => !before.includes(p)) ?? null;
    },
    nickname: () => data.nickname ?? newName(),
    rerollNickname: newName,
    startDaily(date) {
      data.daily = { date, score: null };
      persist();
    },
    finishDaily(date, score) {
      if (data.daily?.date !== date || data.daily.score !== null) return;
      data.daily.score = score;
      persist();
    },
  };
}
