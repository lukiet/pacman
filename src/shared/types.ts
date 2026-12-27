/** Shared contracts. Owned by the lead designer: do not edit without asking. */

export type AnimalId = 'lion' | 'leopard' | 'elephant' | 'buffalo' | 'rhino';
export const ANIMALS: readonly AnimalId[] = ['lion', 'leopard', 'elephant', 'buffalo', 'rhino'];

export type Dir = 'up' | 'down' | 'left' | 'right';

/**
 * resting: bonus shot. roaming: normal. alert: has noticed you. charging: dangerous.
 * eating (your fruit) and drinking (at water) are distracted: poor sight, bonus shot.
 */
export type Mood = 'resting' | 'roaming' | 'alert' | 'charging' | 'eating' | 'drinking';

/** savanna is the plain classic park; the other four are themed. */
export type ParkId = 'savanna' | 'mara' | 'amboseli' | 'tsavo' | 'nakuru';
export const THEMED_PARKS: readonly ParkId[] = ['mara', 'amboseli', 'tsavo', 'nakuru'];

export type MissionId = 'restingLion' | 'unseen' | 'grassShot' | 'charging' | 'fruitSnack';
export interface Mission {
  id: MissionId;
  /** Plain English, ready to show. */
  text: string;
  bonus: number;
  status: 'open' | 'done' | 'failed';
}

/** A wedge ahead of the explorer: what the camera (and at night the torch) reaches. */
export interface Cone {
  range: number;        // tiles
  halfAngle: number;    // radians, either side of explorer.facing
}

export type Rating = 'blurry' | 'good' | 'great' | 'cover';

export interface Vec { x: number; y: number }

/** Positions are in tile units (floats); (0,0) is the top-left corner; an actor's x,y is its centre. */
export interface AnimalView extends Vec {
  id: AnimalId;
  mood: Mood;
  facing: Vec;          // unit vector
  alertness: number;    // 0..1, charge starts at 1
  hidden: boolean;      // e.g. leopard up a tree
}

export interface ExplorerView extends Vec {
  facing: Vec;
  moving: boolean;
  hidden: boolean;      // in tall grass
  invulnerableMs: number;
}

export interface PhotoResult {
  animal: AnimalId;
  rating: Rating;
  score: number;
  distance: number;     // tiles
  mood: Mood;
  facingCamera: boolean;
  /** Length of the combo this shot belongs to, when 2 or more. score already includes it. */
  combo?: number;
}

/** A thrown fruit. It flies from `from` to (x,y), then lies there until eaten. */
export interface Fruit extends Vec {
  from: Vec;
  /** 0 when thrown, 1 once it has landed. */
  progress: number;
  /** The animal walking to it or eating it, else null. */
  eater: AnimalId | null;
}

/** Flamingos (Lake Nakuru). While airborne, draw them taking off. */
export interface Flock extends Vec {
  radius: number;
  airborne: boolean;
}

export type GameEvent =
  | { type: 'dot' }
  | { type: 'alert'; animal: AnimalId }
  | { type: 'charge'; animal: AnimalId }
  | { type: 'hit'; animal: AnimalId; livesLeft: number }
  | { type: 'sunset' }                      // round time ran out
  | { type: 'allPhotographed' }
  | { type: 'gameOver' }
  | { type: 'fruitThrown' }
  | { type: 'fruitLanded'; x: number; y: number }
  | { type: 'eating'; animal: AnimalId }
  | { type: 'bushCrushed'; x: number; y: number }     // centre of the bush that went
  | { type: 'combo'; count: number; bonus: number }
  | { type: 'mission'; mission: MissionId; bonus: number }
  | { type: 'missionFailed'; mission: MissionId }
  | { type: 'herdWarning' }
  | { type: 'herd' }
  | { type: 'trampled'; livesLeft: number }           // by the crossing herd
  | { type: 'dustStart' }
  | { type: 'dustEnd' }
  | { type: 'flamingos'; x: number; y: number };

export interface WorldBase {
  readonly width: number;                   // tiles
  readonly height: number;                  // tiles
  readonly explorer: ExplorerView;
  readonly animals: readonly AnimalView[];
  readonly score: number;
  readonly lives: number;
  readonly timeLeftMs: number;
  readonly photos: readonly PhotoResult[];  // every photo taken this round
  readonly filmLeft: number;
  readonly over: boolean;
  readonly park: ParkId;
  readonly night: boolean;
  /** Game speed, 0.6 to 1. */
  readonly speed: number;
  /** How far and wide a photo can be taken right now (night and dust shrink it). */
  readonly camera: Cone;
  /** The torch beam to draw at night, else null. */
  readonly torch: Cone | null;
  /** Dust storm strength, 0 (clear) to 1. */
  readonly dust: number;
  readonly fruit: readonly Fruit[];
  readonly fruitLeft: number;
  readonly flocks: readonly Flock[];
  /** Sharp photos of different animals in a row. */
  readonly combo: number;
  readonly mission: Mission | null;
  /** How far this animal can see right now: use it to draw its cone. */
  sightRange(animal: AnimalView): number;
  /** Throw a fruit the way the explorer faces. False if none are left. */
  throwFruit(): boolean;
  update(dtMs: number): GameEvent[];
  /** Returns null if nothing is in frame or no film is left. */
  takePhoto(): PhotoResult | null;
}

/** Part 1: maze trails. */
export interface TrailsWorld extends WorldBase {
  readonly walls: ReadonlySet<string>;      // "col,row"
  readonly grass: ReadonlySet<string>;      // "col,row", walkable cover
  readonly dots: ReadonlySet<string>;       // "col,row"
  /** Bushes blocking a trail until an elephant walks through. */
  readonly bushes: ReadonlySet<string>;     // "col,row"
  /** Remembered until it can be applied (turn queue). */
  queueDir(dir: Dir): void;
  /** Stand still (to hide in grass or from the rhino). queueDir moves again. */
  stop(): void;
}

export type PropKind = 'grass' | 'rock' | 'tree' | 'bush' | 'water';
export interface Prop extends Vec { kind: PropKind; radius: number }

/** A river running left to right across the park, crossable only at the fords. */
export interface River {
  y: number;            // centre line
  width: number;        // top bank to bottom bank
  fords: readonly { x: number; width: number }[];
}

/** The crossing herd (Maasai Mara). Run out of its path. */
export interface Herd {
  state: 'away' | 'warning' | 'crossing';
  /** Column the herd runs along, and its direction (1 = downwards). */
  x: number;
  width: number;
  dir: 1 | -1;
  members: readonly Vec[];
}

/** Part 2: open park. */
export interface ParkWorld extends WorldBase {
  /** Bushes are removed when an elephant crushes them (see the bushCrushed event). */
  readonly props: readonly Prop[];
  readonly river: River | null;
  readonly herd: Herd | null;
  /** Movement vector with length 0..1. */
  setMove(v: Vec): void;
}
