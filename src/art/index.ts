import type Phaser from 'phaser';
import { animalKey, EXPLORER_KEY, type Pose, type SceneryKey } from '../shared/services';
import { ANIMALS, type AnimalId } from '../shared/types';
import { animalSvg } from './animals';
import { SCENERY, scenerySvg } from './scenery';

const POSES: readonly Pose[] = ['walk0', 'walk1', 'rest', 'charge'];

/** Loaded at twice the drawing size so they stay sharp on dense screens. */
const ANIMAL_PX = 256;

// Base64 is required: Phaser's loader decodes data URLs with atob. The SVG is pure ASCII.
const toDataUrl = (source: string): string => `data:image/svg+xml;base64,${btoa(source)}`;

export const svgDataUrl = (animal: AnimalId, pose: Pose): string => toDataUrl(animalSvg(animal, pose));

export const sceneryDataUrl = (key: SceneryKey): string => toDataUrl(scenerySvg(key));

export function loadArt(scene: Phaser.Scene): void {
  for (const id of ANIMALS) {
    for (const pose of POSES) {
      scene.load.svg(animalKey(id, pose), svgDataUrl(id, pose), { width: ANIMAL_PX, height: ANIMAL_PX });
    }
  }
  for (const key of Object.keys(SCENERY) as SceneryKey[]) {
    const size = SCENERY[key].size * 2;
    scene.load.svg(key, toDataUrl(scenerySvg(key)), { width: size, height: size });
  }
  scene.load.image(EXPLORER_KEY, 'assets/explorer.png');
}
