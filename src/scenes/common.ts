import Phaser from 'phaser';

/** World pixels per tile. */
export const T = 64;

export const COLOR = {
  ink: 0x2b1a0e, cream: 0xfff4dc, ochre: 0xd9a441, earth: 0x8b4513,
  green: 0x7a8b3c, dusk: 0xe8763a, sky: 0x86b6c9, danger: 0xd7261e,
};

export const DEPTH = {
  backdrop: 0, ground: 1, water: 2, walls: 3, dots: 4, cones: 5, shadows: 6,
  /** Characters and tall things sort by the y of their feet within this band. */
  actors: 10,
  canopy: 20, night: 25, dust: 27, marks: 30, tint: 40, edge: 41, banner: 50,
};

export const sortDepth = (feetY: number): number => DEPTH.actors + feetY / 10_000;

export const dpr = (): number => Math.min(3, Math.max(1, window.devicePixelRatio || 1));

export const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Outlined text drawn at device resolution. Scale it by `u / dpr()` (u = world units per CSS pixel)
 * so it keeps the same size on screen and stays sharp at any zoom.
 */
export function label(scene: Phaser.Scene, text: string, cssPx: number, color = '#FFF4DC'): Phaser.GameObjects.Text {
  const k = dpr();
  return scene.add.text(0, 0, text, {
    fontFamily: '"Trebuchet MS", ui-rounded, system-ui, sans-serif',
    fontStyle: 'bold',
    fontSize: `${Math.round(cssPx * k)}px`,
    color,
    stroke: '#2B1A0E',
    strokeThickness: Math.round(cssPx * k * 0.25),
    align: 'center',
  }).setOrigin(0.5);
}
