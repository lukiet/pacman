/** Rules shared by both parts: senses, moods, charging, photos, scoring and the round. */
import type { AnimalId, AnimalView, ExplorerView, GameEvent, PhotoResult, Vec, WorldBase } from '../shared/types';
import { ALERT, ANIMAL, DIFFICULTY, EXPLORER, LEOPARD_HIDE, LION_BURST, PHOTO, ROUND } from './config';
import { angleBetween, between, clamp, distance, toward, type Rng } from './math';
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
}

/** What the game rules offer beyond the shared contracts. */
export interface Aim { animal: Animal; photo: PhotoResult }

export interface CoreWorld extends WorldBase {
  readonly level: number;
  readonly targets: readonly AnimalId[];
  /** True once every target has a sharp photo. */
  readonly won: boolean;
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

  protected events: GameEvent[] = [];
  protected readonly speedScale: number;
  private readonly alertScale: number;
  private stillMs = 0;
  private hiddenMs = 0;

  constructor(level: number, protected readonly rng: Rng) {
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
    };
    this.animals.push(animal);
    return animal;
  }

  update(dtMs: number): GameEvent[] {
    let left = Number.isFinite(dtMs) ? Math.max(0, dtMs) : 0;
    while (left > 0 && !this.over) {
      const step = Math.min(left, ROUND.subStepMs);
      left -= step;
      this.step(step);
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
    if (a.id === 'leopard' && this.updateLeopardHiding(a, dt)) return;

    const cfg = ANIMAL[a.id];
    const sensed = this.sense(a);
    if (sensed > 0) {
      a.alertness += cfg.alertRise * this.alertScale * sensed * (dt / 1000);
      a.facing = toward(a, this.explorer, a.facing);
    } else {
      a.alertness -= ALERT.fallPerS * (dt / 1000);
    }
    a.alertness = clamp(a.alertness, 0, 1);

    if (a.alertness >= 1) {
      if (this.explorer.invulnerableMs === 0) {
        this.startCharge(a);
        return;
      }
      a.alertness = 0.99;
    }

    const wasAlert = a.mood === 'alert';
    if (a.alertness >= ALERT.enter || (wasAlert && a.alertness >= ALERT.exit)) {
      a.mood = 'alert';
      a.resting = false;
      if (!wasAlert) this.events.push({ type: 'alert', animal: a.id });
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

  /** How strongly the animal notices the explorer right now; 0 if not at all. */
  private sense(a: Animal): number {
    if (a.calmMs > 0) return 0;
    const e = this.explorer;
    const cfg = ANIMAL[a.id];
    const d = distance(a, e);
    const range = cfg.sightRange * (a.resting ? ALERT.restingSight : 1);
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
    return (0.6 + clamp(1 - d / reach, 0, 1)) * (a.resting ? ALERT.restingRise : 1);
  }

  private startCharge(a: Animal): void {
    a.mood = 'charging';
    a.resting = false;
    a.hidden = false;
    a.alertness = 1;
    a.chargeLeftMs = ANIMAL[a.id].chargeMs;
    a.facing = toward(a, this.explorer, a.facing);
    this.startChargeMove(a);
    this.events.push({ type: 'charge', animal: a.id });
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

  private calm(a: Animal, ms: number): void {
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
          this.events.push({ type: 'alert', animal: a.id });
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
    this.lives -= 1;
    e.invulnerableMs = ROUND.invulnerableMs;
    this.events.push({ type: 'hit', animal: a.id, livesLeft: this.lives });
    for (const other of this.animals) {
      if (other === a || other.mood === 'charging') this.calm(other, ALERT.calmAfterHitMs);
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
    let best: Aim | null = null;
    for (const a of this.animals) {
      if (a.hidden) continue;
      const d = distance(e, a);
      if (d - ANIMAL[a.id].size > PHOTO.range) continue;
      const offCentre = angleBetween(e.facing, toward(e, a, e.facing));
      if (offCentre > PHOTO.halfAngle && d > ALERT.nearRadius) continue;
      if (!this.lineOfSight(e, a)) continue;
      const photo = evaluateShot({
        animal: a.id,
        distance: d,
        offCentre,
        mood: a.mood,
        facingCamera: angleBetween(a.facing, toward(a, e, a.facing)) <= PHOTO.facingAngle,
        repeat: done.includes(a.id),
      });
      if (!best || photo.score > best.photo.score) best = { animal: a, photo };
    }
    return best;
  }

  takePhoto(): PhotoResult | null {
    const best = this.aim();
    if (!best) return null;

    const { animal, photo } = best;
    this.filmLeft -= 1;
    this.photos.push(photo);
    this.score += photo.score;
    if (animal.mood !== 'charging' && animal.calmMs === 0 && animal.id !== 'rhino') {
      animal.alertness = Math.min(0.99, animal.alertness + ALERT.shutterAlert);
    }

    const sharp = photographed(this.photos);
    if (this.targets.every((t) => sharp.includes(t))) {
      this.won = true;
      this.over = true;
      this.events.push({ type: 'allPhotographed' });
    } else if (this.filmLeft === 0) {
      this.over = true;
      this.events.push({ type: 'sunset' });
    }
    return photo;
  }
}
