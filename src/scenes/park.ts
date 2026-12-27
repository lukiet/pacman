/** Part 2: the open park, with a camera that follows the explorer. */
import Phaser from 'phaser';
import type { CoreParkWorld } from '../core';
import { HERD } from '../core/config';
import type { AnimalId, GameEvent, Prop, Vec } from '../shared/types';
import { COLOR, DEPTH, dpr, label, reducedMotion, sortDepth, T } from './common';
import { grassKey, groundKey } from './park-art';
import { RoundScene } from './round';

const SIZE: Record<AnimalId | 'explorer', number> = {
  explorer: 1.7, lion: 2.1, leopard: 1.9, elephant: 2.9, buffalo: 2.3, rhino: 2.5,
};

export class ParkScene extends RoundScene<CoreParkWorld> {
  protected readonly mode = 'park';
  protected readonly layout = 'stick';
  private trees: { prop: Prop; image: Phaser.GameObjects.Image }[] = [];
  private bushes = new Map<string, Phaser.GameObjects.Image>();
  private water?: Phaser.GameObjects.TileSprite;
  private herdMarks?: Phaser.GameObjects.Graphics;
  private herdWord?: Phaser.GameObjects.Text;
  private beasts: Phaser.GameObjects.Image[] = [];

  constructor() {
    super('park');
  }

  protected actorSize(id: AnimalId | 'explorer'): number {
    return SIZE[id];
  }

  protected buildScenery(): void {
    const { width, height, props } = this.world;
    const margin = 30 * T;
    this.trees = [];
    this.bushes = new Map();
    this.beasts = [];
    this.water = undefined;
    this.herdMarks = undefined;
    this.herdWord = undefined;
    this.add.tileSprite(-margin, -margin, width * T + margin * 2, height * T + margin * 2, 'rock-wall')
      .setOrigin(0).setTileScale(0.5).setTint(0x8a7b70).setDepth(DEPTH.backdrop);
    this.add.tileSprite(0, 0, width * T, height * T, groundKey(this.world.park))
      .setOrigin(0).setTileScale(0.5).setDepth(DEPTH.ground);
    if (this.world.park === 'amboseli') this.buildSkyline();
    this.buildRiver();
    const patches = this.add.graphics().setDepth(DEPTH.ground + 0.5);
    patches.lineStyle(8, COLOR.ink).strokeRect(0, 0, width * T, height * T);

    for (const p of props) {
      const x = p.x * T;
      const y = p.y * T;
      const r = p.radius * T;
      // Where a standing thing meets the ground.
      const base = y + r * 0.7;
      switch (p.kind) {
        case 'water':
          patches.fillStyle(COLOR.green, 0.45).fillCircle(x, y, r * 1.35);
          this.add.image(x, y, 'water').setDisplaySize(r * 2.15, r * 2.15).setDepth(DEPTH.water);
          break;
        case 'rock':
          this.add.image(x, base, 'rock').setOrigin(0.5, 0.86).setDisplaySize(r * 2.3, r * 2.3).setDepth(sortDepth(base));
          break;
        case 'bush':
          this.bushes.set(`${p.x},${p.y}`,
            this.add.image(x, base, 'bush').setOrigin(0.5, 0.86).setDisplaySize(r * 2.5, r * 2.5).setDepth(sortDepth(base)));
          break;
        case 'tree': {
          const image = this.add.image(x, base, 'tree').setOrigin(0.5, 0.93)
            .setDisplaySize(r * 4.2, r * 4.2).setDepth(sortDepth(base));
          this.trees.push({ prop: p, image });
          break;
        }
        case 'grass': {
          patches.fillStyle(COLOR.green, 0.55).fillCircle(x, y, r);
          const size = T * 0.95;
          const rows = Math.max(2, Math.round((r * 2) / (size * 0.75)));
          for (let i = 0; i < rows; i++) {
            const dy = -r + ((i + 0.8) * 2 * r) / rows;
            const half = Math.sqrt(Math.max(0, r * r - (dy - r / rows) ** 2));
            const count = Math.max(1, Math.round((half * 2) / (size * 0.95)));
            for (let j = 0; j < count; j++) {
              const dx = count === 1 ? 0 : -half * 0.65 + (j * half * 1.3) / (count - 1);
              this.add.image(x + dx, y + dy + size * 0.1, grassKey(Math.round(p.x * 3) + j, i)).setOrigin(0.5, 1)
                .setDisplaySize(size, size * 0.72).setAlpha(0.95).setDepth(sortDepth(y + dy)).setFlipX((i + j) % 2 === 1);
            }
          }
          break;
        }
      }
    }
  }

  protected control(): void {
    this.world.setMove(this.services.input.vector());
  }

  /** Amboseli: sky and the great mountain beyond the far edge. */
  private buildSkyline(): void {
    const w = this.world.width * T;
    const sky = 5;
    this.headroom = sky;
    this.add.rectangle(-30 * T, -30 * T, w + 60 * T, 30 * T, COLOR.sky).setOrigin(0).setDepth(DEPTH.ground);
    for (const [x, size] of [[0.5, 6.5], [0.1, 3], [0.88, 3.5]] as const) {
      this.add.image(w * x, 4, 'mountain').setOrigin(0.5, 1).setDisplaySize(size * T, size * T * 0.82)
        .setDepth(DEPTH.ground + 0.2);
    }
  }

  private buildRiver(): void {
    const river = this.world.river;
    if (!river) return;
    const w = this.world.width * T;
    const top = (river.y - river.width / 2) * T;
    const h = river.width * T;
    this.water = this.add.tileSprite(0, top, w, h, 'river').setOrigin(0).setTileScale(0.5).setDepth(DEPTH.water);
    const banks = this.add.graphics().setDepth(DEPTH.water + 0.2);
    for (const f of river.fords) {
      const left = (f.x - f.width / 2) * T;
      this.add.tileSprite(left, top, f.width * T, h, 'ford').setOrigin(0).setTileScale(0.5).setDepth(DEPTH.water + 0.1);
      banks.lineStyle(5, COLOR.ink, 0.5).lineBetween(left, top, left, top + h)
        .lineBetween(left + f.width * T, top, left + f.width * T, top + h);
    }
    banks.lineStyle(9, 0x8b5a2b).lineBetween(0, top, w, top).lineBetween(0, top + h, w, top + h);
    this.herdMarks = this.add.graphics().setDepth(DEPTH.cones + 0.5);
    this.herdWord = label(this, 'HERD!', 22, '#FF8A73').setDepth(DEPTH.marks + 4).setVisible(false);
    this.beasts = Array.from({ length: HERD.members }, () =>
      this.add.image(0, 0, 'wildebeest').setOrigin(0.5, 0.9).setVisible(false));
  }

  protected override wading(): boolean {
    const { river, explorer } = this.world;
    return river !== null && Math.abs(explorer.y - river.y) < river.width / 2;
  }

  protected override onEvent(e: GameEvent): void {
    if (e.type !== 'bushCrushed') return;
    const key = `${e.x},${e.y}`;
    const bush = this.bushes.get(key);
    if (!bush) return;
    this.add.image(bush.x, bush.y, 'stump').setOrigin(0.5, 0.86)
      .setDisplaySize(bush.displayWidth, bush.displayHeight).setDepth(DEPTH.dots);
    bush.destroy();
    this.bushes.delete(key);
  }

  /** Canopies thin out while someone is behind them; the river runs; the herd crosses. */
  protected syncScenery(time: number, view: Phaser.Geom.Rectangle): void {
    const actors: Vec[] = [this.world.explorer, ...this.world.animals];
    for (const { prop, image } of this.trees) {
      const behind = actors.some((a) =>
        Math.abs(a.x - prop.x) < prop.radius * 2 && a.y < prop.y + 0.2 && a.y > prop.y - prop.radius * 3.5);
      image.setAlpha(behind ? 0.45 : 1);
    }
    if (this.water && !reducedMotion()) this.water.tilePositionX = time / 25;
    this.syncHerd(time, view);
  }

  private syncHerd(time: number, view: Phaser.Geom.Rectangle): void {
    const { herd, river } = this.world;
    if (!herd || !river || !this.herdMarks || !this.herdWord) return;
    const g = this.herdMarks.clear();
    const coming = herd.state !== 'away';
    const x = herd.x * T;
    const from = (river.y - HERD.run) * T;
    const to = (river.y + HERD.run) * T;
    if (coming) {
      // The whole run is marked, with arrows showing which way they will come.
      const half = ((herd.width / 2) + HERD.hitRadius * 0.5) * T;
      const pulse = reducedMotion() ? 0.3 : 0.22 + 0.14 * Math.abs(Math.sin(time / 160));
      g.fillStyle(COLOR.danger, herd.state === 'warning' ? pulse : 0.16).fillRect(x - half, from, half * 2, to - from);
      g.lineStyle(4, COLOR.danger, 0.9).lineBetween(x - half, from, x - half, to).lineBetween(x + half, from, x + half, to);
      g.lineStyle(9, COLOR.cream, 0.9);
      for (let y = from + T; y < to; y += 2.5 * T) {
        const tip = y + herd.dir * T * 0.35;
        g.beginPath();
        g.moveTo(x - T * 0.5, tip - herd.dir * T * 0.5);
        g.lineTo(x, tip);
        g.lineTo(x + T * 0.5, tip - herd.dir * T * 0.5);
        g.strokePath();
      }
    }
    // The word stays on screen, so the warning is seen from anywhere.
    this.herdWord.setVisible(herd.state === 'warning').setScale(this.u / dpr()).setPosition(
      Phaser.Math.Clamp(x, view.x + 44 * this.u, view.right - 44 * this.u),
      Phaser.Math.Clamp(this.world.explorer.y * T - 3 * T, view.y + 110 * this.u, view.bottom - 40 * this.u));

    this.beasts.forEach((beast, i) => {
      const m = herd.members[i];
      const shown = m !== undefined && Math.abs(m.y - river.y) <= HERD.run;
      beast.setVisible(shown);
      if (!shown) return;
      const feet = (m.y + 0.4) * T;
      const step = Math.floor(time / 110 + i) % 2;
      beast.setTexture(step ? 'wildebeest' : 'wildebeest-2').setFlipX(Math.round(m.x * 10) % 2 === 0)
        .setDisplaySize(T * 1.9, T * 1.9).setPosition(m.x * T, feet - step * 5).setDepth(sortDepth(feet));
    });
  }

  protected framing(cssW: number, cssH: number): { tile: number; focus: Vec; ease: number } {
    const e = this.world.explorer;
    const tile = Phaser.Math.Clamp(Math.min(cssW, cssH) / 11, 30, 72);
    // Look a little ahead of where the explorer is heading.
    return { tile, focus: { x: e.x + e.facing.x * 2.5, y: e.y + e.facing.y * 2.5 }, ease: 220 };
  }
}
