/** Part 2: open park. Actors are circles; solid props are circles too. */
import type { ParkWorld, Prop, PropKind, Vec } from '../shared/types';
import { ANIMAL, EXPLORER, PARK, SPAWN } from './config';
import { between, clamp, distance, pick, rotateToward, segmentHitsCircle, toward, type Rng } from './math';
import { World, type Animal } from './world';

interface Plan {
  target: Vec;
  /** Time left to get there before giving up. */
  ms: number;
  stuckMs: number;
}

export class Park extends World implements ParkWorld {
  readonly width = PARK.width;
  readonly height = PARK.height;
  readonly props: Prop[] = [];
  private readonly solids: Prop[] = [];
  private move: Vec = { x: 0, y: 0 };
  private readonly plans = new Map<Animal, Plan>();

  constructor(level: number, rng: Rng) {
    super(level, rng);
    const start = { x: this.width / 2, y: this.height - 3 };
    this.explorer.x = start.x;
    this.explorer.y = start.y;
    this.generate(start);

    for (const id of this.targets) {
      const radius = ANIMAL[id].radius;
      let at = this.freeSpot(radius, (p) =>
        distance(p, start) >= SPAWN.parkMinDistance &&
        this.animals.every((a) => distance(a, p) >= SPAWN.animalSpacing));
      // The far end of the park is always a safe distance away.
      at ??= this.resolve({ x: this.width / 2, y: 2 }, radius);
      const angle = this.rng() * Math.PI * 2;
      this.addAnimal(id, at, { x: Math.cos(angle), y: Math.sin(angle) });
    }
  }

  setMove(v: Vec): void {
    if (!Number.isFinite(v.x) || !Number.isFinite(v.y)) {
      this.move = { x: 0, y: 0 };
      return;
    }
    const len = Math.max(1, Math.hypot(v.x, v.y));
    this.move = { x: v.x / len, y: v.y / len };
  }

  /* ----- map ----- */
  private generate(start: Vec): void {
    const place = (kind: PropKind, count: number) => {
      for (let i = 0, tries = 0; i < count && tries < count * 40; tries++) {
        const radius = between(this.rng, PARK.radius[kind]);
        const margin = radius + PARK.solidGap;
        const p = {
          kind, radius,
          x: between(this.rng, [margin, this.width - margin]),
          y: between(this.rng, [margin, this.height - margin]),
        };
        if (distance(p, start) < radius + 3) continue;
        if (this.solids.some((o) => distance(o, p) < o.radius + radius + PARK.solidGap)) continue;
        this.solids.push(p);
        this.props.push(p);
        i++;
      }
    };
    place('water', PARK.waterholes);
    place('tree', PARK.trees);
    place('rock', PARK.rocks);
    place('bush', PARK.bushes);

    const tuft = (x: number, y: number) => {
      const radius = between(this.rng, PARK.radius.grass);
      const p: Prop = {
        kind: 'grass', radius,
        x: clamp(x, radius, this.width - radius),
        y: clamp(y, radius, this.height - radius),
      };
      if (this.solids.every((o) => o.kind !== 'water' || distance(o, p) > o.radius + radius * 0.5)) {
        this.props.push(p);
      }
    };
    for (let i = 0; i < PARK.grassPatches; i++) {
      // The first patch is beside the start, to teach hiding.
      const cx = i === 0 ? start.x - 3 : between(this.rng, [2, this.width - 2]);
      const cy = i === 0 ? start.y - 2 : between(this.rng, [2, this.height - 6]);
      const n = Math.round(between(this.rng, PARK.tuftsPerPatch));
      for (let j = 0; j < n; j++) tuft(cx + between(this.rng, [-1.8, 1.8]), cy + between(this.rng, [-1.8, 1.8]));
    }
  }

  /** Keep a circle inside the park and out of solid props. */
  private resolve(p: Vec, radius: number): Vec {
    let x = clamp(p.x, radius, this.width - radius);
    let y = clamp(p.y, radius, this.height - radius);
    // Props are spaced wider than any actor, so one pass is enough.
    for (const o of this.solids) {
      const min = o.radius + radius;
      const d = Math.hypot(x - o.x, y - o.y);
      if (d >= min) continue;
      const n = d > 1e-6 ? { x: (x - o.x) / d, y: (y - o.y) / d } : { x: 0, y: 1 };
      x = o.x + n.x * min;
      y = o.y + n.y * min;
    }
    return { x, y };
  }

  private isFree(p: Vec, radius: number): boolean {
    return (
      p.x >= radius && p.y >= radius && p.x <= this.width - radius && p.y <= this.height - radius &&
      this.solids.every((o) => distance(o, p) >= o.radius + radius)
    );
  }

  private freeSpot(radius: number, accept: (p: Vec) => boolean): Vec | null {
    for (let i = 0; i < 200; i++) {
      const p = {
        x: between(this.rng, [radius, this.width - radius]),
        y: between(this.rng, [radius, this.height - radius]),
      };
      if (this.isFree(p, radius) && accept(p)) return p;
    }
    return null;
  }

  /** Move a circle one step, sliding round props. Returns the distance actually covered. */
  private stepCircle(actor: Vec, dir: Vec, length: number, radius: number): number {
    const to = this.resolve({ x: actor.x + dir.x * length, y: actor.y + dir.y * length }, radius);
    const covered = distance(actor, to);
    actor.x = to.x;
    actor.y = to.y;
    return covered;
  }

  /* ----- explorer ----- */
  protected moveExplorer(dt: number): void {
    const e = this.explorer;
    const amount = Math.hypot(this.move.x, this.move.y);
    if (amount < 0.05) {
      e.moving = false;
      return;
    }
    const dir = { x: this.move.x / amount, y: this.move.y / amount };
    const speed = EXPLORER.parkSpeed * amount * (this.isExplorerInGrass() ? EXPLORER.grassSlow : 1);
    e.facing = dir;
    e.moving = this.stepCircle(e, dir, (speed * dt) / 1000, EXPLORER.radius) > 1e-4;
  }

  protected isExplorerInGrass(): boolean {
    return this.props.some((p) => p.kind === 'grass' && distance(p, this.explorer) < p.radius);
  }

  protected lineOfSight(a: Vec, b: Vec): boolean {
    return !this.solids.some((o) => PARK.blocksSight.includes(o.kind) && segmentHitsCircle(a, b, o, o.radius));
  }

  /* ----- animals ----- */
  private newPlan(a: Animal): Plan {
    const radius = ANIMAL[a.id].radius;
    let target: Vec | null = null;
    const water = this.solids.filter((o) => o.kind === 'water');
    if (water.length && this.rng() < PARK.waterBias) {
      const pool = pick(this.rng, water);
      const angle = this.rng() * Math.PI * 2;
      const r = pool.radius + radius + 0.2;
      target = this.resolve({ x: pool.x + Math.cos(angle) * r, y: pool.y + Math.sin(angle) * r }, radius);
    }
    target ??= this.freeSpot(radius, (p) => distance(p, a) <= PARK.wanderDistance);
    target ??= { x: this.width / 2, y: this.height / 2 };
    return { target, ms: 12_000, stuckMs: 0 };
  }

  /** Walk toward the plan's target; true on arrival. */
  private follow(a: Animal, plan: Plan, speed: number, dt: number): boolean {
    const d = distance(a, plan.target);
    if (d < 0.25) return true;
    const heading = rotateToward(a.facing, toward(a, plan.target, a.facing), (4 * dt) / 1000);
    a.facing = heading;
    const length = Math.min(d, (speed * dt) / 1000);
    const covered = this.stepCircle(a, heading, length, ANIMAL[a.id].radius);
    plan.ms -= dt;
    plan.stuckMs = covered < length * 0.5 ? plan.stuckMs + dt : 0;
    return false;
  }

  protected roam(a: Animal, speed: number, dt: number): void {
    let plan = this.plans.get(a);
    if (!plan || plan.ms <= 0 || plan.stuckMs > 600) {
      plan = this.newPlan(a);
      this.plans.set(a, plan);
    }
    if (this.follow(a, plan, speed, dt)) this.plans.delete(a);
  }

  protected seekHide(a: Animal, speed: number, dt: number): boolean {
    const radius = ANIMAL[a.id].radius;
    let plan = this.plans.get(a);
    const besideTree = (p: Vec) =>
      this.solids.some((o) => o.kind === 'tree' && distance(o, p) <= o.radius + radius + 0.3);
    if (!plan || !besideTree(plan.target) || plan.stuckMs > 600) {
      const trees = this.solids.filter((o) => o.kind === 'tree');
      if (!trees.length) return true;
      const tree = trees.reduce((x, y) => (distance(a, y) < distance(a, x) ? y : x));
      const side = toward(tree, a);
      const r = tree.radius + radius + 0.05;
      // After getting stuck, try another side of the trunk.
      const turned = plan && plan.stuckMs > 600 ? rotateToward(side, { x: -side.y, y: side.x }, 1.5) : side;
      plan = { target: this.resolve({ x: tree.x + turned.x * r, y: tree.y + turned.y * r }, radius), ms: 8000, stuckMs: 0 };
      this.plans.set(a, plan);
    }
    const arrived = this.follow(a, plan, speed, dt);
    if (arrived) this.plans.delete(a);
    return arrived;
  }

  protected startChargeMove(a: Animal): void {
    this.plans.delete(a);
  }

  protected chargeMove(a: Animal, speed: number, dt: number): boolean {
    const cfg = ANIMAL[a.id];
    const aim = toward(a, this.explorer, a.facing);
    a.facing = rotateToward(a.facing, aim, (cfg.turnRate * dt) / 1000);
    const length = (speed * dt) / 1000;
    const covered = this.stepCircle(a, a.facing, length, cfg.radius);
    // A buffalo that runs into something stops there; the others slide round it.
    return a.id !== 'buffalo' || covered > length * 0.5;
  }
}
