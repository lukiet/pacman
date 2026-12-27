/** A careful scripted player, used to measure difficulty. It only reads what a player can see. */
import { photographed, type CoreWorld } from '../src/core';
import { ALERT, ANIMAL } from '../src/core/config';
import { Park } from '../src/core/park';
import type { Trails } from '../src/core/trails';
import type { AnimalView, Dir, Rating, Vec } from '../src/shared/types';

export interface BotResult {
  won: boolean;
  lives: number;
  seconds: number;
  /** Game seconds until the first cover shot, or null. */
  coverAt: number | null;
  /** Game seconds until the first sharp photo, or null. */
  firstAt: number | null;
  photos: number;
}

const FRAME = 50;
const DIRS: [Dir, number, number][] = [['up', 0, -1], ['down', 0, 1], ['left', -1, 0], ['right', 1, 0]];
const RANK: Record<Rating, number> = { blurry: 0, good: 1, great: 2, cover: 3 };
const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
const angle = (a: Vec, from: Vec, to: Vec) => {
  const d = dist(from, to) || 1;
  return Math.acos(Math.max(-1, Math.min(1, (a.x * (to.x - from.x) + a.y * (to.y - from.y)) / d)));
};

type Effective = CoreWorld & { sightRange?(a: AnimalView): number };

/** Could `a` notice someone standing at p? */
function watched(w: Effective, a: AnimalView, p: Vec): boolean {
  if (a.hidden) return false;
  const d = dist(a, p);
  const cfg = ANIMAL[a.id];
  const range = w.sightRange?.(a) ?? cfg.sightRange * (a.mood === 'resting' ? ALERT.restingSight : 1);
  return d <= ALERT.nearRadius + 0.3 || (d <= range + 0.4 && angle(a.facing, a, p) <= cfg.sightHalfAngle + 0.15 && w.canSee(a, p));
}

interface Grid {
  step: number;
  cols: number;
  rows: number;
  free(i: number): boolean;
  at(i: number): Vec;
}

function gridFor(w: CoreWorld): Grid {
  const park = w instanceof Park;
  const step = park ? 0.5 : 1;
  const cols = Math.round(w.width / step);
  const rows = Math.round(w.height / step);
  const at = (i: number) => ({ x: ((i % cols) + 0.5) * step, y: (Math.floor(i / cols) + 0.5) * step });
  const trails = w as unknown as Trails & { bushes?: ReadonlySet<string> };
  const parkw = w as unknown as { blocked?(p: Vec, r: number): boolean; props: { kind: string; x: number; y: number; radius: number }[] };
  const free = (i: number) => {
    const p = at(i);
    if (!park) {
      const key = `${Math.floor(p.x)},${Math.floor(p.y)}`;
      return !trails.walls.has(key) && !trails.bushes?.has(key);
    }
    if (p.x < 0.4 || p.y < 0.4 || p.x > w.width - 0.4 || p.y > w.height - 0.4) return false;
    if (parkw.blocked) return !parkw.blocked(p, 0.4);
    return parkw.props.every((o) => o.kind === 'grass' || dist(o, p) >= o.radius + 0.4);
  };
  return { step, cols, rows, free, at };
}

/** Cheapest path (cell indices, start excluded) to the cheapest goal. */
function search(g: Grid, from: Vec, cost: (i: number) => number, goal: (i: number) => number | null): number[] | null {
  const n = g.cols * g.rows;
  const start = Math.min(n - 1, Math.floor(from.y / g.step) * g.cols + Math.floor(from.x / g.step));
  const best = new Float64Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1);
  const heap: [number, number][] = [[0, start]];
  best[start] = 0;
  let found = -1;
  let foundCost = Infinity;
  while (heap.length) {
    const [c, i] = heap[0]!;
    const last = heap.pop()!;
    if (heap.length) {
      let k = 0;
      for (;;) {
        let m = 2 * k + 1;
        if (m >= heap.length) break;
        if (m + 1 < heap.length && heap[m + 1]![0] < heap[m]![0]) m++;
        if (heap[m]![0] >= last[0]) break;
        heap[k] = heap[m]!;
        k = m;
      }
      heap[k] = last;
    }
    if (c >= foundCost) break;
    if (c > best[i]!) continue;
    const extra = goal(i);
    if (extra !== null && c + extra < foundCost) {
      found = i;
      foundCost = c + extra;
    }
    const x = i % g.cols;
    const y = Math.floor(i / g.cols);
    for (const [, dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= g.cols || ny >= g.rows) continue;
      const j = ny * g.cols + nx;
      if (!g.free(j)) continue;
      const next = c + cost(j);
      if (next >= best[j]!) continue;
      best[j] = next;
      prev[j] = i;
      let k = heap.length;
      heap.push([next, j]);
      while (k > 0) {
        const p = (k - 1) >> 1;
        if (heap[p]![0] <= next) break;
        heap[k] = heap[p]!;
        k = p;
      }
      heap[k] = [next, j];
    }
  }
  if (found < 0) return null;
  const path: number[] = [];
  for (let i = found; i !== start && i >= 0; i = prev[i]!) path.unshift(i);
  return path;
}

export function playBot(world: CoreWorld, limitS = 120): BotResult {
  const w = world as Effective & { throwFruit?(): boolean; fruitLeft?: number };
  const park = w instanceof Park;
  const grid = gridFor(w);
  let t = 0;
  let coverAt: number | null = null;
  let firstAt: number | null = null;
  let path: number[] = [];
  let replan = 0;
  let lastShot = -10;

  while (!w.over && t < limitS) {
    const e = w.explorer;
    const done = photographed(w.photos);
    const left = w.timeLeftMs / 1000;
    const charging = w.animals.filter((a) => a.mood === 'charging');
    const worried = w.animals.some((a) => a.alertness > 0.55 && watched(w, a, e));
    const wanted = w.animals.filter((a) => w.targets.includes(a.id) && !done.includes(a.id));
    const target = wanted.filter((a) => !a.hidden).sort((a, b) => dist(e, a) - dist(e, b))[0];

    // Shoot: hold out for a great shot early on, take what comes late.
    const aim = w.aim();
    const least = left > 45 ? 2 : 1;
    if (aim && wanted.some((a) => a.id === aim.animal.id) && t - lastShot > 0.6 &&
        (RANK[aim.photo.rating] >= least || (charging.length && RANK[aim.photo.rating] >= 1))) {
      w.takePhoto();
      lastShot = t;
      firstAt ??= aim.photo.rating === 'blurry' ? null : t;
      if (aim.photo.rating === 'cover') coverAt ??= t;
    }
    if (charging.length && w.fruitLeft && charging.some((a) => dist(a, e) < 4)) {
      if (w.throwFruit?.()) replan = 0;
    }

    if (--replan <= 0) {
      replan = 5;
      const scary = w.animals.filter((a) => !a.hidden);
      const inGrass = (p: Vec) => (park
        ? (w as unknown as Park).props.some((o) => o.kind === 'grass' && dist(o, p) < o.radius)
        : (w as unknown as Trails).grass.has(`${Math.floor(p.x)},${Math.floor(p.y)}`));
      const cache = new Map<number, number>();
      const cost = (i: number) => {
        let c = cache.get(i);
        if (c !== undefined) return c;
        const p = grid.at(i);
        const grass = inGrass(p);
        c = grid.step;
        for (const a of scary) {
          const d = dist(a, p);
          if (d < 1.4) c += 12 * grid.step;
          else if (!(grass && d > ALERT.grassRadius) && watched(w, a, p)) c += 6 * grid.step;
        }
        cache.set(i, c);
        return c;
      };
      let found: number[] | null = null;
      if (charging.length || worried) {
        const threats = charging.length ? charging : scary.filter((a) => a.alertness > 0.55);
        found = search(grid, e, cost, (i) => {
          const p = grid.at(i);
          const near = Math.min(...threats.map((a) => dist(a, p)));
          if (inGrass(p) && near > 2) return 0;
          return near > 7 || threats.every((a) => !watched(w, a, p) && dist(a, p) > 3) ? 4 : null;
        });
      } else if (target) {
        found = search(grid, e, cost, (i) => {
          const p = grid.at(i);
          const d = dist(target, p) - ANIMAL[target.id].size;
          if (d < 1.2 || d > 3 || dist(target, p) < 1.5 || !w.canSee(p, target)) return null;
          if (watched(w, target, p) && !inGrass(p)) return null;
          // Where it looks our way without noticing is where covers are.
          return d * 0.5 + (angle(target.facing, target, p) <= Math.PI / 3 ? 0 : 1.5);
        });
        found ??= search(grid, e, cost, (i) => (dist(target, grid.at(i)) < 3.5 ? 0 : null));
      }
      path = found ?? [];
    }

    // Walk the path; once there, edge toward the target so the camera faces it.
    while (path.length && dist(e, grid.at(path[0]!)) < (park ? 0.3 : 0.15)) path.shift();
    const next = path.length ? grid.at(path[0]!) : null;
    let to: Vec | null = next;
    const facingIt = target && angle(e.facing, e, target) < 0.5;
    if (!to && target && !facingIt && !worried && !charging.length) to = target;
    if (park) {
      const d = to ? dist(e, to) || 1 : 1;
      const amount = to ? (next ? 1 : 0.3) : 0;
      (w as unknown as Park).setMove(to ? { x: ((to.x - e.x) / d) * amount, y: ((to.y - e.y) / d) * amount } : { x: 0, y: 0 });
    } else {
      const trails = w as unknown as Trails;
      if (!to) trails.stop();
      else {
        const dx = to.x - e.x;
        const dy = to.y - e.y;
        trails.queueDir(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
      }
    }
    w.update(FRAME);
    t += FRAME / 1000;
  }
  return { won: w.won, lives: w.lives, seconds: t, coverAt, firstAt, photos: w.photos.length };
}
