/**
 * Repeating backgrounds made from one small shared block. A TileSprite allocates a canvas of its
 * whole size, which for a map plus its border is over 100 MB and crashes phone browsers.
 */
import type Phaser from 'phaser';

/** Power of two, and a whole multiple of every background's repeat. */
const BLOCK = 512;

/** A BLOCK x BLOCK texture of `key` repeated at half its loaded size, built once. */
function blockKey(scene: Phaser.Scene, key: string): string {
  const name = `${key}-block`;
  if (scene.textures.exists(name)) return name;
  const source = scene.textures.get(key).getSourceImage() as HTMLImageElement;
  const step = source.width / 2;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = BLOCK;
  const g = canvas.getContext('2d');
  if (g) {
    for (let x = 0; x < BLOCK; x += step) {
      for (let y = 0; y < BLOCK; y += step) g.drawImage(source, x, y, step, step);
    }
  }
  scene.textures.addCanvas(name, canvas);
  return name;
}

/** Fills the rectangle (world units) with `key`. */
export function tiled(
  scene: Phaser.Scene, left: number, top: number, width: number, height: number,
  key: string, depth: number, tint?: number,
): void {
  const block = blockKey(scene, key);
  for (let x = 0; x < width; x += BLOCK) {
    for (let y = 0; y < height; y += BLOCK) {
      const image = scene.add.image(left + x, top + y, block).setOrigin(0).setDepth(depth);
      if (width - x < BLOCK || height - y < BLOCK) image.setCrop(0, 0, width - x, height - y);
      if (tint !== undefined) image.setTint(tint);
    }
  }
}
