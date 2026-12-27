/** Rules shared by both parts: senses, moods, charging, photos, scoring and the round. */
import type {
  AnimalId, AnimalView, Cone, ExplorerView, Flock, Fruit, GameEvent, Mission, MissionId, ParkId, PhotoResult, Vec, WorldBase,
} from '../shared/types';
import {
  ALERT, ANIMAL, COMBO, DIFFICULTY, DRINK, DUST, EXPLORER, FLAMINGO, FRUIT, LEOPARD_HIDE, LIGHT_SLEEP, LION_BURST,
  MISSIONS, NIGHT, PARKS, PHOTO, ROUND, SPEED,
} from './config';
import { angleBetween, between, clamp, distance, pick, toward, type Rng } from './math';
import { evaluateShot, photographed, targetsForLevel } from './photo';

export interface Animal extends AnimalView {
  /** Time left before it can notice anything. */
  calmMs: number;
  /** Time left in the current rest or roam spell. */
  phaseMs: number;
  resting: boolean;
  chargeLeftMs: number;
  /** Leopard only: time until it next hides, or until it climbs down. */
  hideMs: number;
  /** Time left drinking. */
  drinkMs: number;
}

export interface RoundOptions {
  park?: ParkId;
  night?: boolean;
  /** 0.6 to 1; slows the whole game, sunset included. */
  speed?: number;
  /** A particular mission, or false for none. Chosen by the rng when left out. */
  mission?: MissionId | false;
  /** Advance in whole 16 ms steps, so that play does not depend on the frame rate. */
  fixedStep?: boolean;
}

interface Bait extends Fruit {
  flightMs: number;
  lifeMs: number;
  seekMs: number;
  eatMs: number;
  claim: Animal | null;
}

/** What the game rules offer beyond the shared contracts. */
export interface Aim { animal: Animal; photo: PhotoResult }

export interface CoreWorld extends WorldBase {
  readonly level: number;
  readonly targets: readonly AnimalId[];
  /** True once every target has a sharp photo. */
  readonly won: boolean;
  readonly fruit: readonly Fruit[];
  /** The shot the shutter would take right now, without taking it. */
  aim(): Aim | null;
  /** False if something between the two points blocks the view. */
  canSee(a: Vec, b: Vec): boolean;
}

export abstract class World implements CoreWorld {
  abstract readonly width: number;
  abstract readonly height: number;
  readonly explorer: ExplorerView = {
    x: 0, y: 0, facing: { x: 0, y: -1 }, moving: false, hidden: false, invulnerableMs: 0,
  };
  readonly animals: Animal[] = [];
  readonly photos: PhotoResult[] = [];
  readonly targets: readonly AnimalId[];
  readonly level: number;
  score = 0;
  lives = ROUND.lives;
  timeLeftMs = ROUND.durationMs;
  filmLeft = ROUND.film;
  over = false;
  won = false;

  readonly park: ParkId;
  readonly night: boolean;
  readonly speed: number;
  readonly fruit: Bait[] = [];
  readonly flocks: (Flock & { ms: number })[] = [];
  fruitLeft = FRUIT.supply;
  combo = 0;
  dust = 0;
  readonly mission: Mission | null;

  protected events: GameEvent[] = [];
  protected readonly speedScale: number;
  private readonly alertScale: number;
  private stillMs = 0;
  private hiddenMs = 0;
  private readonly fixedStep: boolean;
  private banked = 0;
  private lastSharp: AnimalId | null = null;
  private spotted = false;
  /** Time until the next dust storm, or left in this one. */
  private dustMs: number;
  private dusty = false;

  constructor(level: number, protected readonly rng: Rng, options: RoundOptions = {}) {
    this.park = options.park && Object.hasOwn(PARKS, options.park) ? options.park : 'savanna';
    this.night = options.night === true;
    const speed = options.speed ?? 1;
    this.speed = Number.isFinite(speed) ? clamp(speed, SPEED.min, SPEED.max) : 1;
    this.fixedStep = options.fixedStep === true;
    this.dustMs = PARKS[this.park].dust ? between(rng, DUST.everyMs) : Infinity;
    const id = options.mission ?? pick(rng, Object.keys(MISSIONS) as MissionId[]);
    this.mission = id ? { id, ...MISSIONS[id], status: 'open' } : null;
    this.level = Math.max(1, Math.floor(level) || 1);
    this.targets = targetsForLevel(this.level);
    const steps = Math.min(this.level, DIFFICULTY.maxLevel) - 1;
    this.speedScale = DIFFICULTY.speedBase + DIFFICULTY.speedStep * steps;
    this.alertScale = DIFFICULTY.alertBase + DIFFICULTY.alertStep * steps;
  }

  /* ----- what a map provides ----- */
  protected abstract moveExplorer(dt: number): void;
  protected abstract isExplorerInGrass(): boolean;
  protected abstract lineOfSight(a: Vec, b: Vec): boolean;
  protected abstract roam(a: Animal, speed: number, dt: number): void;
  protected abstract startChargeMove(a: Animal): void;
  /** Returns false when the charge cannot go on (e.g. a buffalo hits something). */
  protected abstract chargeMove(a: Animal, speed: number, dt: number): boolean;
  /** Leopard: move toward a hiding place; true once it is there. */
  protected abstract seekHide(a: Animal, speed: number, dt: number): boolean;
  /** Where a fruit thrown from the explorer comes down. */
  protected abstract throwTarget(): Vec;
  /** Walk toward a fruit; true once close enough to eat it. */
  protected abstract approach(a: Animal, at: Vec, speed: number, dt: number): boolean;
  /** Hazards belonging to the map. */
  protected stepMap(_dt: number): void {}

  protected addAnimal(id: AnimalId, at: Vec, facing: Vec): Animal {
    const cfg = ANIMAL[id];
    // Lions start asleep so that the first level opens gently.
    const resting = id === 'lion';
    const animal: Animal = {
      id, x: at.x, y: at.y, facing: { ...facing }, mood: resting ? 'resting' : 'roaming',
      alertness: 0, hidden: false,
      calmMs: ROUND.startCalmMs,
      phaseMs: between(this.rng, resting ? cfg.restMs : cfg.roamMs),
      resting,
      chargeLeftMs: 0,
      hideMs: between(this.rng, LEOPARD_HIDE.everyMs),
      drinkMs: 0,
    };
    this.animals.push(animal);
    return animal;
  }

  update(dtMs: number): GameEvent[] {
    let left = (Number.isFinite(dtMs) ? Math.max(0, dtMs) : 0) * this.speed;
    if (this.fixedStep) {
      this.banked += left;
      for (; this.banked >= ROUND.subStepMs && !this.over; this.banked -= ROUND.subStepMs) this.step(ROUND.subStepMs);
    } else {
      while (left > 0 && !this.over) {
        const step = Math.min(left, ROUND.subStepMs);
        left -= step;
        this.step(step);
      }
    }
    const out = this.events;
    this.events = [];
    return out;
  }

  private step(dt: number): void {
    const e = this.explorer;
    e.invulnerableMs = Math.max(0, e.invulnerableMs - dt);
    this.moveExplorer(dt);
    e.hidden = this.isExplorerInGrass();
    this.stillMs = e.moving ? 0 : this.stillMs + dt;
    this.hiddenMs = e.hidden ? this.hiddenMs + dt : 0;
    this.stepDust(dt);
    this.stepFlocks(dt);
    this.stepFruit(dt);
    this.stepMap(dt);
    if (this.over) return;

    for (const a of this.animals) {
      this.updateAnimal(a, dt);
      this.checkHit(a);
      if (this.over) return;
    }

    this.timeLeftMs = Math.max(0, this.timeLeftMs - dt);
    if (this.timeLeftMs === 0) {
      this.over = true;
      this.events.push({ type: 'sunset' });
    }
  }

  private updateAnimal(a: Animal, dt: number): void {
    a.calmMs = Math.max(0, a.calmMs - dt);
    if (a.mood === 'charging') {
      this.updateCharge(a, dt);
      return;
    }
    const bait = this.fruit.find((f) => f.claim === a);
    if (bait) {
      this.takeBait(a, bait, dt);
      return;
    }
    if (a.id === 'leopard' && this.updateLeopardHiding(a, dt)) return;

    const cfg = ANIMAL[a.id];
    const sensed = this.sense(a);
    if (sensed > 0) {
      a.alertness += cfg.alertRise * this.alertScale * sensed * (dt / 1000);
      // A sleeper does not turn round until the noise has woken it.
      if (!a.resting) a.facing = toward(a, this.explorer, a.facing);
    } else if (a.resting && this.disturbs(a)) {
      a.alertness += cfg.alertRise * this.alertScale * LIGHT_SLEEP.rise * (dt / 1000);
    } else {
      a.alertness -= ALERT.fallPerS * (dt / 1000);
    }
    a.alertness = clamp(a.alertness, 0, 1);

    if (this.boils(a)) return;

    const wasAlert = a.mood === 'alert';
    if (a.alertness >= ALERT.enter || (wasAlert && a.alertness >= ALERT.exit)) {
      a.mood = 'alert';
      a.resting = false;
      a.drinkMs = 0;
      a.facing = toward(a, this.explorer, a.facing);
      if (!wasAlert) this.noticed(a);
      return;
    }

    if (a.drinkMs > 0) {
      a.drinkMs -= dt;
      a.mood = 'drinking';
      return;
    }

    a.phaseMs -= dt;
    if (a.phaseMs <= 0) {
      a.resting = !a.resting && this.rng() < cfg.restChance;
      a.phaseMs = between(this.rng, a.resting ? cfg.restMs : cfg.roamMs);
    }
    a.mood = a.resting ? 'resting' : 'roaming';
    if (!a.resting) this.roam(a, cfg.roamSpeed * this.speedScale, dt);
  }

  /** Alertness at its peak starts a charge; true if it did. */
  private boils(a: Animal): boolean {
    if (a.alertness < 1) return false;
    if (this.explorer.invulnerableMs === 0) {
      this.startCharge(a);
      return true;
    }
    a.alertness = 0.99;
    return false;
  }

  private noticed(a: Animal): void {
    this.events.push({ type: 'alert', animal: a.id });
    this.spot();
  }

  private spot(): void {
    this.spotted = true;
    if (this.mission?.id !== 'unseen' || this.mission.status !== 'open') return;
    this.mission.status = 'failed';
    this.events.push({ type: 'missionFailed', mission: 'unseen' });
  }

  private disturbs(a: Animal): boolean {
    const e = this.explorer;
    return a.calmMs === 0 && e.moving && !e.hidden && distance(a, e) <= LIGHT_SLEEP.hearing;
  }

  sightRange(a: AnimalView): number {
    const distracted = a.mood === 'resting' || a.mood === 'eating' || a.mood === 'drinking';
    return ANIMAL[a.id].sightRange * (distracted ? ALERT.restingSight : 1) *
      (this.night ? NIGHT.sight : 1) * (1 - this.dust * (1 - DUST.sight));
  }

  get camera(): Cone {
    const base = this.night ? NIGHT.torch : { range: PHOTO.range, halfAngle: PHOTO.halfAngle };
    return { range: base.range * (1 - this.dust * (1 - DUST.camera)), halfAngle: base.halfAngle };
  }

  get torch(): Cone | null {
    return this.night ? this.camera : null;
  }

  /* ----- weather and flamingos ----- */
  private stepDust(dt: number): void {
    if (this.dustMs === Infinity) return;
    this.dustMs -= dt;
    if (this.dustMs <= 0) {
      this.dusty = !this.dusty;
      this.dustMs = between(this.rng, this.dusty ? DUST.forMs : DUST.everyMs);
      this.events.push({ type: this.dusty ? 'dustStart' : 'dustEnd' });
    }
    this.dust = clamp(this.dust + ((this.dusty ? 1 : -1) * dt) / DUST.rampMs, 0, 1);
  }

  private stepFlocks(dt: number): void {
    const e = this.explorer;
    for (const f of this.flocks) {
      f.ms = Math.max(0, f.ms - dt);
      if (f.airborne) {
        if (f.ms === 0) {
          f.airborne = false;
          f.ms = FLAMINGO.restMs;
        }
        continue;
      }
      if (f.ms > 0 || !e.moving || distance(e, f) > f.radius + FLAMINGO.triggerRadius) continue;
      f.airborne = true;
      f.ms = FLAMINGO.airMs;
      this.events.push({ type: 'flamingos', x: f.x, y: f.y });
      for (const a of this.animals) {
        if (a.mood === 'charging' || a.calmMs > 0 || distance(a, f) > FLAMINGO.alarmRadius) continue;
        if (this.fruit.some((b) => b.claim === a)) continue;
        a.alertness = Math.min(0.9, a.alertness + FLAMINGO.alarm);
        a.facing = toward(a, f, a.facing);
        a.resting = false;
        a.hidden = false;
        a.drinkMs = 0;
        a.mood = 'alert';
        this.noticed(a);
      }
    }
  }

  /* ----- fruit ----- */
  throwFruit(): boolean {
    if (this.over || this.fruitLeft <= 0) return false;
    this.fruitLeft -= 1;
    const e = this.explorer;
    const from = { x: e.x, y: e.y };
    const to = this.throwTarget();
    this.fruit.push({
      ...to, from, progress: 0, eater: null, claim: null,
      flightMs: FRUIT.flightMs, lifeMs: FRUIT.lifeMs, seekMs: 0, eatMs: FRUIT.eatMs,
    });
    this.events.push({ type: 'fruitThrown' });
    return true;
  }

  private stepFruit(dt: number): void {
    for (const f of [...this.fruit]) {
      if (f.flightMs > 0) {
        f.flightMs = Math.max(0, f.flightMs - dt);
        f.progress = 1 - f.flightMs / FRUIT.flightMs;
        if (f.flightMs > 0) continue;
        this.events.push({ type: 'fruitLanded', x: f.x, y: f.y });
      }
      if (f.claim) continue;
      f.lifeMs -= dt;
      if (f.lifeMs <= 0) {
        this.removeFruit(f);
        continue;
      }
      let best: Animal | null = null;
      for (const a of this.animals) {
        if (a.hidden || this.fruit.some((o) => o.claim === a)) continue;
        const d = distance(a, f);
        if (d <= FRUIT.smellRadius && (!best || d < distance(best, f))) best = a;
      }
      if (!best) continue;
      // Food ends whatever it was doing, a charge included.
      if (best.mood === 'charging') this.calm(best, 0);
      best.alertness = 0;
      best.resting = false;
      best.drinkMs = 0;
      best.mood = 'roaming';
      f.claim = best;
      f.eater = best.id;
      f.seekMs = FRUIT.seekMs;
    }
  }

  private removeFruit(f: Bait): void {
    const i = this.fruit.indexOf(f);
    if (i >= 0) this.fruit.splice(i, 1);
  }

  private takeBait(a: Animal, f: Bait, dt: number): void {
    const sensed = this.sense(a) * FRUIT.attention;
    a.alertness = clamp(a.alertness + (sensed > 0
      ? ANIMAL[a.id].alertRise * this.alertScale * sensed
      : -ALERT.fallPerS) * (dt / 1000), 0, 1);
    if (a.alertness >= 1 && this.explorer.invulnerableMs === 0) {
      this.removeFruit(f);
      this.startCharge(a);
      return;
    }
    if (a.mood === 'eating') {
      f.eatMs -= dt;
      if (f.eatMs <= 0) {
        this.removeFruit(f);
        a.mood = 'roaming';
        a.phaseMs = between(this.rng, ANIMAL[a.id].roamMs);
      }
      return;
    }
    a.mood = 'roaming';
    f.seekMs -= dt;
    if (this.approach(a, f, ANIMAL[a.id].roamSpeed * this.speedScale * FRUIT.speedFactor, dt)) {
      if (distance(a, f) > 0.05) a.facing = toward(a, f, a.facing);
      a.mood = 'eating';
      this.events.push({ type: 'eating', animal: a.id });
    } else if (f.seekMs <= 0) {
      this.removeFruit(f);
    }
  }

  /** How strongly the animal notices the explorer right now; 0 if not at all. */
  private sense(a: Animal): number {
    if (a.calmMs > 0) return 0;
    const e = this.explorer;
    const cfg = ANIMAL[a.id];
    const d = distance(a, e);
    const range = this.sightRange(a);
    const inCone = d <= range && angleBetween(a.facing, toward(a, e, a.facing)) <= cfg.sightHalfAngle;
    const near = d <= ALERT.nearRadius;
    const visible = (!e.hidden || d <= ALERT.grassRadius) && (inCone || near) && this.lineOfSight(a, e);

    let reach = range;
    if (a.id === 'rhino') {
      // Short-sighted, sharp ears: only movement gives you away.
      if (this.stillMs >= EXPLORER.stillMs) return 0;
      if (!visible && d > cfg.hearingRange) return 0;
      reach = cfg.hearingRange;
    } else if (!visible) {
      return 0;
    }
    const attention = a.resting ? ALERT.restingRise : a.mood === 'drinking' ? DRINK.attention : 1;
    return (0.6 + clamp(1 - d / reach, 0, 1)) * attention;
  }

  private startCharge(a: Animal): void {
    a.mood = 'charging';
    a.resting = false;
    a.hidden = false;
    a.alertness = 1;
    a.drinkMs = 0;
    a.chargeLeftMs = ANIMAL[a.id].chargeMs;
    a.facing = toward(a, this.explorer, a.facing);
    this.startChargeMove(a);
    this.events.push({ type: 'charge', animal: a.id });
    this.spot();
  }

  private updateCharge(a: Animal, dt: number): void {
    const cfg = ANIMAL[a.id];
    a.chargeLeftMs -= dt;
    const lost =
      (a.id === 'rhino' && this.stillMs >= EXPLORER.stillMs) ||
      (this.hiddenMs >= ALERT.loseInGrassMs && distance(a, this.explorer) > ALERT.grassRadius);
    if (a.chargeLeftMs <= 0 || lost) {
      this.calm(a, ALERT.calmAfterChargeMs);
      return;
    }
    let speed = cfg.chargeSpeed * this.speedScale;
    if (a.id === 'lion' && (cfg.chargeMs - a.chargeLeftMs) % LION_BURST.periodMs > LION_BURST.burstMs) {
      speed *= LION_BURST.slowFactor;
    }
    if (!this.chargeMove(a, speed, dt)) this.calm(a, ALERT.calmAfterChargeMs);
  }

  protected calm(a: Animal, ms: number): void {
    a.mood = 'roaming';
    a.resting = false;
    a.alertness = 0;
    a.chargeLeftMs = 0;
    a.calmMs = ms;
    a.phaseMs = between(this.rng, ANIMAL[a.id].roamMs);
  }

  /** True while the leopard is busy hiding, so normal behaviour is skipped. */
  private updateLeopardHiding(a: Animal, dt: number): boolean {
    const d = distance(a, this.explorer);
    a.hideMs -= dt;
    if (a.hidden) {
      const startled = d <= LEOPARD_HIDE.startleDistance && this.explorer.invulnerableMs === 0 && a.calmMs === 0;
      if (startled || (a.hideMs <= 0 && d > LEOPARD_HIDE.revealDistance)) {
        a.hidden = false;
        a.hideMs = between(this.rng, LEOPARD_HIDE.everyMs);
        a.mood = 'roaming';
        a.facing = toward(a, this.explorer, a.facing);
        if (startled) {
          a.alertness = LEOPARD_HIDE.startleAlert;
          a.mood = 'alert';
          this.noticed(a);
        }
      }
      return true;
    }
    if (a.hideMs > 0 || a.mood === 'alert' || this.sense(a) > 0) return false;
    a.resting = false;
    a.mood = 'roaming';
    a.alertness = Math.max(0, a.alertness - ALERT.fallPerS * (dt / 1000));
    const arrived = this.seekHide(a, ANIMAL.leopard.roamSpeed * this.speedScale, dt);
    if (arrived && d > LEOPARD_HIDE.revealDistance) {
      a.hidden = true;
      a.alertness = 0;
      a.hideMs = between(this.rng, LEOPARD_HIDE.forMs);
    } else if (a.hideMs < -LEOPARD_HIDE.seekMs) {
      a.hideMs = between(this.rng, LEOPARD_HIDE.everyMs);
    }
    return true;
  }

  private checkHit(a: Animal): void {
    const e = this.explorer;
    if (a.mood !== 'charging' || e.invulnerableMs > 0) return;
    if (distance(a, e) > ANIMAL[a.id].hitRadius) return;
    if (a.id === 'rhino' && this.stillMs >= EXPLORER.stillMs) return;
    this.loseLife({ type: 'hit', animal: a.id, livesLeft: this.lives - 1 }, a);
  }

  protected loseLife(event: GameEvent, by?: Animal): void {
    this.lives -= 1;
    this.combo = 0;
    this.lastSharp = null;
    this.explorer.invulnerableMs = ROUND.invulnerableMs;
    this.events.push(event);
    for (const other of this.animals) {
      if (other === by || other.mood === 'charging') this.calm(other, ALERT.calmAfterHitMs);
    }
    if (this.lives <= 0) {
      this.over = true;
      this.events.push({ type: 'gameOver' });
    }
  }

  canSee(a: Vec, b: Vec): boolean {
    return this.lineOfSight(a, b);
  }

  aim(): Aim | null {
    if (this.over || this.filmLeft <= 0) return null;
    const e = this.explorer;
    const done = photographed(this.photos);
    const camera = this.camera;
    let best: Aim | null = null;
    for (const a of this.animals) {
      if (a.hidden) continue;
      const d = distance(e, a);
      if (d - ANIMAL[a.id].size > camera.range) continue;
      const offCentre = angleBetween(e.facing, toward(e, a, e.facing));
      if (offCentre > camera.halfAngle && d > ALERT.nearRadius) continue;
      if (!this.lineOfSight(e, a)) continue;
      const photo = this.reward(evaluateShot({
        animal: a.id,
        distance: d,
        offCentre,
        mood: a.mood,
        facingCamera: angleBetween(a.facing, toward(a, e, a.facing)) <= PHOTO.facingAngle,
        repeat: done.includes(a.id),
      }));
      if (!best || photo.score > best.photo.score) best = { animal: a, photo };
    }
    return best;
  }

  /** The night and combo multipliers. */
  private reward(photo: PhotoResult): PhotoResult {
    const count = photo.rating === 'blurry' ? 0 : this.comboWith(photo.animal);
    const multiplier = (this.night ? NIGHT.scoreFactor : 1) *
      Math.min(COMBO.max, 1 + COMBO.step * Math.max(0, count - 1));
    photo.score = Math.round((photo.score * multiplier) / 10) * 10;
    if (count > 1) photo.combo = count;
    return photo;
  }

  private comboWith(id: AnimalId): number {
    return this.lastSharp && this.lastSharp !== id ? this.combo + 1 : 1;
  }

  private checkMission(photo: PhotoResult | null): void {
    const m = this.mission;
    if (!m || m.status !== 'open') return;
    const sharp = photo !== null && photo.rating !== 'blurry';
    const great = photo?.rating === 'great' || photo?.rating === 'cover';
    const done = {
      restingLion: sharp && photo.animal === 'lion' && photo.mood === 'resting',
      unseen: this.won && !this.spotted,
      grassShot: great && this.explorer.hidden,
      charging: sharp && photo.mood === 'charging',
      fruitSnack: sharp && photo.mood === 'eating',
    }[m.id];
    if (!done) return;
    m.status = 'done';
    this.score += m.bonus;
    this.events.push({ type: 'mission', mission: m.id, bonus: m.bonus });
  }

  takePhoto(): PhotoResult | null {
    const best = this.aim();
    if (!best) return null;

    const { animal, photo } = best;
    this.filmLeft -= 1;
    this.photos.push(photo);
    this.score += photo.score;
    if (photo.rating === 'blurry') {
      this.combo = 0;
      this.lastSharp = null;
    } else {
      this.combo = this.comboWith(photo.animal);
      this.lastSharp = photo.animal;
      if (photo.combo) {
        const multiplier = Math.min(COMBO.max, 1 + COMBO.step * (photo.combo - 1));
        this.events.push({ type: 'combo', count: photo.combo, bonus: Math.round(photo.score * (1 - 1 / multiplier)) });
      }
    }
    if (animal.mood !== 'charging' && animal.mood !== 'eating' && animal.calmMs === 0 && animal.id !== 'rhino') {
      animal.alertness = Math.min(0.99, animal.alertness + ALERT.shutterAlert);
    }

    const sharp = photographed(this.photos);
    const all = this.targets.every((t) => sharp.includes(t));
    if (all) this.won = true;
    this.checkMission(photo);
    if (all) {
      this.over = true;
      this.events.push({ type: 'allPhotographed' });
    } else if (this.filmLeft === 0) {
      this.over = true;
      this.events.push({ type: 'sunset' });
    }
    return photo;
  }
}
