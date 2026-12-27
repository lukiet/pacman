/**
 * Online leaderboard client. It is an optional extra: every call resolves to null when the
 * service is missing, unconfigured, slow or broken, and never rejects. See docs/leaderboard.md.
 */
import { isScore, type Board, type Entry } from './boards';
import { isNickname } from './names';

export { dailyBoard, MAX_SCORE, TOP_SIZE, type Board, type Entry } from './boards';
export { generateNickname, isNickname, NICKNAME_ADJECTIVES, NICKNAME_ANIMALS } from './names';

export interface SubmitResult {
  /** This name's best score on the board, which may be higher than the one just sent. */
  best: number;
  /** 1 is first place. Null if the score is too low to be kept. */
  rank: number | null;
  /** The board including this score, so there is no need to call top() afterwards. */
  top: Entry[];
}

export interface Leaderboard {
  submit(board: Board, name: string, score: number): Promise<SubmitResult | null>;
  top(board: Board): Promise<Entry[] | null>;
}

export interface LeaderboardOptions {
  endpoint?: string;
  timeoutMs?: number;
  fetch?: typeof fetch;
}

const isEntry = (e: unknown): e is Entry => {
  const { name, score } = (e ?? {}) as Partial<Entry>;
  // Only generated names are ever shown, whatever the server holds.
  return isNickname(name) && isScore(score);
};

const entries = (list: unknown): Entry[] | null => (Array.isArray(list) ? list.filter(isEntry) : null);

export function createLeaderboard(options: LeaderboardOptions = {}): Leaderboard {
  const { endpoint = '/api/scores', timeoutMs = 5000 } = options;

  async function call(url: string, init: RequestInit): Promise<Record<string, unknown> | null> {
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timedOut = new Promise<null>((resolve) => {
      timer = setTimeout(() => {
        abort.abort();
        resolve(null);
      }, timeoutMs);
    });
    const reply = async () => {
      const response = await (options.fetch ?? fetch)(url, { ...init, signal: abort.signal });
      if (!response.ok) return null;
      // A static host may answer with an HTML page, which fails to parse.
      const body: unknown = await response.json();
      return typeof body === 'object' ? (body as Record<string, unknown> | null) : null;
    };
    try {
      return await Promise.race([reply(), timedOut]);
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    async submit(board, name, score) {
      const body = await call(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ board, name, score }),
      });
      const top = entries(body?.top);
      if (!body || !top || !isScore(body.best)) return null;
      return { best: body.best, rank: typeof body.rank === 'number' ? body.rank : null, top };
    },
    async top(board) {
      const body = await call(`${endpoint}?board=${encodeURIComponent(board)}`, {});
      return entries(body?.entries);
    },
  };
}
