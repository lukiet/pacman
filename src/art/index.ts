import type Phaser from 'phaser';
import { animalKey, EXPLORER_KEY, type Pose, type SceneryKey } from '../shared/services';
import { ANIMALS, type AnimalId } from '../shared/types';
import { animalSvg } from './animals';
import { SCENERY, scenerySvg } from './scenery';

const POSES: readonly Pose[] = ['walk0', 'walk1', 'rest', 'charge'];

/** Animal textures are 128x128; scenes size them with setDisplaySize. */
const ANIMAL_PX = 128;

// Base64 is required: Phaser's loader decodes data URLs with atob. The SVG is pure ASCII.
const toDataUrl = (source: string): string => `data:image/svg+xml;base64,${btoa(source)}`;

export const svgDataUrl = (animal: AnimalId, pose: Pose): string => toDataUrl(animalSvg(animal, pose));

export function loadArt(scene: Phaser.Scene): void {
  for (const id of ANIMALS) {
    for (const pose of POSES) {
      scene.load.svg(animalKey(id, pose), svgDataUrl(id, pose), { width: ANIMAL_PX, height: ANIMAL_PX });
    }
  }
  for (const key of Object.keys(SCENERY) as SceneryKey[]) {
    const size = SCENERY[key].size;
    scene.load.svg(key, toDataUrl(scenerySvg(key)), { width: size, height: size });
  }
  scene.load.image(EXPLORER_KEY, 'assets/explorer.png');
}
