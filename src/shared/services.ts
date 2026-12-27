/** Contracts for art, audio, UI, input and saving. Owned by the lead designer. */
import type { DailyChallenge } from '../core/daily';
import type { Board } from '../online/boards';
import type { AnimalId, Dir, Mission, ParkId, PhotoResult, Rating, Vec } from './types';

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
  /** The player asked to throw a fruit. */
  consumeFruit(): boolean;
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
  /* Added after release: saves without these fields get the defaults. */
  /** Game speed, 0.6 to 1. */
  speed: number;
  night: boolean;
  /** The park last chosen. */
  park: ParkId;
  /** Parks won at least once; each opens the next. */
  wins: ParkId[];
  /** Generated leaderboard name, made on first use. */
  nickname: string | null;
  /** The last daily safari started for score. score is null if it was not finished. */
  daily: { date: string; score: number | null } | null;
}
export interface SaveStore {
  get(): SaveData;
  recordPhoto(photo: PhotoResult): void;                       // keeps the best per animal
  recordScore(mode: 'trails' | 'park', score: number): boolean; // true if new best
  setMuted(muted: boolean): void;
  setSpeed(speed: number): void;
  setNight(night: boolean): void;
  setPark(park: ParkId): void;
  /** Returns the park this win has just unlocked, if any. */
  recordWin(park: ParkId): ParkId | null;
  /** The saved nickname, generating one the first time. */
  nickname(): string;
  rerollNickname(): string;
  /** Uses up the scored attempt for that day. */
  startDaily(date: string): void;
  finishDaily(date: string, score: number): void;
}

/* ---------- UI (src/ui) ---------- */
export type Mode = 'trails' | 'park';
export interface HudData {
  score: number; lives: number; timeLeftMs: number; filmLeft: number;
  photographed: AnimalId[]; targets: AnimalId[]; level: number;
  fruitLeft: number; mission: Mission | null;
}
/** What the player picked on the menu. */
export interface RoundConfig {
  mode: Mode;
  park: ParkId;
  night: boolean;
  /** Set for the daily safari. */
  daily: DailyChallenge | null;
  /** False for daily replays, which count for nothing. */
  scored: boolean;
}
export interface RoundResult {
  mode: Mode; won: boolean; score: number; newBest: boolean;
  photos: PhotoResult[]; level: number;
  park: ParkId; night: boolean; speed: number;
  mission: Mission | null;
  daily: string | null; scored: boolean;
  unlocked: ParkId | null;
  /** Where to send the score, or null when it must not be sent. */
  board: Board | null;
}
export type ResultChoice = 'again' | 'next' | 'menu';
export interface Ui {
  showMenu(): Promise<RoundConfig>;           // also journal, leaderboard and settings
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
