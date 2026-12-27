/** Boards and limits, shared by the game and the server. */
export type Board = 'trails' | 'park' | `daily-${string}`;

export interface Entry {
  name: string;
  score: number;
}

export const TOP_SIZE = 20;

/**
 * Above the most a round can honestly earn: 10 cover shots at the full night and combo
 * multipliers, the richest mission and every trail dot (tests/features check this).
 */
export const MAX_SCORE = 100_000;

export const isScore = (score: unknown): score is number =>
  typeof score === 'number' && Number.isInteger(score) && score >= 0 && score <= MAX_SCORE;

/** The daily board for a moment in time. Days change at midnight UTC. */
export const dailyBoard = (when: Date = new Date()): Board => `daily-${when.toISOString().slice(0, 10)}`;

/** Start of a daily board's day in ms since 1970, or null if `board` is not a real daily board. */
export function dailyStart(board: string): number | null {
  const date = /^daily-(\d{4}-\d{2}-\d{2})$/.exec(board)?.[1];
  if (!date) return null;
  const start = Date.parse(`${date}T00:00:00Z`);
  // Rejects dates such as 30 February, which would otherwise roll over.
  return !Number.isNaN(start) && dailyBoard(new Date(start)) === board ? start : null;
}
