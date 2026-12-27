/** Things both parts share besides the actors: fruit, flamingos, night and dust. */
import Phaser from 'phaser';
import type { CoreWorld } from '../core';
import type { Flock, Fruit } from '../shared/types';
import { DEPTH, reducedMotion, sortDepth, T } from './common';

const NIGHT_INK = 0x0b1030;
/** Torch picture size, in multiples of the camera's reach. */
const TORCH_SPREAD = 3;
const PUFFS = 16;
const BIRDS = 4;

export class Effects {
  private fruit = new Map<Fruit, Phaser.GameObjects.Image>();
  private flocks: { flock: Flock; birds: Phaser.GameObjects.Image[]; lift: number }[];
  private torch?: Phaser.GameObjects.Image;
  private shade?: Phaser.GameObjects.Graphics;
  private eyes?: Phaser.GameObjects.Graphics;
  private haze?: Phaser.GameObjects.Rectangle;
  private puffs: Phaser.GameObjects.Image[] = [];

  constructor(private readonly scene: Phaser.Scene, private readonly world: CoreWorld) {
    this.flocks = world.flocks.map((flock) => ({
      flock, lift: 0,
      birds: Array.from({ length: BIRDS }, (_, i) =>
        scene.add.image(0, 0, 'flamingo').setOrigin(0.5, 0.92).setFlipX(i % 2 === 1)),
    }));
    if (world.night) {
      this.shade = scene.add.graphics().setDepth(DEPTH.night);
      this.torch = scene.add.image(0, 0, 'torch').setDepth(DEPTH.night);
      this.eyes = scene.add.graphics().setDepth(DEPTH.night + 0.5);
    }
  }

  sync(view: Phaser.Geom.Rectangle, time: number, dt: number, u: number): void {
    this.syncFruit();
    this.syncFlocks(time, dt);
    this.syncNight(view, u);
    this.syncDust(view, time);
  }

  private syncFruit(): void {
    const live = new Set(this.world.fruit);
    for (const [f, image] of this.fruit) {
      if (live.has(f)) continue;
      image.destroy();
      this.fruit.delete(f);
    }
    for (const f of this.world.fruit) {
      let image = this.fruit.get(f);
      if (!image) {
        image = this.scene.add.image(0, 0, 'fruit');
        this.fruit.set(f, image);
      }
      const t = f.progress;
      const x = (f.from.x + (f.x - f.from.x) * t) * T;
      const ground = (f.from.y + (f.y - f.from.y) * t + 0.25) * T;
      const height = Math.sin(t * Math.PI) * 1.6 * T;
      image.setPosition(x, ground - height).setDisplaySize(T * 0.65, T * 0.65).setAngle(t * 360)
        .setDepth(t < 1 ? DEPTH.canopy : sortDepth(ground));
    }
  }

  private syncFlocks(time: number, dt: number): void {
    for (const group of this.flocks) {
      const { flock, birds } = group;
      group.lift = Phaser.Math.Clamp(group.lift + (flock.airborne ? dt / 500 : -dt / 900), 0, 1);
      const lift = group.lift;
      birds.forEach((bird, i) => {
        const angle = (i / BIRDS) * Math.PI * 2 + 0.6;
        const spread = flock.radius * (0.75 + lift * 1.6);
        const x = (flock.x + Math.cos(angle) * spread) * T;
        const ground = (flock.y + Math.sin(angle) * spread * 0.6 + 0.4) * T;
        const flap = reducedMotion() ? 0 : Math.floor(time / 140 + i) % 2;
        bird.setTexture(lift > 0.05 ? (flap ? 'flamingo-fly' : 'flamingo-fly-2') : 'flamingo')
          .setPosition(x, ground - lift * (1.4 + (i % 2) * 0.5) * T)
          .setDisplaySize(T * 1.15, T * 1.15)
          .setDepth(lift > 0.05 ? DEPTH.canopy : sortDepth(ground));
      });
    }
  }

  private syncNight(view: Phaser.Geom.Rectangle, u: number): void {
    const { torch, shade, eyes } = this;
    if (!torch || !shade || !eyes) return;
    const e = this.world.explorer;
    const size = this.world.camera.range * TORCH_SPREAD * T;
    // The pool of light leans the way the explorer faces.
    const x = Math.round((e.x + e.facing.x * 1.2) * T);
    const y = Math.round((e.y + e.facing.y * 1.2) * T);
    torch.setPosition(x, y).setDisplaySize(size, size);
    const half = size / 2;
    const left = x - half;
    const right = x + half;
    const top = y - half;
    const bottom = y + half;
    const pad = 4;
    shade.clear().fillStyle(NIGHT_INK, 0.9);
    const fill = (x0: number, y0: number, x1: number, y1: number): void => {
      if (x1 > x0 && y1 > y0) shade.fillRect(x0, y0, x1 - x0, y1 - y0);
    };
    fill(view.x - pad, view.y - pad, view.right + pad, top);
    fill(view.x - pad, bottom, view.right + pad, view.bottom + pad);
    fill(view.x - pad, top, left, bottom);
    fill(right, top, view.right + pad, bottom);

    // Eyes shine in the dark, so night is tense rather than blind.
    eyes.clear();
    const range = this.world.camera.range;
    for (const a of this.world.animals) {
      if (a.hidden || a.mood === 'resting' || Math.hypot(a.x - e.x, a.y - e.y) < range) continue;
      const side = a.facing.x < 0 ? -1 : 1;
      const ex = (a.x + side * 0.5) * T;
      const ey = (a.y - 0.45) * T;
      for (const d of [-1, 1]) {
        eyes.fillStyle(a.mood === 'charging' ? 0xff6a4d : 0xf4e36b, 0.95).fillCircle(ex + d * 4.5 * u, ey, 2.6 * u);
      }
    }
  }

  private syncDust(view: Phaser.Geom.Rectangle, time: number): void {
    const dust = this.world.dust;
    if (dust <= 0) {
      this.haze?.setVisible(false);
      for (const p of this.puffs) p.setVisible(false);
      return;
    }
    this.haze ??= this.scene.add.rectangle(0, 0, 1, 1, 0xc79f66).setOrigin(0).setDepth(DEPTH.dust);
    while (this.puffs.length < PUFFS) this.puffs.push(this.scene.add.image(0, 0, 'dust').setDepth(DEPTH.dust));
    this.haze.setVisible(true).setPosition(view.x - 2, view.y - 2).setSize(view.width + 4, view.height + 4)
      .setAlpha(dust * 0.3);
    const still = reducedMotion();
    const span = Math.max(view.width, view.height);
    this.puffs.forEach((p, i) => {
      const drift = still ? 0 : (time / (2600 + (i % 5) * 500)) % 1;
      const fx = ((i * 0.37) + drift) % 1;
      const fy = (i * 0.618) % 1;
      const size = span * (0.35 + (i % 4) * 0.09);
      p.setVisible(true).setDisplaySize(size, size).setAlpha(dust * 0.5).setAngle(still ? i * 40 : time / 40 + i * 40)
        .setPosition(view.x - size / 2 + fx * (view.width + size), view.y + fy * view.height);
    });
  }
}
