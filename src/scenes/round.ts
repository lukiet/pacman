/** One round of either part: runs the rules, draws the shared layers and talks to the UI. */
import Phaser from 'phaser';
import { createDailyWorld, createParkWorld, createTrailsWorld, photographed, PARKS, type CoreWorld } from '../core';
import { ALERT, ANIMAL } from '../core/config';
import { dailyBoard, type Board } from '../online/boards';
import type { Input, RoundConfig, RoundResult, SaveStore, Sound, Ui, Mode } from '../shared/services';
import type { AnimalId, AnimalView, GameEvent, ParkId, Rating, Vec } from '../shared/types';
import { PARK_TWIST, TRAILS_TWIST } from '../ui/text';
import { AnimalActor, ExplorerActor } from './actors';
import { COLOR, DEPTH, dpr, label, reducedMotion, T } from './common';
import { Effects } from './effects';

export interface Services { ui: Ui; sound: Sound; input: Input; store: SaveStore }

export interface RoundData {
  level: number;
  config: RoundConfig;
  /** Null when the player left for the menu. */
  done: (result: RoundResult | null) => void;
}

const MAX_DT = 50;
const CALL_RANGE = 4.5;
const CALL_EVERY = 9000;
const END_MS = 1500;
const TIP_MS = 8000;
const TOAST_MS = 3500;

const AIM_HINT: Record<Rating, [string, number]> = {
  blurry: ['Too far!', 0xc9c2b4],
  good: ['Good shot', COLOR.cream],
  great: ['Great shot!', 0xffd45c],
  cover: ['COVER SHOT!', COLOR.dusk],
};

interface Marker {
  ring: Phaser.GameObjects.Graphics;
  icon: Phaser.GameObjects.Image;
}

export abstract class RoundScene<W extends CoreWorld = CoreWorld> extends Phaser.Scene {
  protected abstract readonly mode: Mode;
  protected world!: W;
  protected services!: Services;
  /** World units per CSS pixel at the current zoom. */
  protected u = 1;
  protected config!: RoundConfig;
  /** Extra tiles of sky the camera may show above the map. */
  protected headroom = 0;
  private effects!: Effects;
  private roundData!: RoundData;
  private state: 'playing' | 'busy' | 'ending' = 'playing';
  private animals: AnimalActor[] = [];
  private hero!: ExplorerActor;
  private cones!: Phaser.GameObjects.Graphics;
  private reticle!: Phaser.GameObjects.Graphics;
  private hint!: Phaser.GameObjects.Text;
  private tint!: Phaser.GameObjects.Rectangle;
  private markers: Marker[] = [];
  private banner: Phaser.GameObjects.Text | null = null;
  private tip: HTMLElement | null = null;
  private tipLeft = 0;
  private calls = new Map<AnimalId, number>();
  private callGap = 0;
  private stepIn = 0;
  private clock = 0;
  /** While a photo's score floats up, the aim words stay out of its way. */
  private hushMs = 0;

  protected abstract buildScenery(): void;
  /** Map-specific events. */
  protected onEvent(_event: GameEvent): void {}
  protected abstract control(): void;
  protected abstract syncScenery(time: number, view: Phaser.Geom.Rectangle): void;
  /** Zoom in CSS pixels per tile and the point to look at, in tiles. */
  protected abstract framing(cssW: number, cssH: number): { tile: number; focus: Vec; ease: number };
  protected abstract actorSize(id: AnimalId | 'explorer'): number;
  protected abstract readonly layout: 'dpad' | 'stick';

  /** Phaser reuses scene instances, so every field is reset here. */
  init(data: RoundData): void {
    this.roundData = data;
    this.config = data.config;
    this.headroom = 0;
    this.services = this.registry.get('services') as Services;
    this.state = 'playing';
    this.animals = [];
    this.markers = [];
    this.banner = null;
    this.tip = null;
    this.calls = new Map();
    this.callGap = 2000;
    this.stepIn = 0;
    this.clock = 0;
    this.hushMs = 0;
    this.lookAt = null;
  }

  private lookAt: Vec | null = null;

  create(): void {
    const { input, sound, store } = this.services;
    const { speed } = store.get();
    const { park, night, daily } = this.config;
    // The scene's mode always matches the config, so the world is of the matching kind.
    this.world = (daily
      ? createDailyWorld(daily, speed)
      : (this.mode === 'trails' ? createTrailsWorld : createParkWorld)(
        this.roundData.level, Math.random, { park, night, speed })) as unknown as W;
    this.buildScenery();
    this.effects = new Effects(this, this.world);
    this.cones = this.add.graphics().setDepth(DEPTH.cones);
    this.hero = new ExplorerActor(this, this.actorSize('explorer'));
    this.animals = this.world.animals.map((a) => new AnimalActor(this, a.id, a, this.actorSize(a.id)));
    this.markers = this.world.animals.map((a) => ({
      ring: this.add.graphics().setDepth(DEPTH.edge),
      icon: this.add.image(0, 0, `animal-${a.id}-walk0`).setDepth(DEPTH.edge + 1),
    }));
    this.reticle = this.add.graphics().setDepth(DEPTH.marks - 1);
    this.hint = label(this, '', 15).setDepth(DEPTH.marks + 3);
    this.tint = this.add.rectangle(0, 0, 1, 1, COLOR.dusk, 0).setOrigin(0).setDepth(DEPTH.tint);

    input.setLayout(this.layout);
    input.consumeDir();
    input.consumeFruit();
    input.consumeShutter();
    input.consumeStop();
    input.consumePause();
    sound.startAmbience();
    this.showHud();

    this.introduce(!Object.keys(store.get().album).length);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.removeTip();
      this.setReady(false);
    });
    this.draw(0);
  }

  override update(_: number, delta: number): void {
    const dt = Math.min(delta, MAX_DT);
    const { input } = this.services;
    if (this.state === 'playing') {
      if (input.consumePause()) void this.pause();
      else if (input.consumeShutter()) void this.shoot();
      else {
        if (input.consumeFruit()) this.throwFruit();
        this.control();
        this.handle(this.world.update(dt));
        this.ambientSounds(dt);
        this.showHud();
        if (this.tip && (this.tipLeft -= dt) <= 0) this.removeTip();
      }
    }
    if (this.state === 'playing') this.hushMs = Math.max(0, this.hushMs - dt);
    // Everything freezes behind the pause screen and the photo.
    this.draw(this.state === 'busy' ? 0 : dt);
  }

  private showHud(): void {
    const w = this.world;
    this.services.ui.showHud({
      score: w.score, lives: w.lives, timeLeftMs: w.timeLeftMs, filmLeft: w.filmLeft,
      photographed: photographed(w.photos), targets: [...w.targets], level: w.level,
      fruitLeft: w.fruitLeft, mission: w.mission,
    });
  }

  private async pause(): Promise<void> {
    const { ui, sound } = this.services;
    this.state = 'busy';
    this.tweens.pauseAll();
    sound.stopAmbience();
    const choice = await ui.showPause();
    if (choice === 'menu') {
      this.removeTip();
      ui.hideHud();
      this.services.input.setLayout('none');
      this.roundData.done(null);
      return;
    }
    this.resume();
  }

  private resume(): void {
    this.tweens.resumeAll();
    this.services.sound.startAmbience();
    this.services.input.consumeDir();
    this.services.input.consumeFruit();
    this.services.input.consumeStop();
    this.services.input.consumePause();
    this.state = 'playing';
  }

  private async shoot(): Promise<void> {
    const { ui, sound, store } = this.services;
    const target = this.world.aim()?.animal;
    const photo = this.world.takePhoto();
    if (!photo || !target) {
      sound.play('click');
      this.float(this.world.explorer, this.world.filmLeft ? 'Nothing in frame' : 'No film left', '#FFF4DC', 16);
      return;
    }
    this.state = 'busy';
    this.removeTip();
    this.tweens.pauseAll();
    sound.play('shutter');
    store.recordPhoto(photo);
    if (!reducedMotion()) this.cameras.main.flash(220, 255, 255, 255);
    const at = { x: target.x, y: target.y - 0.8 };
    this.showHud();
    await ui.showPhoto(photo);
    this.resume();
    // The last shot of a round goes straight to the banner.
    if (!this.world.over) {
      this.hushMs = 900;
      this.float(at, `+${photo.score}${photo.combo ? `\nCombo x${photo.combo}!` : ''}`, '#FFD45C', 26);
    }
    this.handle(this.world.update(0));
    // The tab may have been hidden while the photo was up.
    if (document.hidden && !this.world.over) void this.pause();
  }

  private throwFruit(): void {
    if (this.world.throwFruit()) return;
    this.services.sound.play('click');
    this.float(this.world.explorer, 'No fruit left', '#FFF4DC', 16);
  }

  private handle(events: GameEvent[]): void {
    const { sound } = this.services;
    for (const e of events) {
      switch (e.type) {
        case 'dot':
          sound.play('dot');
          break;
        case 'alert':
          sound.play('alert');
          break;
        case 'charge':
          sound.play('charge');
          this.call(e.animal);
          break;
        case 'hit':
        case 'trampled':
          sound.play('hit');
          if (!reducedMotion()) this.cameras.main.shake(350, 0.015);
          this.float(this.world.explorer, e.type === 'hit' ? 'Bowled over!' : 'Out of the way!', '#FF8A73', 22);
          break;
        case 'fruitThrown':
          sound.play('throw');
          break;
        case 'eating':
          sound.play('munch');
          break;
        case 'bushCrushed':
          sound.play('crunch');
          break;
        case 'combo':
          sound.play('combo');
          break;
        case 'mission':
          sound.play('mission');
          this.toast(`Mission complete! +${e.bonus}`, 'good');
          break;
        case 'missionFailed':
          this.toast('Mission missed: you were spotted.', 'bad');
          break;
        case 'herdWarning':
          sound.play('herd');
          this.toast('The herd is coming! Get off its path.', 'bad');
          break;
        case 'herd':
          sound.play('herd');
          break;
        case 'dustStart':
          sound.play('wind');
          this.toast('Dust storm! Animals see less, and so does your camera.');
          break;
        case 'dustEnd':
          this.toast('The dust is settling.');
          break;
        case 'flamingos':
          sound.play('flap');
          this.toast('The flamingos took off. The animals heard!', 'bad');
          break;
        default:
          break;
      }
      this.onEvent(e);
    }
    if (this.world.over && this.state !== 'ending') this.end();
  }

  private end(): void {
    const { ui, sound, store, input } = this.services;
    const w = this.world;
    this.state = 'ending';
    this.removeTip();
    this.setReady(false);
    this.showHud();
    sound.stopAmbience();
    sound.play(w.won ? 'win' : 'lose');
    const words = w.won ? 'All snapped!' : w.lives <= 0 ? 'Bowled over!' : w.filmLeft <= 0 ? 'Out of film!' : 'Sunset!';
    this.banner = label(this, words, 38, w.won ? '#FFD45C' : '#FFF4DC').setDepth(DEPTH.banner);
    this.time.delayedCall(END_MS, () => {
      input.setLayout('none');
      ui.hideHud();
      this.roundData.done(this.result(store));
    });
  }

  /** Saves what the round earned and describes it for the results screen. */
  private result(store: SaveStore): RoundResult {
    const w = this.world;
    const { daily, scored } = this.config;
    const unlocked: ParkId | null = w.won && !daily ? store.recordWin(w.park) : null;
    if (daily && scored) store.finishDaily(daily.date, w.score);
    // Slowed games are easier, so they stay off the leaderboard.
    const board: Board | null = !scored || w.speed < 1 || w.score <= 0 ? null
      : daily ? dailyBoard(new Date(`${daily.date}T12:00:00Z`)) : this.mode;
    return {
      mode: this.mode, won: w.won, score: w.score, newBest: scored && store.recordScore(this.mode, w.score),
      photos: [...w.photos], level: w.level, park: w.park, night: w.night, speed: w.speed,
      mission: w.mission && { ...w.mission }, daily: daily?.date ?? null, scored, unlocked, board,
    };
  }

  private call(id: AnimalId): void {
    this.services.sound.play(`call-${id}`);
    this.calls.set(id, this.clock + CALL_EVERY);
    this.callGap = 2000;
  }

  private ambientSounds(dt: number): void {
    this.clock += dt;
    this.callGap -= dt;
    const e = this.world.explorer;
    if (this.callGap <= 0) {
      const near = this.world.animals.find((a) =>
        !a.hidden && a.mood !== 'resting' && Math.hypot(a.x - e.x, a.y - e.y) < CALL_RANGE &&
        (this.calls.get(a.id) ?? 0) <= this.clock);
      if (near) this.call(near.id);
    }
    this.stepIn -= dt;
    // On the trails the dots already click along, so footsteps are kept for rustling through grass.
    if (e.moving && this.stepIn <= 0 && (this.mode === 'park' || e.hidden)) {
      this.services.sound.play(this.wading() ? 'splash' : 'step');
      this.stepIn = 320;
    }
  }

  protected wading(): boolean {
    return false;
  }

  /* ----- drawing ----- */
  private draw(dt: number): void {
    const view = this.frame(dt);
    const time = this.clock;
    const w = this.world;
    this.syncScenery(time, view);
    this.hero.sync(w.explorer, time, dt);
    w.animals.forEach((a, i) => this.animals[i]!.sync(a, time, dt, this.u));
    this.drawCones();
    this.drawAim();
    this.drawMarkers(view);
    this.drawSunset(view);
    this.effects.sync(view, time, dt, this.u);
    this.banner?.setScale(this.u / dpr()).setPosition(view.centerX, view.y + view.height * 0.35);
    if (this.state === 'ending') this.reticle.clear(), this.hint.setVisible(false);
  }

  /** Points the camera and returns the visible rectangle in world pixels. */
  private frame(dt: number): Phaser.Geom.Rectangle {
    const cam = this.cameras.main;
    const { width, height } = this.scale.gameSize;
    const k = dpr();
    cam.setSize(width, height);
    const { tile, focus, ease } = this.framing(width / k, height / k);
    const zoom = (tile * k) / T;
    this.u = k / zoom;
    const vw = width / zoom;
    const vh = height / zoom;
    const top = -this.headroom * T;
    const fit = (target: number, view: number, from: number, to: number): number =>
      view >= to - from ? (from + to) / 2 : Phaser.Math.Clamp(target, from + view / 2, to - view / 2);
    const fitX = (x: number): number => fit(x, vw, 0, this.world.width * T);
    const fitY = (y: number): number => fit(y, vh, top, this.world.height * T);
    const goal = { x: fitX(focus.x * T), y: fitY(focus.y * T) };
    const t = this.lookAt ? 1 - Math.exp(-dt / ease) : 1;
    const from = this.lookAt ?? goal;
    this.lookAt = {
      x: fitX(from.x + (goal.x - from.x) * t),
      y: fitY(from.y + (goal.y - from.y) * t),
    };
    cam.setZoom(zoom).centerOn(this.lookAt.x, this.lookAt.y);
    return new Phaser.Geom.Rectangle(this.lookAt.x - vw / 2, this.lookAt.y - vh / 2, vw, vh);
  }

  /** How far a view from `from` reaches along an angle before something blocks it. */
  private sightDistance(from: Vec, angle: number, range: number): number {
    const at = (d: number): Vec => ({ x: from.x + Math.cos(angle) * d, y: from.y + Math.sin(angle) * d });
    if (this.world.canSee(from, at(range))) return range;
    let lo = 0;
    let hi = range;
    for (let i = 0; i < 6; i++) {
      const mid = (lo + hi) / 2;
      if (this.world.canSee(from, at(mid))) lo = mid;
      else hi = mid;
    }
    return lo;
  }

  private fan(from: Vec, facing: Vec, half: number, range: number): Phaser.Math.Vector2[] {
    const mid = Math.atan2(facing.y, facing.x);
    const points = [new Phaser.Math.Vector2(from.x * T, from.y * T)];
    const rays = 16;
    for (let i = 0; i <= rays; i++) {
      const angle = mid - half + (2 * half * i) / rays;
      const d = this.sightDistance(from, angle, range);
      points.push(new Phaser.Math.Vector2((from.x + Math.cos(angle) * d) * T, (from.y + Math.sin(angle) * d) * T));
    }
    return points;
  }

  private drawCones(): void {
    const g = this.cones.clear();
    const e = this.world.explorer;
    for (const a of this.world.animals) {
      if (a.hidden) continue;
      const cfg = ANIMAL[a.id];
      const [color, alpha] = coneStyle(a);
      const range = this.world.sightRange(a);
      const shape = this.fan(a, a.facing, cfg.sightHalfAngle, range);
      g.fillStyle(color, alpha).fillPoints(shape, true);
      g.lineStyle(2 * this.u, color, Math.min(1, alpha * 2.5)).strokePoints(shape, true, true);
      g.fillStyle(color, alpha).fillCircle(a.x * T, a.y * T, ALERT.nearRadius * T);
      if (cfg.hearingRange > 0) {
        // The rhino's ears: a dotted ring that lights up when you move inside it.
        const heard = e.moving && Math.hypot(a.x - e.x, a.y - e.y) <= cfg.hearingRange;
        g.fillStyle(heard ? COLOR.dusk : COLOR.cream, heard ? 0.95 : 0.55);
        for (let i = 0; i < 40; i++) {
          const angle = (i / 40) * Math.PI * 2;
          g.fillCircle((a.x + Math.cos(angle) * cfg.hearingRange) * T, (a.y + Math.sin(angle) * cfg.hearingRange) * T, 2 * this.u);
        }
      }
    }
  }

  /** The camera's reach, and brackets round whatever the shutter would capture. */
  private drawAim(): void {
    const g = this.reticle.clear();
    const e = this.world.explorer;
    const aim = this.world.filmLeft > 0 ? this.world.aim() : null;
    this.setReady(aim !== null && aim.photo.rating !== 'blurry');

    this.drawRange(g);

    this.hint.setVisible(aim !== null && this.hushMs === 0);
    if (!aim) return;
    const actor = this.animals[this.world.animals.indexOf(aim.animal)]!;
    const [text, color] = AIM_HINT[aim.photo.rating];
    const half = actor.size * T * 0.5;
    const x = aim.animal.x * T;
    const y = (aim.animal.y + 0.4) * T - actor.size * T * 0.4;
    const corner = half * 0.4;
    for (const [width, stroke] of [[6, COLOR.ink], [3, color]] as const) {
      g.lineStyle(width * this.u, stroke, 1);
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          g.beginPath();
          g.moveTo(x + sx * half, y + sy * (half - corner));
          g.lineTo(x + sx * half, y + sy * half);
          g.lineTo(x + sx * (half - corner), y + sy * half);
          g.strokePath();
        }
      }
    }
    // Keep the words off whoever is standing on the other side of the animal.
    const labelY = e.y > aim.animal.y ? y - half - 34 * this.u : y + half + 12 * this.u;
    const combo = aim.photo.combo ? `  x${aim.photo.combo} combo` : '';
    this.hint.setText(text + combo).setScale(this.u / dpr()).setPosition(x, labelY);
  }

  /** A dashed arc at the camera's full reach, left out wherever something blocks the view. */
  private drawRange(g: Phaser.GameObjects.Graphics): void {
    const e = this.world.explorer;
    const { range, halfAngle } = this.world.camera;
    const mid = Math.atan2(e.facing.y, e.facing.x);
    if (this.world.night) {
      // The torch beam itself: it is exactly what the camera can reach.
      g.fillStyle(0xffe9a8, 0.14).fillPoints(this.fan(e, e.facing, halfAngle, range), true);
    }
    const dashes = 9;
    const slice = (2 * halfAngle) / dashes;
    g.lineStyle(3 * this.u, 0xffffff, 0.6);
    for (let i = 0; i < dashes; i++) {
      const from = mid - halfAngle + slice * (i + 0.2);
      const to = from + slice * 0.6;
      const open = [from, to].every((a) => this.sightDistance(e, a, range) >= range);
      if (!open) continue;
      g.beginPath();
      g.arc(e.x * T, e.y * T, range * T, from, to);
      g.strokePath();
    }
  }

  /** Arrows at the edge of the screen for animals that are out of sight. */
  private drawMarkers(view: Phaser.Geom.Rectangle): void {
    const done = photographed(this.world.photos);
    const r = 19 * this.u;
    const pad = r + 12 * this.u;
    this.world.animals.forEach((a, i) => {
      const { ring, icon } = this.markers[i]!;
      const x = a.x * T;
      const y = a.y * T;
      const away = !a.hidden && this.state !== 'ending' &&
        (x < view.x || x > view.right || y < view.y || y > view.bottom);
      ring.clear().setVisible(away);
      icon.setVisible(away);
      if (!away) return;
      const mx = Phaser.Math.Clamp(x, view.x + pad, view.right - pad);
      const my = Phaser.Math.Clamp(y, view.y + pad, view.bottom - pad);
      const angle = Math.atan2(y - my, x - mx);
      const tip = (d: number, turn: number): [number, number] =>
        [mx + Math.cos(angle + turn) * d, my + Math.sin(angle + turn) * d];
      const fill = a.mood === 'charging' ? COLOR.danger : done.includes(a.id) ? 0xcdd79c : COLOR.cream;
      ring.fillStyle(COLOR.ink).fillTriangle(...tip(r + 11 * this.u, 0), ...tip(r, 0.55), ...tip(r, -0.55));
      ring.fillStyle(fill).fillCircle(mx, my, r).lineStyle(2.5 * this.u, COLOR.ink).strokeCircle(mx, my, r);
      icon.setPosition(mx, my).setDisplaySize(r * 1.8, r * 1.8);
    });
  }

  private drawSunset(view: Phaser.Geom.Rectangle): void {
    const gone = Phaser.Math.Clamp(1 - this.world.timeLeftMs / 30_000, 0, 1);
    const color = Phaser.Display.Color.Interpolate.ColorWithColor(
      Phaser.Display.Color.ValueToColor(COLOR.dusk), Phaser.Display.Color.ValueToColor(0x4a2060), 100,
      Math.max(0, gone - 0.6) * 250);
    this.tint.setPosition(view.x - 2, view.y - 2).setSize(view.width + 4, view.height + 4)
      // Night is dark enough already.
      .setFillStyle(Phaser.Display.Color.GetColor(color.r, color.g, color.b), this.world.night ? 0 : gone * 0.42);
  }

  private float(at: Vec, text: string, color: string, cssPx: number): void {
    const node = label(this, text, cssPx, color).setDepth(DEPTH.banner)
      .setScale(this.u / dpr()).setPosition(at.x * T, (at.y - 0.9) * T);
    this.tweens.add({
      targets: node, y: node.y - 50 * this.u, alpha: { from: 1, to: 0 }, ease: 'Cubic.easeIn',
      duration: 1100, onComplete: () => node.destroy(),
    });
  }

  private setReady(on: boolean): void {
    document.querySelector('.sf-shutter')?.classList.toggle('sf-ready', on);
  }

  /** What to know at the start: the basics once, else what is special about this park. */
  private introduce(first: boolean): void {
    const touch = window.matchMedia('(pointer: coarse)').matches;
    if (first) {
      this.toast(`Get close, face the animal, press ${touch ? 'the shutter' : 'Space'}. ` +
        `${touch ? 'The mango button' : 'F'} throws fruit.`, 'info', TIP_MS);
      return;
    }
    const { park, night } = this.world;
    const twist = (this.mode === 'trails' && TRAILS_TWIST[park]) || PARK_TWIST[park];
    if (park !== 'savanna' || night) {
      this.toast(`${PARKS[park].name}${night ? ' at night' : ''}. ${park === 'savanna' ? 'Your torch is your camera’s reach.' : twist}`);
    }
  }

  private toast(text: string, kind: 'info' | 'good' | 'bad' = 'info', ms = TOAST_MS): void {
    this.removeTip();
    this.tip = document.createElement('p');
    this.tip.className = `sf-tip sf-tip-${kind}`;
    this.tip.setAttribute('role', 'status');
    this.tip.textContent = text;
    this.tipLeft = ms;
    document.getElementById('ui')?.append(this.tip);
  }

  private removeTip(): void {
    this.tip?.remove();
    this.tip = null;
  }
}

function coneStyle(a: AnimalView): [color: number, alpha: number] {
  if (a.mood === 'charging') return [COLOR.danger, 0.34];
  const distracted = a.mood === 'resting' || a.mood === 'eating' || a.mood === 'drinking';
  if (a.alertness < 0.03) return [COLOR.cream, distracted ? 0.22 : 0.36];
  const from = Phaser.Display.Color.ValueToColor(0xffe066);
  const to = Phaser.Display.Color.ValueToColor(0xe8421e);
  const c = Phaser.Display.Color.Interpolate.ColorWithColor(from, to, 100, a.alertness * 100);
  return [Phaser.Display.Color.GetColor(c.r, c.g, c.b), 0.22 + 0.16 * a.alertness];
}
