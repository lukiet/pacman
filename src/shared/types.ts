/** Shared contracts. Owned by the lead designer: do not edit without asking. */

export type AnimalId = 'lion' | 'leopard' | 'elephant' | 'buffalo' | 'rhino';
export const ANIMALS: readonly AnimalId[] = ['lion', 'leopard', 'elephant', 'buffalo', 'rhino'];

export type Dir = 'up' | 'down' | 'left' | 'right';

/** resting: bonus shot. roaming: normal. alert: has noticed you. charging: dangerous. */
export type Mood = 'resting' | 'roaming' | 'alert' | 'charging';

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
}

export type GameEvent =
  | { type: 'dot' }
  | { type: 'alert'; animal: AnimalId }
  | { type: 'charge'; animal: AnimalId }
  | { type: 'hit'; animal: AnimalId; livesLeft: number }
  | { type: 'sunset' }                      // round time ran out
  | { type: 'allPhotographed' }
  | { type: 'gameOver' };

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
  update(dtMs: number): GameEvent[];
  /** Returns null if nothing is in frame or no film is left. */
  takePhoto(): PhotoResult | null;
}

/** Part 1: maze trails. */
export interface TrailsWorld extends WorldBase {
  readonly walls: ReadonlySet<string>;      // "col,row"
  readonly grass: ReadonlySet<string>;      // "col,row", walkable cover
  readonly dots: ReadonlySet<string>;       // "col,row"
  /** Remembered until it can be applied (turn queue). */
  queueDir(dir: Dir): void;
  /** Stand still (to hide in grass or from the rhino). queueDir moves again. */
  stop(): void;
}

export type PropKind = 'grass' | 'rock' | 'tree' | 'bush' | 'water';
export interface Prop extends Vec { kind: PropKind; radius: number }

/** Part 2: open park. */
export interface ParkWorld extends WorldBase {
  readonly props: readonly Prop[];
  /** Movement vector with length 0..1. */
  setMove(v: Vec): void;
}
