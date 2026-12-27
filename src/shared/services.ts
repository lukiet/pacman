/** Contracts for art, audio, UI, input and saving. Owned by the lead designer. */
import type { AnimalId, Dir, PhotoResult, Rating, Vec } from './types';

/* ---------- art (src/art) ---------- */
export type Pose = 'walk0' | 'walk1' | 'rest' | 'charge';
/** Texture keys. All animals are drawn facing RIGHT; scenes flip for left. */
export const animalKey = (id: AnimalId, pose: Pose): string => `animal-${id}-${pose}`;
export type SceneryKey =
  | 'ground' | 'rock-wall' | 'tall-grass' | 'rock' | 'tree' | 'bush' | 'water' | 'dot' | 'shadow'
  | 'tall-grass-2' | 'leopard-tree' | 'leopard-tail' | 'stump' | 'fruit'
  | 'river' | 'ford' | 'flamingo' | 'flamingo-fly' | 'flamingo-fly-2' | 'wildebeest' | 'wildebeest-2'
  | 'dust' | 'mountain' | 'torch' | 'ground-mara' | 'ground-amboseli' | 'ground-tsavo' | 'ground-nakuru';
export const EXPLORER_KEY = 'explorer';
/*
 * src/art/index.ts must export:
 *   loadArt(scene: Phaser.Scene): void          // call from preload()
 *   svgDataUrl(animal: AnimalId, pose: Pose): string   // for DOM use (photo card, album)
 */

/* ---------- audio (src/audio) ---------- */
export type SfxName =
  | 'shutter' | 'dot' | 'step' | 'alert' | 'charge' | 'hit' | 'win' | 'lose' | 'click' | `call-${AnimalId}`
  | 'throw' | 'munch' | 'crunch' | 'combo' | 'mission' | 'flap' | 'splash' | 'wind' | 'herd';
export interface Sound {
  unlock(): void;                 // call from a user gesture
  play(name: SfxName): void;
  startAmbience(): void;
  stopAmbience(): void;
  setMuted(muted: boolean): void;
  readonly muted: boolean;
}
/* src/audio/index.ts must export: createSound(): Sound */

/* ---------- input (src/ui) ---------- */
export interface Input {
  /** Latest direction pressed since the last call, else null. For maze mode. */
  consumeDir(): Dir | null;
  /** Held movement (keys or thumb stick), length 0..1. For park mode. */
  vector(): Vec;
  consumeShutter(): boolean;
  /** Maze mode: the player asked to stand still. */
  consumeStop(): boolean;
  consumePause(): boolean;
  /** Show on-screen controls on touch devices; 'none' hides them. */
  setLayout(layout: 'dpad' | 'stick' | 'none'): void;
}

/* ---------- save (src/ui) ---------- */
export interface SaveData {
  version: 1;
  bestScore: { trails: number; park: number };
  album: Partial<Record<AnimalId, { rating: Rating; score: number }>>;
  muted: boolean;
}
export interface SaveStore {
  get(): SaveData;
  recordPhoto(photo: PhotoResult): void;                       // keeps the best per animal
  recordScore(mode: 'trails' | 'park', score: number): boolean; // true if new best
  setMuted(muted: boolean): void;
}

/* ---------- UI (src/ui) ---------- */
export type Mode = 'trails' | 'park';
export interface HudData {
  score: number; lives: number; timeLeftMs: number; filmLeft: number;
  photographed: AnimalId[]; targets: AnimalId[]; level: number;
}
export interface RoundResult {
  mode: Mode; won: boolean; score: number; newBest: boolean;
  photos: PhotoResult[]; level: number;
}
export type ResultChoice = 'again' | 'next' | 'menu';
export interface Ui {
  showMenu(): Promise<Mode>;                  // includes how-to-play and album access
  showHud(data: HudData): void;               // cheap to call every frame
  hideHud(): void;
  showPause(): Promise<'resume' | 'menu'>;
  showPhoto(photo: PhotoResult): Promise<void>;   // freeze-frame reveal; resolves when dismissed
  showResults(result: RoundResult): Promise<ResultChoice>;
}
/*
 * src/ui/index.ts must export:
 *   createStore(): SaveStore
 *   createInput(root: HTMLElement): Input
 *   createUi(root: HTMLElement, store: SaveStore, sound: Sound): Ui
 */
