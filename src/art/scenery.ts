/** Scenery textures. 'rock-wall', 'river', 'ford' and every 'ground' repeat seamlessly. */
import type { SceneryKey } from '../shared/services';
import { line, oval, path, svg, wrap } from './draw';
import { flamingo, flamingoFly, wildebeest } from './wildlife';
import { ford, groundAmboseli, groundMara, groundNakuru, groundTsavo, mountain, river } from './parks';
import { dustPuff, fruit, leopardTail, leopardTree, stump, tallGrass2, torch } from './props';

const speckle = (points: readonly (readonly [number, number, number])[], color: string): string =>
  points.map(([x, y, r]) => oval(x, y, r * 1.5, r, color, 0)).join('');

const tuft = (x: number, y: number): string => line(`M${x - 5} ${y - 6}L${x - 2} ${y}M${x} ${y - 9}V${y}M${x + 5} ${y - 6}L${x + 2} ${y}`, 2, '#B9892F');

// Deliberately quiet so animals stand out against it.
const ground = (): string =>
  '<rect width="128" height="128" fill="#D9A441"/>' +
  wrap(
    128,
    speckle([[14, 20, 3], [70, 12, 2], [108, 46, 3], [40, 70, 2], [88, 96, 3], [8, 108, 2], [60, 122, 2.5]], '#CC9636') +
      speckle([[44, 30, 2], [96, 18, 2.5], [22, 58, 2], [72, 60, 3], [118, 104, 2], [34, 98, 2.5]], '#E4B454') +
      tuft(26, 44) + tuft(90, 76) + tuft(56, 108),
  );

const boulder = (d: string, fill: string): string => path(d, fill, 3);

const rockWall = (): string =>
  '<rect width="64" height="64" fill="#5E3717"/>' +
  wrap(
    64,
    boulder('M3 8Q14 -3 30 4Q38 14 30 25Q16 31 5 24Q-1 16 3 8Z', '#A0612B') +
      boulder('M37 5Q48 1 59 8Q65 20 56 28Q43 30 36 22Q33 11 37 5Z', '#8B4F22') +
      boulder('M14 33Q28 28 40 34Q47 47 37 57Q22 63 13 54Q7 42 14 33Z', '#955828') +
      boulder('M46 35Q58 30 70 38Q76 50 66 59Q52 63 46 54Q42 43 46 35Z', '#A96A30') +
      line('M9 10q6-6 15-4M41 9q7-3 14 2M18 37q8-5 17-1M51 39q7-4 13 1', 2.5, '#CF9451'),
  );

const blade = (x: number, h: number, lean: number, fill: string): string =>
  path(`M${x - 6} 60Q${x - 4} ${60 - h * 0.6} ${x + lean} ${60 - h}Q${x + 4} ${60 - h * 0.5} ${x + 6} 60Z`, fill, 2.5);

// Fills the tile so that neighbouring cells read as one patch of cover.
const tallGrass = (): string =>
  blade(8, 40, -5, '#66762F') + blade(24, 52, -3, '#66762F') + blade(42, 48, 5, '#66762F') + blade(56, 42, 4, '#66762F') +
  blade(14, 34, 3, '#7A8B3C') + blade(33, 42, 2, '#8FA046') + blade(50, 32, -4, '#7A8B3C') +
  path('M2 61q8-9 15-3q7-8 15-1q8-7 16 0q8-6 14 4z', '#7A8B3C', 2.5);

const rock = (): string =>
  oval(64, 110, 56, 11, '#000" fill-opacity=".18', 0) +
  path('M12 104Q8 70 34 52Q50 24 80 34Q106 44 110 70Q124 86 116 106Q64 122 12 104Z', '#9C8A78') +
  path('M34 56Q50 30 78 39Q92 46 96 58Q70 50 58 62Q46 58 34 56Z', '#BBA992', 0) +
  line('M58 62L52 82L60 94M96 70l-10 14', 3) +
  path('M6 112q2-18 14-8q10-8 14 8zM96 112q6-16 14-6q10-4 10 8z', '#7A8B3C', 3);

/** An umbrella acacia: the flat crown that says "savanna". */
const tree = (): string =>
  oval(64, 119, 38, 7, '#000" fill-opacity=".18', 0) +
  path('M56 120Q62 92 58 76L32 52L40 48L62 66L62 44L72 44L70 68L90 48L98 52L72 80Q70 100 76 120Z', '#8B4513') +
  path('M4 52Q2 36 22 34Q22 18 46 20Q58 6 78 16Q102 12 106 30Q126 32 124 50Q116 62 98 56Q84 66 66 56Q48 66 34 56Q14 64 4 52Z', '#7A8B3C') +
  path('M22 36Q28 24 46 25Q58 12 76 21Q94 18 100 30Q80 28 70 34Q56 28 44 36Z', '#97A84C', 0) +
  line('M28 48q7 5 14 0M72 46q7 5 14 0M100 44q5 4 10 0', 2.5, '#55652A');

const bush = (): string =>
  oval(64, 112, 54, 10, '#000" fill-opacity=".18', 0) +
  path('M14 108Q0 88 20 76Q14 50 42 52Q52 28 76 42Q102 34 104 62Q128 70 116 94Q122 110 100 112L28 112Q18 112 14 108Z', '#66762F') +
  path('M24 76Q22 58 43 59Q54 37 74 49Q92 43 96 60Q76 56 66 68Q50 60 24 76Z', '#8FA046', 0) +
  line('M32 92q8 6 16 0M66 82q8 6 16 0M84 100q7 5 14 0', 3, '#3F4D1C') +
  [[44, 80], [90, 76], [60, 100]].map(([x, y]) => oval(x, y, 4, 4, '#E8763A', 2)).join('');

const water = (): string =>
  path('M6 66Q4 30 36 18Q64 2 92 16Q126 30 122 68Q122 106 86 116Q56 128 30 112Q6 100 6 66Z', '#B07C3C') +
  path('M17 66Q16 38 42 29Q64 16 88 27Q112 39 110 67Q110 96 82 104Q58 114 38 101Q18 90 17 66Z', '#86B6C9', 3) +
  line('M34 52q9-6 18 0t18 0M58 82q9-6 18 0t18 0M36 88q6-4 12 0', 3.5, '#D6EDF2');

const dot = (): string =>
  oval(32, 32, 11, 11, '#FFF4DC', 5) + oval(29, 29, 3.5, 3.5, '#fff', 0);

const shadow = (): string =>
  oval(32, 32, 30, 12, '#2B1A0E" fill-opacity=".14', 0) + oval(32, 32, 22, 8, '#2B1A0E" fill-opacity=".18', 0);

export const SCENERY: Record<SceneryKey, { size: 64 | 128 | 256; draw: () => string }> = {
  ground: { size: 128, draw: ground },
  'rock-wall': { size: 64, draw: rockWall },
  'tall-grass': { size: 64, draw: tallGrass },
  rock: { size: 128, draw: rock },
  tree: { size: 128, draw: tree },
  bush: { size: 128, draw: bush },
  water: { size: 128, draw: water },
  dot: { size: 64, draw: dot },
  shadow: { size: 64, draw: shadow },
  'tall-grass-2': { size: 64, draw: tallGrass2 },
  'leopard-tree': { size: 128, draw: leopardTree },
  'leopard-tail': { size: 64, draw: leopardTail },
  stump: { size: 128, draw: stump },
  fruit: { size: 64, draw: fruit },
  river: { size: 128, draw: river },
  ford: { size: 128, draw: ford },
  flamingo: { size: 128, draw: flamingo },
  'flamingo-fly': { size: 128, draw: () => flamingoFly(true) },
  'flamingo-fly-2': { size: 128, draw: () => flamingoFly(false) },
  wildebeest: { size: 128, draw: () => wildebeest('walk0') },
  'wildebeest-2': { size: 128, draw: () => wildebeest('walk1') },
  dust: { size: 128, draw: dustPuff },
  mountain: { size: 256, draw: mountain },
  torch: { size: 256, draw: torch },
  'ground-mara': { size: 256, draw: groundMara },
  'ground-amboseli': { size: 256, draw: groundAmboseli },
  'ground-tsavo': { size: 256, draw: groundTsavo },
  'ground-nakuru': { size: 256, draw: groundNakuru },
};

export const scenerySvg = (key: SceneryKey): string => svg(SCENERY[key].size, SCENERY[key].draw());
