/** Entry point: boots Phaser, then runs menu -> rounds -> results for as long as the page is open. */
import Phaser from 'phaser';
import { createSound } from './audio';
import { BootScene } from './scenes/boot';
import { dpr } from './scenes/common';
import { ParkScene } from './scenes/park';
import type { RoundData, Services } from './scenes/round';
import { TrailsScene } from './scenes/trails';
import { createLeaderboard } from './online';
import type { RoundConfig, RoundResult } from './shared/services';
import { createInput, createStore, createUi } from './ui';

const parent = document.getElementById('game')!;
const root = document.getElementById('ui')!;

/** The canvas has one pixel per device pixel, so art and text stay crisp. */
const size = () => ({
  width: Math.max(1, Math.round(parent.clientWidth * dpr())),
  height: Math.max(1, Math.round(parent.clientHeight * dpr())),
});

function boot(): Promise<Phaser.Game> {
  return new Promise((resolve) => {
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent,
      backgroundColor: '#2B1A0E',
      scale: { mode: Phaser.Scale.NONE, ...size(), zoom: 1 / dpr() },
      render: { antialias: true, mipmapFilter: 'LINEAR_MIPMAP_LINEAR' },
      // Sound and controls are our own.
      audio: { noAudio: true },
      input: { keyboard: false },
      banner: false,
    });
    game.scene.add('trails', TrailsScene);
    game.scene.add('park', ParkScene);
    game.scene.add('boot', new BootScene(() => resolve(game)), true);
  });
}

function watchSize(game: Phaser.Game): void {
  const resize = (): void => {
    const { width, height } = size();
    game.scale.zoom = 1 / dpr();
    game.scale.resize(width, height);
  };
  new ResizeObserver(resize).observe(parent);
  window.addEventListener('resize', resize);
}

/** Runs one round; the scene stays on screen behind the results until the caller stops it. */
function playRound(game: Phaser.Game, config: RoundConfig, level: number): Promise<RoundResult | null> {
  return new Promise((done) => {
    game.scene.start(config.mode, { level, config, done } satisfies RoundData);
  });
}

async function main(): Promise<void> {
  const store = createStore();
  const sound = createSound();
  const ui = createUi(root, store, sound, createLeaderboard());
  const services: Services = { store, sound, input: createInput(root), ui };
  const game = await boot();
  game.registry.set('services', services);
  game.scene.stop('boot');
  watchSize(game);
  if (import.meta.env.DEV) Object.assign(window, { safari: game });

  for (;;) {
    let config = await services.ui.showMenu();
    let level = config.daily?.level ?? 1;
    for (;;) {
      const result = await playRound(game, config, level);
      const choice = result ? await services.ui.showResults(result) : 'menu';
      game.scene.stop(config.mode);
      // Let Phaser shut the scene down before it can be started again.
      await new Promise((next) => game.events.once(Phaser.Core.Events.POST_STEP, next));
      if (choice === 'menu') break;
      // A daily safari has one scored try; playing it again is practice.
      if (config.daily) config = { ...config, scored: false };
      // The trails offer "Next safari"; in the park a win makes "One more safari" harder.
      else if (choice === 'next' || (config.mode === 'park' && result?.won)) level += 1;
    }
  }
}

void main();
