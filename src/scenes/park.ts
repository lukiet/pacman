/** Part 2: the open park, with a camera that follows the explorer. */
import Phaser from 'phaser';
import { createParkWorld, type CoreParkWorld } from '../core';
import type { AnimalId, Prop, Vec } from '../shared/types';
import { COLOR, DEPTH, sortDepth, T } from './common';
import { RoundScene } from './round';

const SIZE: Record<AnimalId | 'explorer', number> = {
  explorer: 1.7, lion: 2.1, leopard: 1.9, elephant: 2.9, buffalo: 2.3, rhino: 2.5,
};

export class ParkScene extends RoundScene<CoreParkWorld> {
  protected readonly mode = 'park';
  protected readonly layout = 'stick';
  private trees: { prop: Prop; image: Phaser.GameObjects.Image }[] = [];

  constructor() {
    super('park');
  }

  protected createWorld(level: number): CoreParkWorld {
    return createParkWorld(level);
  }

  protected actorSize(id: AnimalId | 'explorer'): number {
    return SIZE[id];
  }

  protected buildScenery(): void {
    const { width, height, props } = this.world;
    const margin = 30 * T;
    this.trees = [];
    this.add.tileSprite(-margin, -margin, width * T + margin * 2, height * T + margin * 2, 'rock-wall')
      .setOrigin(0).setTileScale(0.5).setTint(0x8a7b70).setDepth(DEPTH.backdrop);
    this.add.tileSprite(0, 0, width * T, height * T, 'ground').setOrigin(0).setTileScale(0.5).setDepth(DEPTH.ground);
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
          this.add.image(x, base, 'bush').setOrigin(0.5, 0.86).setDisplaySize(r * 2.5, r * 2.5).setDepth(sortDepth(base));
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
              this.add.image(x + dx, y + dy + size * 0.1, 'tall-grass').setOrigin(0.5, 1)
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

  /** Canopies thin out while someone is behind them. */
  protected syncScenery(): void {
    const actors: Vec[] = [this.world.explorer, ...this.world.animals];
    for (const { prop, image } of this.trees) {
      const behind = actors.some((a) =>
        Math.abs(a.x - prop.x) < prop.radius * 2 && a.y < prop.y + 0.2 && a.y > prop.y - prop.radius * 3.5);
      image.setAlpha(behind ? 0.45 : 1);
    }
  }

  protected framing(cssW: number, cssH: number): { tile: number; focus: Vec; ease: number } {
    const e = this.world.explorer;
    const tile = Phaser.Math.Clamp(Math.min(cssW, cssH) / 11, 30, 72);
    // Look a little ahead of where the explorer is heading.
    return { tile, focus: { x: e.x + e.facing.x * 2.5, y: e.y + e.facing.y * 2.5 }, ease: 220 };
  }
}
