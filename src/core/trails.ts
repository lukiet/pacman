/** Part 1: maze trails. All actors travel along the centre lines of walkable tiles. */
import type { Dir, TrailsWorld, Vec } from '../shared/types';
import { EXPLORER, FRUIT, PARKS, ROUND, SPAWN } from './config';
import { distance, pick, toward, type Rng } from './math';
import { TRAIL_MAPS } from './maps';
import { World, type Animal, type CoreWorld, type RoundOptions } from './world';

const STEP: Record<Dir, Vec> = {
  up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 },
};
const DIRS: readonly Dir[] = ['up', 'down', 'left', 'right'];
const OPPOSITE: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' };
const EPS = 1e-6;

export interface CoreTrailsWorld extends TrailsWorld, CoreWorld {
  /** Stand still (needed to hide from the rhino). queueDir starts moving again. */
  stop(): void;
}

const atCentre = (v: number): boolean => Math.abs(v - Math.floor(v) - 0.5) < EPS;
const isCentred = (p: Vec): boolean => atCentre(p.x) && atCentre(p.y);
/** The next tile centre strictly ahead of coordinate v, going in direction s (+1 or -1). */
const nextCentre = (v: number, s: number): number =>
  s > 0 ? Math.floor(v - 0.5 + EPS) + 1.5 : Math.ceil(v - 0.5 - EPS) - 0.5;

export class Trails extends World implements CoreTrailsWorld {
  readonly width: number;
  readonly height: number;
  readonly walls = new Set<string>();
  readonly grass = new Set<string>();
  readonly dots = new Set<string>();
  readonly bushes = new Set<string>();
  private dir: Dir | null = null;
  private queued: Dir | null = null;
  /** The way the explorer last walked, to finish the tile after a stop. */
  private heading: Dir | null = null;
  private readonly headings = new Map<Animal, Dir | null>();
  private readonly open: Vec[] = [];

  constructor(level: number, rng: Rng, options?: RoundOptions) {
    super(level, rng, options);
    const map = TRAIL_MAPS[(this.level - 1) % TRAIL_MAPS.length]!;
    this.width = map[0]!.length;
    this.height = map.length;
    const start = { x: 0, y: 0 };
    map.forEach((row, y) =>
      [...row].forEach((c, x) => {
        const key = `${x},${y}`;
        if (c === '#') {
          this.walls.add(key);
          return;
        }
        if (c === 'B') {
          this.bushes.add(key);
          return;
        }
        this.open.push({ x: x + 0.5, y: y + 0.5 });
        if (c === ',') this.grass.add(key);
        if (c === '.') this.dots.add(key);
        if (c === 'P') {
          start.x = x + 0.5;
          start.y = y + 0.5;
        }
      }),
    );
    this.explorer.x = start.x;
    this.explorer.y = start.y;

    const theme = PARKS[this.park];
    for (const id of [...this.targets, ...theme.residents]) {
      const far = this.open.filter((t) => distance(t, start) >= SPAWN.trailsMinDistance);
      const spaced = far.filter((t) => this.animals.every((a) => distance(a, t) >= SPAWN.animalSpacing));
      const at = pick(this.rng, spaced.length ? spaced : far);
      const dir = pick(this.rng, this.exits(at));
      this.headings.set(this.addAnimal(id, at, STEP[dir]), dir);
    }

    if (theme.flocks) {
      const spots = this.open.filter((t) => distance(t, start) >= 5);
      for (let i = 0; i < theme.flocks && spots.length; i++) {
        const at = spots.splice(spots.indexOf(pick(this.rng, spots)), 1)[0]!;
        this.flocks.push({ x: at.x, y: at.y, radius: 0.5, airborne: false, ms: 0 });
      }
    }
  }

  queueDir(dir: Dir): void {
    this.queued = dir;
  }

  stop(): void {
    this.dir = null;
    this.queued = null;
  }

  private isOpen(x: number, y: number): boolean {
    const key = `${x},${y}`;
    return x >= 0 && y >= 0 && x < this.width && y < this.height && !this.walls.has(key) && !this.bushes.has(key);
  }

  protected throwTarget(): Vec {
    const e = this.explorer;
    const sx = Math.round(e.facing.x);
    const sy = Math.round(e.facing.y);
    let x = Math.floor(e.x);
    let y = Math.floor(e.y);
    for (let i = 0; i < Math.floor(FRUIT.distance) && this.isOpen(x + sx, y + sy); i++) {
      x += sx;
      y += sy;
    }
    return { x: x + 0.5, y: y + 0.5 };
  }

  protected approach(a: Animal, at: Vec, speed: number, dt: number): boolean {
    const there = () => isCentred(a) && distance(a, at) < 0.1;
    if (!there()) this.walk(a, speed, dt, () => this.pathTo(a, at));
    return there();
  }

  private canGo(from: Vec, dir: Dir): boolean {
    return this.isOpen(Math.floor(from.x) + STEP[dir].x, Math.floor(from.y) + STEP[dir].y);
  }

  private exits(from: Vec): Dir[] {
    return DIRS.filter((d) => this.canGo(from, d));
  }

  /** Move along a trail; `choose` picks the direction at each tile centre. */
  private travel(p: Vec, budget: number, dir: Dir | null, choose: (dir: Dir | null) => Dir | null): Dir | null {
    let left = budget;
    // Bounded: a step never crosses more than a couple of tiles.
    for (let i = 0; i < 4 && left > EPS; i++) {
      if (isCentred(p)) {
        p.x = Math.floor(p.x) + 0.5;
        p.y = Math.floor(p.y) + 0.5;
        dir = choose(dir);
      }
      if (!dir) break;
      const s = STEP[dir];
      const axis = s.x !== 0 ? 'x' : 'y';
      const sign = s.x + s.y;
      const gap = Math.abs(nextCentre(p[axis], sign) - p[axis]);
      const move = Math.min(gap, left);
      p[axis] += sign * move;
      left -= move;
    }
    return dir;
  }

  protected moveExplorer(dt: number): void {
    const e = this.explorer;
    const before = { x: e.x, y: e.y };
    const q = this.queued;
    if (q && this.dir) {
      if (q === OPPOSITE[this.dir]) this.dir = q;
      else if (q !== this.dir) this.cutCorner(q, this.dir);
    } else if (q && !isCentred(e) && this.heading) {
      // Stopped between two tiles: turn straight back, or walk on to the next junction.
      this.dir = q === OPPOSITE[this.heading] ? q : this.heading;
    }
    this.dir = this.travel(e, (EXPLORER.trailsSpeed * dt) / 1000, this.dir, (dir) => {
      if (this.queued && this.canGo(e, this.queued)) return this.queued;
      return dir && this.canGo(e, dir) ? dir : null;
    });
    if (this.dir) this.heading = this.dir;
    e.moving = distance(before, e) > EPS;
    // Standing against a wall, a blocked press still turns the camera.
    const look = this.dir ?? this.queued;
    if (look) e.facing = { ...STEP[look] };

    const key = `${Math.floor(e.x)},${Math.floor(e.y)}`;
    if (this.dots.has(key) && Math.hypot((e.x % 1) - 0.5, (e.y % 1) - 0.5) < 0.3) {
      this.dots.delete(key);
      this.score += ROUND.dotScore;
      this.events.push({ type: 'dot' });
    }
  }

  /** A turn pressed just after a junction still counts. */
  private cutCorner(q: Dir, dir: Dir): void {
    const e = this.explorer;
    const s = STEP[dir];
    if (s.x * STEP[q].x + s.y * STEP[q].y !== 0) return;
    const centre = { x: Math.floor(e.x) + 0.5, y: Math.floor(e.y) + 0.5 };
    const past = (e.x - centre.x) * s.x + (e.y - centre.y) * s.y;
    if (past > 0 && past <= EXPLORER.cornerSlack && this.canGo(centre, q)) {
      e.x = centre.x;
      e.y = centre.y;
      this.dir = q;
    }
  }

  protected isExplorerInGrass(): boolean {
    return this.grass.has(`${Math.floor(this.explorer.x)},${Math.floor(this.explorer.y)}`);
  }

  protected lineOfSight(a: Vec, b: Vec): boolean {
    const d = distance(a, b);
    const n = Math.ceil(d / 0.1);
    for (let i = 1; i < n; i++) {
      const x = Math.floor(a.x + ((b.x - a.x) * i) / n);
      const y = Math.floor(a.y + ((b.y - a.y) * i) / n);
      if (this.walls.has(`${x},${y}`) || this.bushes.has(`${x},${y}`)) return false;
    }
    return true;
  }

  private walk(a: Animal, speed: number, dt: number, choose: (dir: Dir | null) => Dir | null): void {
    const dir = this.travel(a, (speed * dt) / 1000, this.headings.get(a) ?? null, choose);
    this.headings.set(a, dir);
    if (dir) a.facing = { ...STEP[dir] };
  }

  private wander(a: Animal, dir: Dir | null): Dir {
    const exits = this.exits(a);
    const onward = exits.filter((d) => !dir || d !== OPPOSITE[dir]);
    return pick(this.rng, onward.length ? onward : exits);
  }

  /** An elephant goes through any bush beside it, which opens that trail for good. */
  private crush(a: Animal): Dir | null {
    for (const d of DIRS) {
      const x = Math.floor(a.x) + STEP[d].x;
      const y = Math.floor(a.y) + STEP[d].y;
      if (!this.bushes.delete(`${x},${y}`)) continue;
      this.open.push({ x: x + 0.5, y: y + 0.5 });
      this.events.push({ type: 'bushCrushed', x: x + 0.5, y: y + 0.5 });
      return d;
    }
    return null;
  }

  protected roam(a: Animal, speed: number, dt: number): void {
    if (a.id === 'elephant') {
      this.walk(a, speed, dt, (dir) => this.crush(a) ?? this.wander(a, dir));
      return;
    }
    this.walk(a, speed, dt, (dir) => this.wander(a, dir));
  }

  /** Any trail has a tree over it: the leopard climbs at the next tile centre. */
  protected seekHide(a: Animal, speed: number, dt: number): boolean {
    if (isCentred(a)) return true;
    this.walk(a, speed, dt, () => null);
    return isCentred(a);
  }

  /** Heading (not necessarily at a centre) that best points at the explorer. */
  protected startChargeMove(a: Animal): void {
    const to = toward(a, this.explorer, a.facing);
    const score = (d: Dir) => STEP[d].x * to.x + STEP[d].y * to.y;
    const current = this.headings.get(a) ?? null;
    let options: Dir[];
    if (isCentred(a) || !current) options = this.exits(a);
    else options = [current, OPPOSITE[current]];
    const best = options.reduce((x, y) => (score(y) > score(x) ? y : x));
    this.headings.set(a, best);
    a.facing = { ...STEP[best] };
  }

  protected chargeMove(a: Animal, speed: number, dt: number): boolean {
    if (a.id === 'buffalo') {
      let hitWall = false;
      this.walk(a, speed, dt, (dir) => {
        if (dir && this.canGo(a, dir)) return dir;
        hitWall = true;
        return null;
      });
      return !hitWall;
    }
    const sameTile = Math.floor(a.x) === Math.floor(this.explorer.x) && Math.floor(a.y) === Math.floor(this.explorer.y);
    this.walk(a, speed, dt, (dir) => this.pathTo(a, this.explorer) ?? (sameTile ? null : this.wander(a, dir)));
    return true;
  }

  /** First step of the shortest trail from the animal to a point. */
  private pathTo(a: Animal, to: Vec): Dir | null {
    const sx = Math.floor(a.x);
    const sy = Math.floor(a.y);
    const goal = Math.floor(to.y) * this.width + Math.floor(to.x);
    const start = sy * this.width + sx;
    if (goal === start) {
      // Same tile: close the remaining gap along an open trail.
      const dx = to.x - a.x;
      const dy = to.y - a.y;
      if (Math.hypot(dx, dy) < EPS) return null;
      const d: Dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
      return this.canGo(a, d) ? d : null;
    }
    const first = new Map<number, Dir | null>([[start, null]]);
    const queue = [start];
    for (let i = 0; i < queue.length; i++) {
      const cell = queue[i]!;
      const x = cell % this.width;
      const y = Math.floor(cell / this.width);
      for (const d of DIRS) {
        const nx = x + STEP[d].x;
        const ny = y + STEP[d].y;
        const next = ny * this.width + nx;
        if (!this.isOpen(nx, ny) || first.has(next)) continue;
        const step = first.get(cell) ?? d;
        if (next === goal) return step;
        first.set(next, step);
        queue.push(next);
      }
    }
    return null;
  }
}
