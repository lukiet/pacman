import Phaser from 'phaser';
import { loadArt } from '../art';
import { EXPLORER_KEY } from '../shared/services';

/** The explorer cut out of its picture, redrawn square so that it can be mipmapped. */
export const HERO_KEY = 'hero';
const HERO_PX = 256;
/** The drawn part of public/assets/explorer.png. */
const CROP = { x: 84, y: 66, w: 280, h: 472 };

export class BootScene extends Phaser.Scene {
  constructor(private readonly ready: () => void) {
    super('boot');
  }

  preload(): void {
    loadArt(this);
  }

  create(): void {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = HERO_PX;
    const g = canvas.getContext('2d');
    if (g) {
      g.imageSmoothingQuality = 'high';
      const h = HERO_PX - 8;
      const w = (h * CROP.w) / CROP.h;
      const source = this.textures.get(EXPLORER_KEY).getSourceImage() as HTMLImageElement;
      g.drawImage(source, CROP.x, CROP.y, CROP.w, CROP.h, (HERO_PX - w) / 2, 4, w, h);
    }
    this.textures.addCanvas(HERO_KEY, canvas);
    this.ready();
  }
}
