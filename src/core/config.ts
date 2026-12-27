/** Every tunable number of the game rules. Distances are in tiles, times in ms, speeds in tiles/s. */
import type { AnimalId, PropKind, Rating } from '../shared/types';

export const ROUND = {
  durationMs: 90_000,
  lives: 3,
  film: 10,
  invulnerableMs: 2500,
  /** Animals notice nothing for this long at the start of a round. */
  startCalmMs: 2000,
  subStepMs: 16,
  dotScore: 10,
};

export const DIFFICULTY = {
  /** Multiplier on animal speed: base at level 1, plus step per level. */
  speedBase: 0.85,
  speedStep: 0.05,
  /** Multiplier on how fast alertness rises. */
  alertBase: 0.75,
  alertStep: 0.08,
  maxLevel: 8,
};

export const EXPLORER = {
  trailsSpeed: 4,
  parkSpeed: 4.2,
  radius: 0.35,
  /** Park: speed multiplier in tall grass. */
  grassSlow: 0.6,
  /** Trails: a turn pressed this far past a junction still counts. */
  cornerSlack: 0.15,
  /** Not moving for this long counts as standing still (rhino). */
  stillMs: 250,
};

export const ALERT = {
  /** Alertness at which the mood becomes 'alert', and below which it relaxes again. */
  enter: 0.35,
  exit: 0.2,
  fallPerS: 0.3,
  /** An animal senses you this close even from behind. */
  nearRadius: 1,
  /** Tall grass hides you unless an animal is this close. */
  grassRadius: 0.8,
  restingSight: 0.6,
  restingRise: 0.5,
  /** A charge is abandoned after the explorer has been hidden this long. */
  loseInGrassMs: 500,
  calmAfterChargeMs: 3000,
  calmAfterHitMs: 5000,
  /** The shutter click raises the subject's alertness. */
  shutterAlert: 0.12,
};

export const PHOTO = {
  range: 6,
  /** Half angle of the explorer's forward cone, radians. */
  halfAngle: (55 * Math.PI) / 180,
  /** At or inside this distance the shot is as close as it gets. */
  closeDistance: 1.5,
  /** Animal counts as facing the camera within this angle, radians. */
  facingAngle: (60 * Math.PI) / 180,
  closeWeight: 0.7,
  centreWeight: 0.3,
  facingBonus: 0.1,
  moodBonus: 0.15,
  /** closeness below this is 'blurry'. */
  blurryCloseness: 0.35,
  greatQuality: 0.6,
  coverQuality: 0.9,
  coverCloseness: 0.7,
  baseScore: 100,
  closeScore: 400,
  centreScore: 100,
  facingScoreBonus: 0.5,
  moodScoreBonus: 0.5,
  ratingScore: { blurry: 0.2, good: 1, great: 1.3, cover: 1.8 } satisfies Record<Rating, number>,
  /** Score multiplier for an animal already photographed sharply. */
  repeatFactor: 0.25,
};

export interface AnimalConfig {
  roamSpeed: number;
  chargeSpeed: number;
  chargeMs: number;
  sightRange: number;
  sightHalfAngle: number;
  hearingRange: number;
  /** Alertness per second at medium distance. */
  alertRise: number;
  /** Park collision radius, and how much nearer it looks to the camera. */
  radius: number;
  size: number;
  hitRadius: number;
  /** Park: radians per second while charging. */
  turnRate: number;
  restChance: number;
  restMs: [number, number];
  roamMs: [number, number];
}

const deg = (d: number) => (d * Math.PI) / 180;

export const ANIMAL: Record<AnimalId, AnimalConfig> = {
  lion: {
    roamSpeed: 1.6, chargeSpeed: 5, chargeMs: 3000, sightRange: 5.5, sightHalfAngle: deg(40),
    hearingRange: 0, alertRise: 0.55, radius: 0.5, size: 0, hitRadius: 0.7, turnRate: 6,
    restChance: 0.65, restMs: [4000, 7000], roamMs: [3000, 6000],
  },
  leopard: {
    roamSpeed: 2, chargeSpeed: 4.4, chargeMs: 2500, sightRange: 5, sightHalfAngle: deg(45),
    hearingRange: 0, alertRise: 0.65, radius: 0.45, size: 0, hitRadius: 0.65, turnRate: 5,
    restChance: 0.2, restMs: [2000, 4000], roamMs: [4000, 7000],
  },
  elephant: {
    roamSpeed: 1, chargeSpeed: 2.8, chargeMs: 3500, sightRange: 5, sightHalfAngle: deg(50),
    hearingRange: 0, alertRise: 0.4, radius: 0.7, size: 0.7, hitRadius: 0.95, turnRate: 2.5,
    restChance: 0.3, restMs: [3000, 5000], roamMs: [4000, 8000],
  },
  buffalo: {
    roamSpeed: 1.4, chargeSpeed: 5.4, chargeMs: 3000, sightRange: 6, sightHalfAngle: deg(35),
    hearingRange: 0, alertRise: 0.55, radius: 0.6, size: 0.3, hitRadius: 0.8, turnRate: 0.4,
    restChance: 0.2, restMs: [2000, 4000], roamMs: [4000, 8000],
  },
  rhino: {
    roamSpeed: 1.2, chargeSpeed: 4.6, chargeMs: 3000, sightRange: 2.5, sightHalfAngle: deg(45),
    hearingRange: 5, alertRise: 0.6, radius: 0.65, size: 0.4, hitRadius: 0.85, turnRate: 3,
    restChance: 0.3, restMs: [3000, 5000], roamMs: [3000, 7000],
  },
};

export const LION_BURST = { periodMs: 1100, burstMs: 700, slowFactor: 0.45 };

export const LEOPARD_HIDE = {
  everyMs: [8000, 12000] as [number, number],
  forMs: [3000, 5000] as [number, number],
  /** It only climbs down on its own when you are farther than this. */
  revealDistance: 2.5,
  /** Walking this close startles it out of the tree. */
  startleDistance: 1.5,
  startleAlert: 0.6,
  /** Park: give up looking for a tree after this long. */
  seekMs: 8000,
};

export const SPAWN = {
  trailsMinDistance: 12,
  parkMinDistance: 16,
  animalSpacing: 3,
};

export const PARK = {
  width: 30,
  height: 40,
  /** Free space kept between solid props and the edge, so nothing can get trapped. */
  solidGap: 1.6,
  solid: ['rock', 'tree', 'bush', 'water'] as PropKind[],
  blocksSight: ['tree', 'bush'] as PropKind[],
  waterholes: 3,
  trees: 22,
  rocks: 14,
  bushes: 20,
  grassPatches: 14,
  tuftsPerPatch: [5, 9] as [number, number],
  radius: {
    water: [1.6, 2.4], tree: [0.6, 0.85], rock: [0.5, 0.9], bush: [0.6, 0.8], grass: [0.8, 1.1],
  } satisfies Record<PropKind, [number, number]>,
  /** Chance that a roaming animal heads for a waterhole. */
  waterBias: 0.3,
  wanderDistance: 8,
};
