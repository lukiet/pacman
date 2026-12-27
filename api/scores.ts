/// <reference types="node" />
/**
 * Leaderboard service: GET /api/scores?board=park and POST /api/scores {board, name, score}.
 * Scores come from the player's browser and can be faked; the checks here only keep the
 * board tidy and safe for children. See docs/leaderboard.md.
 */
import { dailyStart, isScore, TOP_SIZE, type Entry } from '../src/online/boards.js';
import { isNickname } from '../src/online/names.js';

const DAY_MS = 86_400_000;
const MAX_BODY_BYTES = 256;
/** Scores kept per board; lower ones are dropped. */
const KEPT = 500;
/** Score posts allowed per address in each window. Generous, as a class may share one address. */
const RATE_LIMIT = 30;
const RATE_WINDOW_S = 60;
const PAST_DAYS_READABLE = 7;
const DAILY_LIFETIME_DAYS = 9;

interface Store {
  url: string;
  token: string;
}

function findStore(): Store | null {
  const env = process.env;
  const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL;
  const token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url: url.replace(/\/+$/, ''), token } : null;
}

type Command = (string | number)[];

/** Runs the commands as one transaction. */
async function redis(store: Store, commands: Command[]): Promise<unknown[]> {
  const response = await fetch(`${store.url}/multi-exec`, {
    method: 'POST',
    headers: { authorization: `Bearer ${store.token}`, 'content-type': 'application/json' },
    body: JSON.stringify(commands),
    signal: AbortSignal.timeout(3000),
  });
  if (!response.ok) throw new Error(`Redis answered ${response.status}`);
  const replies = (await response.json()) as { result?: unknown; error?: string }[];
  return replies.map((reply) => {
    if (reply.error) throw new Error(reply.error);
    return reply.result;
  });
}

function reply(status: number, body: object, headers: Record<string, string> = {}): Response {
  return Response.json(body, { status, headers: { 'cache-control': 'no-store', ...headers } });
}

const fail = (status: number, error: string, headers?: Record<string, string>) =>
  reply(status, { error }, headers);

/** A daily board is accepted from `pastDays` ago until tomorrow, to allow for time zones. */
function isBoard(board: unknown, pastDays: number): board is string {
  if (board === 'trails' || board === 'park') return true;
  if (typeof board !== 'string') return false;
  const start = dailyStart(board);
  if (start === null) return false;
  const today = Math.floor(Date.now() / DAY_MS) * DAY_MS;
  return start >= today - pastDays * DAY_MS && start <= today + DAY_MS;
}

const key = (board: string) => `safari:board:${board}`;

const readTop = (board: string): Command => ['ZRANGE', key(board), 0, TOP_SIZE - 1, 'REV', 'WITHSCORES'];

/** Turns [name, score, name, score, ...] into entries. */
function toEntries(flat: unknown): Entry[] {
  const list = flat as (string | number)[];
  const entries: Entry[] = [];
  for (let i = 0; i + 1 < list.length; i += 2) {
    entries.push({ name: String(list[i]), score: Number(list[i + 1]) });
  }
  return entries;
}

/** Keyed hash, so addresses are never stored and cannot be recovered without the store token. */
async function hashAddress(request: Request, secret: string): Promise<string> {
  const address =
    request.headers.get('x-real-ip') ??
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() ??
    'unknown';
  const text = new TextEncoder();
  const hmacKey = await crypto.subtle.importKey(
    'raw', text.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
  const digest = await crypto.subtle.sign('HMAC', hmacKey, text.encode(address));
  return Array.from(new Uint8Array(digest).slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** The body as text, or null once it passes the size cap. */
async function readBody(request: Request): Promise<string | null> {
  if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES) return null;
  if (!request.body) return '';
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let body = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return body + decoder.decode();
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    body += decoder.decode(value, { stream: true });
  }
}

async function getScores(request: Request, store: Store): Promise<Response> {
  const board = new URL(request.url).searchParams.get('board');
  if (!isBoard(board, PAST_DAYS_READABLE)) return fail(400, 'unknown board');
  const [flat] = await redis(store, [readTop(board)]);
  // Cached briefly at the edge to spare the database.
  return reply(200, { entries: toEntries(flat) }, { 'cache-control': 'public, max-age=0, s-maxage=5' });
}

async function postScore(request: Request, store: Store): Promise<Response> {
  // Requiring JSON stops other websites posting from their visitors' browsers.
  if (!request.headers.get('content-type')?.startsWith('application/json')) return fail(415, 'send JSON');

  const limitKey = `safari:rate:${await hashAddress(request, store.token)}`;
  const [, count] = await redis(store, [
    ['SET', limitKey, 0, 'EX', RATE_WINDOW_S, 'NX'],
    ['INCR', limitKey],
  ]);
  if (Number(count) > RATE_LIMIT) {
    return fail(429, 'too many scores, try again soon', { 'retry-after': String(RATE_WINDOW_S) });
  }

  const text = await readBody(request);
  if (text === null) return fail(413, 'body too large');
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return fail(400, 'invalid JSON');
  }
  const { board, name, score } = (body ?? {}) as Record<string, unknown>;
  if (!isBoard(board, 1)) return fail(400, 'unknown board');
  if (!isNickname(name)) return fail(400, 'unknown name');
  if (!isScore(score)) return fail(400, 'invalid score');

  const start = dailyStart(board);
  const expiry: Command[] =
    start === null ? [] : [['EXPIREAT', key(board), (start + DAILY_LIFETIME_DAYS * DAY_MS) / 1000]];
  const results = await redis(store, [
    ['ZADD', key(board), 'GT', score, name], // GT: only ever raises this name's score
    ['ZREMRANGEBYRANK', key(board), 0, -(KEPT + 1)],
    ...expiry,
    ['ZSCORE', key(board), name],
    ['ZREVRANK', key(board), name],
    readTop(board),
  ]);
  const [best, rank, flat] = results.slice(-3);
  return reply(200, {
    best: best === null ? score : Number(best),
    rank: rank === null ? null : Number(rank) + 1,
    top: toEntries(flat),
  });
}

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'GET' && request.method !== 'POST') {
      return fail(405, 'method not allowed', { allow: 'GET, POST' });
    }
    const store = findStore();
    if (!store) return fail(503, 'leaderboard not configured');
    try {
      return await (request.method === 'GET' ? getScores(request, store) : postScore(request, store));
    } catch (error) {
      console.error('leaderboard:', error instanceof Error ? error.message : error);
      return fail(502, 'leaderboard unavailable');
    }
  },
};
