/** How the explorer and the animals look. They only read the world, never change it. */
import Phaser from 'phaser';
import { ALERT } from '../core/config';
import { animalKey, type Pose } from '../shared/services';
import type { AnimalId, AnimalView, ExplorerView } from '../shared/types';
import { HERO_KEY } from './boot';
import { COLOR, DEPTH, dpr, label, sortDepth, T } from './common';

/** Distance walked (tiles) between the two walking frames. */
const STRIDE = 0.35;
/** The feet are this far below an actor's centre, in tiles. */
const FEET = 0.4;

export class AnimalActor {
  readonly sprite: Phaser.GameObjects.Image;
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly bubble: Phaser.GameObjects.Text;
  private readonly meter: Phaser.GameObjects.Graphics;
  private tail?: Phaser.GameObjects.Graphics;
  private walked = 0;
  private last: { x: number; y: number };
  private mood = '';
  private pop = 0;

  constructor(private readonly scene: Phaser.Scene, readonly id: AnimalId, view: AnimalView, readonly size: number) {
    this.shadow = scene.add.image(0, 0, 'shadow').setDepth(DEPTH.shadows).setDisplaySize(size * T * 0.85, size * T * 0.5);
    this.sprite = scene.add.image(0, 0, animalKey(id, 'walk0')).setOrigin(0.5, 0.9).setDisplaySize(size * T, size * T);
    this.meter = scene.add.graphics().setDepth(DEPTH.marks);
    this.bubble = label(scene, '', 18).setDepth(DEPTH.marks + 1);
    this.last = { x: view.x, y: view.y };
  }

  sync(view: AnimalView, time: number, dt: number, u: number): void {
    const moved = Math.hypot(view.x - this.last.x, view.y - this.last.y);
    this.last = { x: view.x, y: view.y };
    this.walked += moved;

    const shown = !view.hidden;
    this.sprite.setVisible(shown);
    this.shadow.setVisible(shown);
    this.tail?.setVisible(view.hidden);
    if (view.hidden) {
      this.meter.clear();
      this.bubble.setVisible(false);
      this.drawTail(view, time);
      return;
    }

    let pose: Pose = 'walk0';
    if (view.mood === 'charging') pose = 'charge';
    else if (view.mood === 'resting') pose = 'rest';
    else if (moved > 0 && Math.floor(this.walked / STRIDE) % 2) pose = 'walk1';
    this.sprite.setTexture(animalKey(this.id, pose)).setDisplaySize(this.size * T, this.size * T);
    if (view.facing.x < -0.2) this.sprite.setFlipX(true);
    else if (view.facing.x > 0.2) this.sprite.setFlipX(false);

    const x = view.x * T;
    const feet = (view.y + FEET) * T;
    const bob = view.mood === 'charging' ? Math.abs(Math.sin(time / 60)) * T * 0.1 : 0;
    // A slow breath while asleep.
    if (view.mood === 'resting') this.sprite.displayHeight *= 1 + Math.sin(time / 500) * 0.025;
    this.sprite.setPosition(x, feet - bob).setDepth(sortDepth(feet));
    this.shadow.setPosition(x, feet - T * 0.05);
    this.drawMood(view, time, dt, u, x, feet - this.size * T * 0.85);
  }

  /** A "!", "!!" or "z z" above the head, and a meter so alertness never relies on colour alone. */
  private drawMood(view: AnimalView, time: number, dt: number, u: number, x: number, top: number): void {
    if (view.mood !== this.mood) {
      this.mood = view.mood;
      const [text, color] =
        view.mood === 'charging' ? ['!!', '#FF5B45'] :
        view.mood === 'alert' ? ['!', '#FFD45C'] :
        view.mood === 'resting' ? ['z z', '#D6EDF2'] : ['', '#FFF4DC'];
      this.bubble.setText(text).setColor(color).setFontSize(Math.round((view.mood === 'resting' ? 15 : 28) * dpr()));
      this.pop = view.mood === 'alert' || view.mood === 'charging' ? 250 : 0;
    }
    this.pop = Math.max(0, this.pop - dt);
    const drift = view.mood === 'resting' ? Math.sin(time / 400) * 3 * u : 0;
    this.bubble
      .setVisible(this.bubble.text !== '')
      .setScale((u / dpr()) * (1 + this.pop / 250))
      .setPosition(x + drift, top - 22 * u);

    this.meter.clear();
    if (view.alertness < 0.05 || view.mood === 'charging') return;
    const w = 40 * u;
    const h = 7 * u;
    this.meter.fillStyle(COLOR.ink, 0.9).fillRect(x - w / 2 - 2 * u, top - 2 * u, w + 4 * u, h + 4 * u);
    this.meter.fillStyle(view.alertness >= ALERT.enter ? COLOR.dusk : 0xffe066).fillRect(x - w / 2, top, w * view.alertness, h);
  }

  /** The hidden leopard: a clump of leaves with a spotted tail curling out below it. */
  private drawTail(view: AnimalView, time: number): void {
    const x = view.x * T;
    const y = view.y * T;
    this.tail ??= this.scene.add.graphics().setDepth(DEPTH.canopy);
    const g = this.tail.clear().setVisible(true);
    const sway = Math.sin(time / 380) * T * 0.1;
    const at = (dx: number, dy: number): Phaser.Math.Vector2 => new Phaser.Math.Vector2(x + dx * T, y + dy * T);
    const curve = new Phaser.Curves.CubicBezier(
      at(0, -0.2), at(-0.2, 1.1), new Phaser.Math.Vector2(x + T * 0.45 + sway, y + T * 1.05),
      new Phaser.Math.Vector2(x + T * 0.45 + sway, y + T * 0.45),
    );
    const points = curve.getSpacedPoints(48);
    const stroke = (width: number, color: number): void => {
      g.fillStyle(color);
      for (const p of points) g.fillCircle(p.x, p.y, (width * T) / 2);
    };
    stroke(0.24, COLOR.ink);
    stroke(0.15, 0xf2b53d);
    g.fillStyle(COLOR.ink);
    for (let i = 14; i <= 38; i += 8) g.fillCircle(points[i]!.x, points[i]!.y, T * 0.045);
    g.fillCircle(points[48]!.x, points[48]!.y, T * 0.12);

    const leaves = [[-0.45, -0.3, 0.34], [0.05, -0.55, 0.42], [0.5, -0.3, 0.32], [0, -0.22, 0.34]] as const;
    g.fillStyle(COLOR.ink);
    for (const [dx, dy, r] of leaves) g.fillCircle(x + dx * T, y + dy * T, r * T + 4);
    g.fillStyle(COLOR.green);
    for (const [dx, dy, r] of leaves) g.fillCircle(x + dx * T, y + dy * T, r * T);
    g.fillStyle(0x97a84c);
    for (const [dx, dy, r] of leaves) g.fillCircle(x + (dx - 0.06) * T, y + (dy - 0.08) * T, r * T * 0.5);
  }
}

export class ExplorerActor {
  private readonly sprite: Phaser.GameObjects.Image;
  private readonly shadow: Phaser.GameObjects.Image;
  private step = 0;

  constructor(scene: Phaser.Scene, private readonly size: number) {
    this.shadow = scene.add.image(0, 0, 'shadow').setDepth(DEPTH.shadows).setDisplaySize(size * T * 0.65, size * T * 0.45);
    this.sprite = scene.add.image(0, 0, HERO_KEY).setOrigin(0.5, 0.97).setDisplaySize(size * T, size * T);
  }

  sync(view: ExplorerView, time: number, dt: number): void {
    this.step = view.moving ? this.step + dt / 90 : 0;
    const x = view.x * T;
    const feet = (view.y + FEET) * T;
    const hop = Math.abs(Math.sin(this.step)) * T * 0.09;
    if (view.facing.x < -0.2) this.sprite.setFlipX(true);
    else if (view.facing.x > 0.2) this.sprite.setFlipX(false);
    this.sprite
      .setPosition(x, feet - hop)
      .setAngle(Math.sin(this.step) * 5)
      .setDisplaySize(this.size * T, this.size * T * (view.moving ? 1 - hop / (T * 2) : 1))
      .setDepth(sortDepth(feet))
      .setAlpha(view.invulnerableMs > 0 && Math.floor(time / 110) % 2 ? 0.25 : view.hidden ? 0.8 : 1);
    this.shadow.setPosition(x, feet - T * 0.04);
  }
}
