import { MAX_SCORE } from '../../src/online/boards.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import handler from '../../api/scores.js';

const NAME = 'Swift Gazelle 42';
type Command = (string | number)[];

let commands: Command[];
let posts: number;

/** Stands in for Upstash's /multi-exec endpoint. */
const redisFetch = vi.fn(async (_url: string, init: RequestInit) => {
  const batch = JSON.parse(init.body as string) as Command[];
  commands.push(...batch);
  const result = (command: Command) => {
    switch (command[0]) {
      case 'INCR': return ++posts;
      case 'ZSCORE': return '900';
      case 'ZREVRANK': return 1;
      case 'ZRANGE': return ['Brave Lion 10', '1200', NAME, '900'];
      default: return 'OK';
    }
  };
  return Response.json(batch.map((command) => ({ result: result(command) })));
});

beforeEach(() => {
  commands = [];
  posts = 0;
  redisFetch.mockClear();
  vi.stubGlobal('fetch', redisFetch);
  vi.stubEnv('KV_REST_API_URL', 'https://redis.example');
  vi.stubEnv('KV_REST_API_TOKEN', 'secret');
  vi.stubEnv('UPSTASH_REDIS_REST_URL', '');
  vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '');
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-27T12:00:00Z'));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const get = (board: string) => handler.fetch(new Request(`https://game.example/api/scores?board=${board}`));
const post = (body: unknown, headers: Record<string, string> = {}) =>
  handler.fetch(new Request('https://game.example/api/scores', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-real-ip': '203.0.113.7', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }));
const valid = { board: 'park', name: NAME, score: 900 };

describe('GET', () => {
  it('returns the top of a board', async () => {
    const response = await get('park');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      entries: [{ name: 'Brave Lion 10', score: 1200 }, { name: NAME, score: 900 }],
    });
    expect(commands).toEqual([['ZRANGE', 'safari:board:park', 0, 19, 'REV', 'WITHSCORES']]);
  });

  it('serves recent daily boards only', async () => {
    expect((await get('daily-2026-12-20')).status).toBe(200);
    expect((await get('daily-2026-12-28')).status).toBe(200);
    for (const board of ['daily-2026-12-19', 'daily-2026-12-29', 'daily-2026-02-30', 'daily-x', 'other']) {
      expect((await get(board)).status, board).toBe(400);
    }
  });
});

describe('POST', () => {
  it('stores the best score per name and returns the standing', async () => {
    const response = await post(valid);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ best: 900, rank: 2, top: [{ score: 1200 }, { score: 900 }] });
    expect(commands).toContainEqual(['ZADD', 'safari:board:park', 'GT', 900, NAME]);
    expect(commands.some((c) => c[0] === 'EXPIREAT')).toBe(false);
  });

  it('expires daily boards', async () => {
    await post({ ...valid, board: 'daily-2026-12-27' });
    expect(commands).toContainEqual(
      ['EXPIREAT', 'safari:board:daily-2026-12-27', Date.parse('2027-01-05T00:00:00Z') / 1000],
    );
  });

  it('rejects bad boards, names, scores and bodies', async () => {
    const bad = [
      { ...valid, board: 'daily-2026-12-25' },
      { ...valid, name: 'Amina from Nakuru' },
      { ...valid, name: `${NAME} x` },
      { ...valid, name: 'Swift Gazelle 7' },
      { ...valid, score: -1 },
      { ...valid, score: 1.5 },
      { ...valid, score: MAX_SCORE + 1 },
      { ...valid, score: '900' },
      'not json',
      null,
    ];
    for (const body of bad) expect((await post(body)).status, JSON.stringify(body)).toBe(400);
    expect(commands.some((c) => c[0] === 'ZADD')).toBe(false);
  });

  it('caps the body size and requires JSON', async () => {
    expect((await post({ ...valid, padding: 'x'.repeat(300) })).status).toBe(413);
    expect((await post(valid, { 'content-type': 'text/plain' })).status).toBe(415);
    expect(commands.some((c) => c[0] === 'ZADD')).toBe(false);
  });

  it('rate-limits by a hashed address that expires', async () => {
    posts = 30;
    const response = await post(valid);
    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBe('60');
    const [set] = commands;
    expect(set).toEqual(['SET', expect.stringMatching(/^safari:rate:[0-9a-f]{32}$/), 0, 'EX', 60, 'NX']);
    expect(JSON.stringify(commands)).not.toContain('203.0.113.7');
  });
});

describe('service', () => {
  it('accepts the Upstash variable names', async () => {
    vi.stubEnv('KV_REST_API_URL', '');
    vi.stubEnv('KV_REST_API_TOKEN', '');
    vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://other.example/');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'token');
    expect((await get('park')).status).toBe(200);
    expect(redisFetch.mock.calls[0][0]).toBe('https://other.example/multi-exec');
  });

  it('says so when unconfigured, and when Redis fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    redisFetch.mockResolvedValueOnce(Response.json([{ error: 'ERR' }]));
    expect((await get('park')).status).toBe(502);
    redisFetch.mockRejectedValueOnce(new Error('offline'));
    expect((await post(valid)).status).toBe(502);
    vi.stubEnv('KV_REST_API_TOKEN', '');
    expect((await get('park')).status).toBe(503);
  });

  it('allows only GET and POST', async () => {
    const response = await handler.fetch(new Request('https://game.example/api/scores', { method: 'DELETE' }));
    expect(response.status).toBe(405);
  });
});
