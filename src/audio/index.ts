import type { SfxName, Sound } from '../shared/services';
import { startAmbience } from './ambience';
import { SFX } from './sfx';

const VOLUME = 0.6;

/** All sound is synthesised. Every method is safe before unlock() and where Web Audio is missing. */
export function createSound(): Sound {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let muted = false;
  let wantAmbience = false;
  let stopLoop: (() => void) | null = null;

  const syncAmbience = (): void => {
    if (wantAmbience && !stopLoop && ctx && master) stopLoop = startAmbience(ctx, master);
    if (!wantAmbience && stopLoop) {
      stopLoop();
      stopLoop = null;
    }
  };

  return {
    unlock() {
      if (!ctx) {
        try {
          ctx = new AudioContext();
        } catch {
          return;
        }
        // the compressor keeps overlapping effects from clipping
        const limiter = ctx.createDynamicsCompressor();
        limiter.connect(ctx.destination);
        master = ctx.createGain();
        master.gain.value = muted ? 0 : VOLUME;
        master.connect(limiter);
      }
      if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
      syncAmbience();
    },
    play(name: SfxName) {
      if (!ctx || !master || muted) return;
      SFX[name]({ ctx, dest: master, at: ctx.currentTime + 0.01 });
    },
    startAmbience() {
      wantAmbience = true;
      syncAmbience();
    },
    stopAmbience() {
      wantAmbience = false;
      syncAmbience();
    },
    setMuted(value: boolean) {
      muted = value;
      if (ctx && master) master.gain.setTargetAtTime(value ? 0 : VOLUME, ctx.currentTime, 0.02);
    },
    get muted() {
      return muted;
    },
  };
}
