import { describe, expect, it, vi } from 'vitest';
import {
  createLeaderboard, dailyBoard, generateNickname, isNickname, NICKNAME_ADJECTIVES, NICKNAME_ANIMALS,
} from '../src/online';

const NAME = 'Swift Gazelle 42';
const answering = (response: () => Response) => vi.fn<typeof fetch>(async () => response());

describe('nicknames', () => {
  it('generates only valid names', () => {
    for (const n of [0, 0.5, 0.999999]) expect(isNickname(generateNickname(() => n))).toBe(true);
    for (let i = 0; i < 200; i++) expect(isNickname(generateNickname())).toBe(true);
  });

  it('has no repeated words', () => {
    for (const words of [NICKNAME_ADJECTIVES, NICKNAME_ANIMALS]) {
      expect(new Set(words).size).toBe(words.length);
    }
  });
});

describe('leaderboard client', () => {
  it('names daily boards by the UTC date', () => {
    expect(dailyBoard(new Date('2026-12-27T23:30:00Z'))).toBe('daily-2026-12-27');
  });

  it('submits and reads scores, dropping entries with other names', async () => {
    const entries = [{ name: NAME, score: 900 }, { name: 'rude words', score: 999 }];
    const send = answering(() => Response.json({ best: 900, rank: 1, top: entries }));
    expect(await createLeaderboard({ fetch: send }).submit('park', NAME, 900))
      .toEqual({ best: 900, rank: 1, top: [{ name: NAME, score: 900 }] });
    expect(send.mock.calls[0][0]).toBe('/api/scores');
    expect(JSON.parse(send.mock.calls[0][1]?.body as string)).toEqual({ board: 'park', name: NAME, score: 900 });

    const read = answering(() => Response.json({ entries }));
    expect(await createLeaderboard({ fetch: read }).top('trails')).toEqual([{ name: NAME, score: 900 }]);
    expect(read.mock.calls[0][0]).toBe('/api/scores?board=trails');
  });

  it.each([
    ['unconfigured', () => Response.json({ error: 'x' }, { status: 503 })],
    ['missing', () => new Response('not found', { status: 404 })],
    ['an HTML page', () => new Response('<!doctype html>')],
    ['nonsense', () => Response.json(null)],
    ['offline', () => { throw new TypeError('offline'); }],
  ])('resolves to null when the service is %s', async (_, response) => {
    const board = createLeaderboard({ fetch: answering(response) });
    expect(await board.top('park')).toBeNull();
    expect(await board.submit('park', NAME, 10)).toBeNull();
  });

  it('gives up after the timeout, even if fetch never settles', async () => {
    const never = vi.fn<typeof fetch>(() => new Promise(() => {}));
    expect(await createLeaderboard({ fetch: never, timeoutMs: 5 }).top('park')).toBeNull();
    expect(never.mock.calls[0][1]?.signal?.aborted).toBe(true);
  });
});
