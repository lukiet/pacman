/** Part 2: open park. Actors are circles; solid props are circles too. */
import type { Herd, ParkWorld, Prop, PropKind, River, Vec } from '../shared/types';
import { ANIMAL, DRINK, EXPLORER, FRUIT, HERD, PARK, PARKS, RIVER, SPAWN } from './config';
import { between, clamp, distance, pick, rotateToward, segmentHitsCircle, toward, type Rng } from './math';
import { World, type Animal, type RoundOptions } from './world';

interface Plan {
  target: Vec;
  /** Time left to get there before giving up. */
  ms: number;
  stuckMs: number;
  /** The waterhole to drink from on arrival. */
  water?: Prop;
}

export class Park extends World implements ParkWorld {
  readonly width = PARK.width;
  readonly height = PARK.height;
  readonly props: Prop[] = [];
  private readonly solids: Prop[] = [];
  private move: Vec = { x: 0, y: 0 };
  private readonly plans = new Map<Animal, Plan>();
  readonly river: River | null = null;
  readonly herd: (Herd & { members: Vec[] }) | null = null;
  private herdMs = 0;

  constructor(level: number, rng: Rng, options?: RoundOptions) {
    super(level, rng, options);
    const theme = PARKS[this.park];
    if (theme.river) {
      this.river = {
        y: this.height * 0.55, width: RIVER.width,
        fords: [{ x: between(rng, [5, 11]), width: RIVER.fordWidth }, { x: between(rng, [19, 25]), width: RIVER.fordWidth }],
      };
      this.herd = { state: 'away', x: 0, width: HERD.width, dir: 1, members: [] };
      this.herdMs = between(rng, HERD.everyMs);
    }
    const start = { x: this.width / 2, y: this.height - 3 };
    this.explorer.x = start.x;
    this.explorer.y = start.y;
    this.generate(start);

    for (const id of [...this.targets, ...theme.residents]) {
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
    const theme = PARKS[this.park];
    // Solid things stay well clear of the river and the herd's runs, so neither can trap anyone.
    const clearOfRiver = (p: Vec, radius: number) => !this.river ||
      (Math.abs(p.y - this.river.y) > this.river.width / 2 + radius + PARK.solidGap &&
        this.river.fords.every((f) =>
          Math.abs(p.x - f.x) > f.width / 2 + radius || Math.abs(p.y - this.river!.y) > HERD.run));

    if (theme.lake) {
      const lake: Prop = {
        kind: 'water', radius: theme.lake,
        x: this.width / 2 + between(this.rng, [-4, 4]), y: between(this.rng, [14, 20]),
      };
      this.solids.push(lake);
      this.props.push(lake);
      for (let i = 0; i < (theme.flocks ?? 0); i++) {
        const angle = ((i + this.rng() * 0.5) / theme.flocks!) * Math.PI * 2;
        const r = lake.radius + 0.8;
        this.flocks.push({
          x: lake.x + Math.cos(angle) * r, y: lake.y + Math.sin(angle) * r, radius: 0.8, airborne: false, ms: 0,
        });
      }
    }

    const place = (kind: PropKind, count: number) => {
      for (let i = 0, tries = 0; i < count && tries < count * 40; tries++) {
        const radius = between(this.rng, PARK.radius[kind]);
        const margin = radius + PARK.solidGap;
        const p = {
          kind, radius,
          x: between(this.rng, [margin, this.width - margin]),
          y: between(this.rng, [margin, this.height - margin]),
        };
        if (distance(p, start) < radius + 3 || !clearOfRiver(p, radius)) continue;
        if (this.solids.some((o) => distance(o, p) < o.radius + radius + PARK.solidGap)) continue;
        this.solids.push(p);
        this.props.push(p);
        i++;
      }
    };
    place('water', theme.waterholes);
    place('tree', theme.trees);
    place('rock', theme.rocks);
    place('bush', theme.bushes);

    const tuft = (x: number, y: number) => {
      const radius = between(this.rng, PARK.radius.grass);
      const p: Prop = {
        kind: 'grass', radius,
        x: clamp(x, radius, this.width - radius),
        y: clamp(y, radius, this.height - radius),
      };
      const wet = this.river && Math.abs(p.y - this.river.y) < this.river.width / 2;
      if (!wet && this.solids.every((o) => o.kind !== 'water' || distance(o, p) > o.radius + radius * 0.5)) {
        this.props.push(p);
      }
    };
    for (let i = 0; i < theme.grassPatches; i++) {
      // The first patch is beside the start, to teach hiding.
      const cx = i === 0 ? start.x - 3 : between(this.rng, [2, this.width - 2]);
      const cy = i === 0 ? start.y - 2 : between(this.rng, [2, this.height - 6]);
      const n = Math.round(between(this.rng, PARK.tuftsPerPatch));
      for (let j = 0; j < n; j++) tuft(cx + between(this.rng, [-1.8, 1.8]), cy + between(this.rng, [-1.8, 1.8]));
    }
  }

  /* ----- river ----- */
  /** -1 above the river, 1 below it, 0 in it (or there is none). */
  private bank(p: Vec): number {
    const r = this.river;
    if (!r) return 0;
    return p.y < r.y - r.width / 2 ? -1 : p.y > r.y + r.width / 2 ? 1 : 0;
  }

  private dry(p: Vec, radius: number): boolean {
    const r = this.river;
    return !r || Math.abs(p.y - r.y) >= r.width / 2 + radius - 1e-9 ||
      r.fords.some((f) => Math.abs(p.x - f.x) <= f.width / 2 - radius + 1e-9);
  }

  /** Nudge a circle out of deep water: back to the bank or into a ford, whichever is nearer. */
  private ashore(p: Vec, radius: number): Vec {
    const r = this.river;
    if (!r || this.dry(p, radius)) return p;
    const reach = r.width / 2 + radius;
    let to = { x: p.x, y: p.y < r.y ? r.y - reach : r.y + reach };
    for (const f of r.fords) {
      const x = clamp(p.x, f.x - f.width / 2 + radius, f.x + f.width / 2 - radius);
      if (Math.abs(x - p.x) < distance(p, to)) to = { x, y: p.y };
    }
    return to;
  }

  /** Where to head next to get from `from` to `to`: the target itself, or a ford on the way. */
  private waypoint(from: Vec, to: Vec, radius: number): Vec {
    const r = this.river;
    const here = this.bank(from);
    const there = this.bank(to);
    if (!r || (here === there && here !== 0)) return to;
    const cost = (f: { x: number }) => Math.abs(from.x - f.x) + Math.abs(to.x - f.x);
    const ford = r.fords.reduce((a, b) => (cost(b) < cost(a) ? b : a));
    const reach = r.width / 2 + radius + 0.2;
    if (here === 0) {
      // In the ford: walk out on the target's side.
      return there === 0 ? to : { x: ford.x, y: r.y + there * reach };
    }
    const lined = Math.abs(from.x - ford.x) < 0.3;
    return lined ? { x: ford.x, y: r.y - here * reach } : { x: ford.x, y: r.y + here * reach };
  }

  /** Keep a circle inside the park, out of deep water and out of solid props. */
  private resolve(p: Vec, radius: number, trample = false): Vec {
    let x = clamp(p.x, radius, this.width - radius);
    let y = clamp(p.y, radius, this.height - radius);
    // Props are spaced wider than any actor, so one pass is enough.
    for (const o of this.solids) {
      if (trample && o.kind === 'bush') continue;
      const min = o.radius + radius;
      const d = Math.hypot(x - o.x, y - o.y);
      if (d >= min) continue;
      const n = d > 1e-6 ? { x: (x - o.x) / d, y: (y - o.y) / d } : { x: 0, y: 1 };
      x = o.x + n.x * min;
      y = o.y + n.y * min;
    }
    return this.ashore({ x, y }, radius);
  }

  /** True if a circle cannot stand here. */
  blocked(p: Vec, radius: number): boolean {
    return !this.isFree(p, radius);
  }

  private isFree(p: Vec, radius: number): boolean {
    return (
      p.x >= radius && p.y >= radius && p.x <= this.width - radius && p.y <= this.height - radius &&
      this.dry(p, radius) && this.solids.every((o) => distance(o, p) >= o.radius + radius)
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
  private stepCircle(actor: Vec, dir: Vec, length: number, radius: number, trample = false): number {
    const to = this.resolve({ x: actor.x + dir.x * length, y: actor.y + dir.y * length }, radius, trample);
    const covered = distance(actor, to);
    actor.x = to.x;
    actor.y = to.y;
    if (trample) this.crush(to, radius);
    return covered;
  }

  private crush(at: Vec, radius: number): void {
    for (let i = this.solids.length - 1; i >= 0; i--) {
      const o = this.solids[i]!;
      if (o.kind !== 'bush' || distance(o, at) >= o.radius + radius) continue;
      this.solids.splice(i, 1);
      this.props.splice(this.props.indexOf(o), 1);
      this.events.push({ type: 'bushCrushed', x: o.x, y: o.y });
    }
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
    const wading = this.river && Math.abs(e.y - this.river.y) < this.river.width / 2;
    const speed = EXPLORER.parkSpeed * amount *
      (this.isExplorerInGrass() ? EXPLORER.grassSlow : 1) * (wading ? RIVER.fordSlow : 1);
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
    let drink: Prop | undefined;
    if (a.id === 'elephant' && this.rng() < PARK.bushBias) {
      const bushes = this.solids.filter((o) => o.kind === 'bush');
      if (bushes.length) {
        const near = bushes.reduce((x, y) => (distance(a, y) < distance(a, x) ? y : x));
        return { target: { x: near.x, y: near.y }, ms: 12_000, stuckMs: 0 };
      }
    }
    const water = this.solids.filter((o) => o.kind === 'water');
    if (water.length && this.rng() < PARK.waterBias) {
      const pool = pick(this.rng, water);
      const angle = this.rng() * Math.PI * 2;
      const r = pool.radius + radius + 0.2;
      target = this.resolve({ x: pool.x + Math.cos(angle) * r, y: pool.y + Math.sin(angle) * r }, radius);
      drink = pool;
    }
    target ??= this.freeSpot(radius, (p) => distance(p, a) <= PARK.wanderDistance);
    target ??= { x: this.width / 2, y: this.height / 2 };
    return { target, ms: 12_000, stuckMs: 0, water: drink };
  }

  /** Walk toward the plan's target; true on arrival. */
  private follow(a: Animal, plan: Plan, speed: number, dt: number): boolean {
    const d = distance(a, plan.target);
    if (d < 0.25) return true;
    const radius = ANIMAL[a.id].radius;
    const next = this.waypoint(a, plan.target, radius);
    const heading = rotateToward(a.facing, toward(a, next, a.facing), (4 * dt) / 1000);
    a.facing = heading;
    const length = Math.min(d, (speed * dt) / 1000);
    const covered = this.stepCircle(a, heading, length, radius, a.id === 'elephant');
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
    if (!this.follow(a, plan, speed, dt)) return;
    this.plans.delete(a);
    if (plan.water) {
      a.drinkMs = between(this.rng, DRINK.forMs);
      a.facing = toward(a, plan.water, a.facing);
    }
  }

  protected approach(a: Animal, at: Vec, speed: number, dt: number): boolean {
    const near = ANIMAL[a.id].radius + 0.3;
    if (distance(a, at) <= near) return true;
    this.plans.delete(a);
    this.follow(a, { target: at, ms: 1, stuckMs: 0 }, speed, dt);
    return distance(a, at) <= near;
  }

  /** The furthest clear spot along the throw; fruit sails over anything in between. */
  protected throwTarget(): Vec {
    const e = this.explorer;
    for (let d = FRUIT.distance; d > 0; d -= 0.25) {
      const p = { x: e.x + e.facing.x * d, y: e.y + e.facing.y * d };
      if (this.isFree(p, 0.5)) return p;
    }
    return { x: e.x, y: e.y };
  }

  /* ----- the crossing herd ----- */
  protected override stepMap(dt: number): void {
    const herd = this.herd;
    const river = this.river;
    if (!herd || !river) return;
    this.herdMs -= dt;
    if (herd.state === 'away') {
      if (this.herdMs > 0) return;
      const ford = river.fords[this.rng() < 0.5 ? 0 : 1]!;
      herd.state = 'warning';
      herd.x = ford.x;
      herd.dir = this.rng() < 0.5 ? 1 : -1;
      this.herdMs = HERD.warningMs;
      this.events.push({ type: 'herdWarning' });
    } else if (herd.state === 'warning') {
      if (this.herdMs > 0) return;
      herd.state = 'crossing';
      const from = river.y - herd.dir * HERD.run;
      for (let i = 0; i < HERD.members; i++) {
        const side = ((i % 3) - 1) * (HERD.width / 3);
        herd.members.push({ x: herd.x + side, y: from - herd.dir * i * HERD.spacing });
      }
      this.events.push({ type: 'herd' });
    } else {
      const e = this.explorer;
      const end = river.y + herd.dir * HERD.run;
      for (let i = herd.members.length - 1; i >= 0; i--) {
        const m = herd.members[i]!;
        m.y += (herd.dir * HERD.speed * dt) / 1000;
        if ((m.y - end) * herd.dir > 0) {
          herd.members.splice(i, 1);
          continue;
        }
        // They join the run at its start.
        if (Math.abs(m.y - river.y) > HERD.run || e.invulnerableMs > 0 || distance(m, e) > HERD.hitRadius) continue;
        this.loseLife({ type: 'trampled', livesLeft: this.lives - 1 });
        // Tumble clear of the run.
        const out = e.x < herd.x ? -1 : 1;
        for (let n = 0; n < 8; n++) this.stepCircle(e, { x: out, y: 0 }, 0.2, EXPLORER.radius);
      }
      if (!herd.members.length) {
        herd.state = 'away';
        this.herdMs = between(this.rng, HERD.everyMs);
      }
    }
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
    const aim = toward(a, this.waypoint(a, this.explorer, cfg.radius), a.facing);
    a.facing = rotateToward(a.facing, aim, (cfg.turnRate * dt) / 1000);
    const length = (speed * dt) / 1000;
    const covered = this.stepCircle(a, a.facing, length, cfg.radius, a.id === 'elephant');
    // A buffalo that runs into something stops there; the others slide round it.
    return a.id !== 'buffalo' || covered > length * 0.5;
  }
}
