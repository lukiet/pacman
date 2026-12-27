/** Part 1: maze trails. */
import Phaser from 'phaser';
import type { CoreTrailsWorld } from '../core';
import type { AnimalId, GameEvent, Vec } from '../shared/types';
import { COLOR, DEPTH, sortDepth, T } from './common';
import { grassKey, groundKey } from './park-art';
import { RoundScene } from './round';

const SIZE: Record<AnimalId | 'explorer', number> = {
  explorer: 1.45, lion: 1.65, leopard: 1.55, elephant: 1.95, buffalo: 1.75, rhino: 1.8,
};
/** Below this many CSS pixels per tile the whole map is too small, so the camera follows instead. */
const MIN_TILE = 24;

export class TrailsScene extends RoundScene<CoreTrailsWorld> {
  protected readonly mode = 'trails';
  protected readonly layout = 'dpad';
  private dots = new Map<string, Phaser.GameObjects.Image>();
  private bushes = new Map<string, Phaser.GameObjects.Image>();

  constructor() {
    super('trails');
  }

  protected actorSize(id: AnimalId | 'explorer'): number {
    return SIZE[id];
  }

  protected buildScenery(): void {
    const { width, height, walls, grass, dots } = this.world;
    const margin = 30 * T;
    this.add.tileSprite(-margin, -margin, width * T + margin * 2, height * T + margin * 2, 'rock-wall')
      .setOrigin(0).setTileScale(0.5).setTint(0x8a7b70).setDepth(DEPTH.backdrop);
    this.add.tileSprite(0, 0, width * T, height * T, groundKey(this.world.park))
      .setOrigin(0).setTileScale(0.5).setDepth(DEPTH.ground);

    const edges = this.add.graphics().setDepth(DEPTH.walls + 0.5);
    const open = (x: number, y: number): boolean =>
      x >= 0 && y >= 0 && x < width && y < height && !walls.has(`${x},${y}`);
    for (const key of walls) {
      const [x, y] = key.split(',').map(Number) as [number, number];
      this.add.image(x * T, y * T, 'rock-wall').setOrigin(0).setDisplaySize(T, T).setDepth(DEPTH.walls);
      edges.fillStyle(COLOR.ink);
      if (open(x, y - 1)) edges.fillRect(x * T, y * T, T, 5);
      if (open(x - 1, y)) edges.fillRect(x * T, y * T, 5, T);
      if (open(x + 1, y)) edges.fillRect((x + 1) * T - 5, y * T, 5, T);
      // A shadow along the foot of each wall gives the trails some depth.
      if (open(x, y + 1)) {
        edges.fillRect(x * T, (y + 1) * T - 5, T, 5);
        edges.fillStyle(COLOR.ink, 0.22).fillRect(x * T, (y + 1) * T, T, T * 0.16);
      }
    }

    for (const key of grass) {
      const [x, y] = key.split(',').map(Number) as [number, number];
      edges.fillStyle(COLOR.green, 0.6).fillRect(x * T, y * T, T, T);
      const tuft = grassKey(x, y);
      this.add.image((x + 0.5) * T, (y + 0.45) * T, tuft).setDisplaySize(T, T * 0.9).setDepth(DEPTH.dots);
      // The front row passes over the legs of anyone standing in the tile.
      this.add.image((x + 0.5) * T, (y + 1.04) * T, tuft).setOrigin(0.5, 1)
        .setDisplaySize(T * 1.04, T * 0.75).setDepth(sortDepth((y + 1) * T));
    }

    this.bushes = new Map([...this.world.bushes].map((key) => {
      const [x, y] = key.split(',').map(Number) as [number, number];
      return [key, this.add.image((x + 0.5) * T, (y + 0.92) * T, 'bush').setOrigin(0.5, 0.86)
        .setDisplaySize(T * 1.2, T * 1.2).setDepth(sortDepth((y + 0.92) * T))];
    }));

    this.dots = new Map([...dots].map((key) => {
      const [x, y] = key.split(',').map(Number) as [number, number];
      return [key, this.add.image((x + 0.5) * T, (y + 0.5) * T, 'dot').setDisplaySize(T * 0.55, T * 0.55).setDepth(DEPTH.dots)];
    }));
  }

  protected control(): void {
    const { input } = this.services;
    if (input.consumeStop()) this.world.stop();
    const dir = input.consumeDir();
    if (dir) this.world.queueDir(dir);
  }

  protected override onEvent(e: GameEvent): void {
    if (e.type !== 'bushCrushed') return;
    const key = `${Math.floor(e.x)},${Math.floor(e.y)}`;
    this.bushes.get(key)?.destroy();
    this.bushes.delete(key);
    this.add.image(e.x * T, e.y * T, 'stump').setDisplaySize(T, T).setDepth(DEPTH.dots);
  }

  protected syncScenery(): void {
    if (this.dots.size === this.world.dots.size) return;
    for (const [key, image] of this.dots) {
      if (this.world.dots.has(key)) continue;
      image.destroy();
      this.dots.delete(key);
    }
  }

  protected framing(cssW: number, cssH: number): { tile: number; focus: Vec; ease: number } {
    const { width, height, explorer } = this.world;
    const rows = height + this.headroom;
    const tile = Math.min(72, Math.max(Math.min(cssW / width, cssH / rows), Math.min(cssW / width, MIN_TILE)));
    return { tile, focus: explorer, ease: 140 };
  }
}
