/** One recipe per sound effect. */
import type { SfxName } from '../shared/services';
import { noise, tone, type Out } from './synth';

function notes(out: Out, freqs: readonly number[], step: number, dur: number, gain: number, type: OscillatorType): void {
  freqs.forEach((freq, i) => tone(out, { type, freq, delay: i * step, dur, gain }));
}

export const SFX: Record<SfxName, (out: Out) => void> = {
  // mirror slap, then the curtain closing
  shutter: (o) => {
    noise(o, { filter: ['highpass', 2500], dur: 0.04, gain: 0.5, attack: 0.001 });
    tone(o, { type: 'square', freq: [320, 140], dur: 0.03, gain: 0.12, attack: 0.001 });
    noise(o, { filter: ['bandpass', 1800, 1.5], delay: 0.09, dur: 0.06, gain: 0.45, attack: 0.001 });
  },
  // heard constantly, so tiny and soft
  dot: (o) => tone(o, { freq: [880, 1245], dur: 0.07, gain: 0.08 }),
  step: (o) => noise(o, { filter: ['lowpass', 420], dur: 0.07, gain: 0.3 }),
  click: (o) => tone(o, { type: 'triangle', freq: [700, 500], dur: 0.05, gain: 0.18, attack: 0.002 }),
  // "uh-oh, it has seen you"
  alert: (o) => notes(o, [587, 880], 0.11, 0.13, 0.11, 'square'),
  // drumming feet that speed up under a rising warning
  charge: (o) => {
    [0, 0.17, 0.31, 0.43, 0.53, 0.62, 0.7].forEach((delay) => {
      tone(o, { freq: [130, 55], delay, dur: 0.12, gain: 0.4 });
      noise(o, { filter: ['lowpass', 700], delay, dur: 0.07, gain: 0.2 });
    });
    tone(o, { type: 'sawtooth', freq: [180, 420], dur: 0.8, gain: 0.07, hold: 0.7, filter: ['lowpass', 1500] });
  },
  // a comic tumble: thump then boing, nothing that sounds like getting hurt
  hit: (o) => {
    noise(o, { filter: ['lowpass', 600], dur: 0.18, gain: 0.5 });
    tone(o, { type: 'triangle', freq: [420, 110], delay: 0.05, dur: 0.6, gain: 0.3, vibrato: [14, 40] });
  },
  win: (o) => {
    notes(o, [523, 659, 784], 0.12, 0.22, 0.2, 'triangle');
    [523, 659, 784, 1047].forEach((freq) => tone(o, { type: 'triangle', freq, delay: 0.38, dur: 0.9, gain: 0.1, hold: 0.3 }));
  },
  lose: (o) => {
    notes(o, [392, 330, 262], 0.22, 0.3, 0.2, 'triangle');
    tone(o, { type: 'triangle', freq: [247, 196], delay: 0.66, dur: 0.7, gain: 0.2, vibrato: [5, 4] });
  },

  // deep rattling roar with a breathy edge
  'call-lion': (o) => {
    tone(o, { type: 'sawtooth', freq: [95, 150, 120, 70], dur: 1.3, gain: 0.45, attack: 0.15, hold: 0.55, tremolo: [27, 0.8], filter: ['lowpass', 650, 2] });
    noise(o, { filter: ['bandpass', 420, 1], sweepTo: 220, dur: 1.2, gain: 0.3, attack: 0.2 });
  },
  // the "sawing" cough leopards really make: rasps in and out
  'call-leopard': (o) => {
    for (let i = 0; i < 4; i++) {
      const delay = i * 0.27;
      tone(o, { type: 'sawtooth', freq: [150, 105], delay, dur: 0.18, gain: 0.4, attack: 0.03, tremolo: [42, 0.9], filter: ['lowpass', 900] });
      noise(o, { filter: ['bandpass', 1100, 1.5], delay, dur: 0.17, gain: 0.35, attack: 0.04 });
      noise(o, { filter: ['bandpass', 650, 2], delay: delay + 0.17, dur: 0.08, gain: 0.12, attack: 0.02 });
    }
  },
  // brassy trumpet that swoops up and wobbles
  'call-elephant': (o) => {
    tone(o, { type: 'sawtooth', freq: [330, 720, 690, 760, 520], dur: 1.1, gain: 0.22, attack: 0.06, hold: 0.7, vibrato: [11, 28], filter: ['bandpass', 1300, 0.9] });
    tone(o, { type: 'square', freq: [333, 728, 696, 770, 524], dur: 1.1, gain: 0.05, attack: 0.08, hold: 0.7, filter: ['lowpass', 2200] });
  },
  // low cattle bellow ending in a snort
  'call-buffalo': (o) => {
    tone(o, { type: 'sawtooth', freq: [105, 135, 130, 88], dur: 0.95, gain: 0.4, attack: 0.12, hold: 0.6, vibrato: [6, 3], filter: ['lowpass', 520, 4] });
    noise(o, { filter: ['bandpass', 800, 0.8], delay: 1.0, dur: 0.16, gain: 0.35 });
  },
  // two huffing snorts and a surprisingly small squeal
  'call-rhino': (o) => {
    noise(o, { filter: ['bandpass', 650, 1.2], sweepTo: 300, dur: 0.22, gain: 0.75, attack: 0.03 });
    noise(o, { filter: ['bandpass', 750, 1.2], sweepTo: 300, delay: 0.3, dur: 0.26, gain: 0.8, attack: 0.03 });
    tone(o, { type: 'triangle', freq: [520, 940, 610], delay: 0.66, dur: 0.45, gain: 0.2, attack: 0.04, vibrato: [18, 35] });
  },

  // a light whoosh as the fruit leaves the hand
  throw: (o) => {
    noise(o, { filter: ['bandpass', 500, 2], sweepTo: 2600, dur: 0.24, gain: 1.1, attack: 0.09 });
    tone(o, { freq: [260, 520], dur: 0.16, gain: 0.07, attack: 0.04 });
  },
  // three wet, happy chomps
  munch: (o) => {
    [0, 0.19, 0.37].forEach((delay) => {
      noise(o, { filter: ['bandpass', 1300, 1.2], sweepTo: 450, delay, dur: 0.1, gain: 0.5, attack: 0.004 });
      tone(o, { type: 'triangle', freq: [190, 90], delay, dur: 0.1, gain: 0.25, attack: 0.004 });
    });
  },
  // branches snapping under a very heavy foot
  crunch: (o) => {
    tone(o, { freq: [110, 45], dur: 0.3, gain: 0.45 });
    noise(o, { filter: ['lowpass', 900], dur: 0.3, gain: 0.35 });
    [0, 0.045, 0.1, 0.13, 0.21, 0.3].forEach((delay, i) =>
      noise(o, { filter: ['highpass', 1500 + (i % 3) * 700], delay, dur: 0.035, gain: 0.4, attack: 0.001 }),
    );
  },
  // quick climbing sparkle
  combo: (o) => {
    notes(o, [659, 880, 1109, 1319], 0.06, 0.12, 0.2, 'triangle');
    tone(o, { freq: [2637, 2794], delay: 0.24, dur: 0.3, gain: 0.07, vibrato: [18, 60] });
  },
  // two-note fanfare ending in a bell
  mission: (o) => {
    notes(o, [523, 523, 523], 0.09, 0.08, 0.1, 'square');
    tone(o, { type: 'triangle', freq: 784, delay: 0.28, dur: 0.6, gain: 0.2, hold: 0.35 });
    tone(o, { freq: 1568, delay: 0.28, dur: 0.9, gain: 0.09 });
    tone(o, { freq: 2349, delay: 0.28, dur: 0.6, gain: 0.04 });
  },
  // a flock taking off: many soft wingbeats, thinning as they leave
  flap: (o) => {
    for (let i = 0; i < 12; i++) {
      const delay = i * 0.085 + (i % 3) * 0.022;
      noise(o, { filter: ['bandpass', 650 + (i % 4) * 170, 1.4], sweepTo: 320, delay, dur: 0.09, gain: 1.2 - i * 0.07, attack: 0.025 });
    }
  },
  // plunge, spray, then a few drops
  splash: (o) => {
    tone(o, { freq: [240, 70], dur: 0.16, gain: 0.3 });
    noise(o, { filter: ['lowpass', 3500], sweepTo: 500, dur: 0.5, gain: 0.45, attack: 0.012 });
    noise(o, { filter: ['highpass', 3000], delay: 0.04, dur: 0.35, gain: 0.18, attack: 0.05 });
    [[0.27, 700], [0.38, 950], [0.52, 820]].forEach(([delay, freq]) =>
      tone(o, { freq: [freq, freq * 1.8], delay, dur: 0.06, gain: 0.09 }),
    );
  },
  // one long gust, for the start of a dust storm
  wind: (o) => {
    noise(o, { filter: ['bandpass', 260, 1.8], sweepTo: 900, dur: 2.6, gain: 1.3, attack: 1.1, hold: 0.6 });
    noise(o, { filter: ['bandpass', 1100, 7], sweepTo: 650, delay: 0.5, dur: 2.1, gain: 0.4, attack: 0.8, hold: 0.6 });
  },
  // many hooves swelling and fading, with wildebeest grunting "gnu"
  herd: (o) => {
    noise(o, { filter: ['lowpass', 170], dur: 2.4, gain: 0.6, attack: 0.7, hold: 0.6 });
    for (let i = 0; i < 28; i++) {
      const delay = i * 0.075 + ((i * 7) % 5) * 0.016;
      const gain = 0.08 + 0.3 * Math.sin((Math.PI * (i + 1)) / 29);
      tone(o, { freq: [120 + ((i * 3) % 4) * 18, 55], delay, dur: 0.09, gain, attack: 0.003 });
      noise(o, { filter: ['lowpass', 800], delay, dur: 0.045, gain: gain * 0.6, attack: 0.002 });
    }
    [[0.35, 170], [0.95, 205], [1.45, 155]].forEach(([delay, freq]) =>
      tone(o, { type: 'sawtooth', freq: [freq, freq * 1.15, freq * 0.8], delay, dur: 0.3, gain: 0.16, attack: 0.05, filter: ['bandpass', 600, 2.5] }),
    );
  },
};
