/** Pieces every animal shares: pose layout, faces, legs and the charge dust. */
import type { Pose } from '../../shared/services';
import { CREAM, INK, line, oval, path, tube } from '../draw';

export type Eyes = 'open' | 'closed' | 'angry';

export const eyesFor = (pose: Pose): Eyes => (pose === 'rest' ? 'closed' : pose === 'charge' ? 'angry' : 'open');

/**
 * One eye, in the explorer's style: a dark oval with a white glint.
 * `inner` is the direction of the nose (+1 right, -1 left), used to slant the angry brow.
 */
export function eye(x: number, y: number, mode: Eyes, inner: 1 | -1 = 1, r = 4.2): string {
  if (mode === 'closed') return line(`M${x - r - 1} ${y}q${r + 1} ${r + 1} ${2 * r + 2} 0`, 3);
  const ball = oval(x, y, r * 0.9, r * 1.2, INK, 0) + oval(x + 1.2, y - 1.8, 1.5, 1.5, '#fff', 0);
  if (mode === 'open') return ball;
  return ball + line(`M${x - inner * (r + 3)} ${y - r - 5}L${x + inner * (r + 1)} ${y - r}`, 4.5);
}

/** Foot offset from its standing spot: [forward, lifted]. Order: far hind, far fore, near hind, near fore. */
export type Gait = readonly (readonly [number, number])[];

export const GAIT: Record<Exclude<Pose, 'rest'>, Gait> = {
  walk0: [[6, 0], [-5, 5], [-7, 5], [7, 0]],
  walk1: [[-6, 4], [6, 0], [7, 0], [-6, 6]],
  charge: [[-6, 8], [10, 4], [-12, 2], [13, 9]],
};

export interface LegStyle {
  hips: readonly number[];   // x of each leg top, in Gait order
  top: number;               // y of the leg tops
  ground: number;            // y of the feet
  width: number;
  near: string;
  far: string;
}

/** Returns the far pair and near pair separately so the body can be drawn between them. */
export function legs(style: LegStyle, gait: Gait, foot: (x: number, y: number) => string): [string, string] {
  const leg = (i: number, color: string): string => {
    const [dx, lift] = gait[i];
    const x = style.hips[i] + dx;
    const y = style.ground - lift;
    const d = `M${style.hips[i]} ${style.top}Q${style.hips[i] + dx * 0.2} ${(style.top + y) / 2} ${x} ${y}`;
    return tube(d, style.width, color) + foot(x, y);
  };
  return [leg(0, style.far) + leg(1, style.far), leg(2, style.near) + leg(3, style.near)];
}

/** Folded paw or knee peeking out from under a lying animal. */
export const paw = (x: number, y: number, w: number, color: string): string =>
  oval(x, y, w, 7.5, color) + line(`M${x + w - 6} ${y + 1}v4M${x + w - 11} ${y + 2}v4`, 2);

/** Dust kicked up behind a charging animal. */
export const dust = (): string =>
  path('M3 119q-3-10 7-10q1-10 12-7q11-3 11 8q9 1 6 9z', '#E9CF94', 3) +
  line('M3 62h14M2 76h10M6 90h9', 3.5, CREAM);
