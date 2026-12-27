/** A looping savanna backdrop: a breath of wind, pulsing insects and the odd bird. */
import { noiseSource, tone, type Out } from './synth';

const rand = (min: number, max: number): number => min + Math.random() * (max - min);

type Bird = (out: Out) => void;

const BIRDS: readonly Bird[] = [
  // quick rising chirps
  (o) => {
    const base = rand(2200, 2800);
    for (let i = 0; i < 3; i++) tone(o, { freq: [base, base * 1.35], delay: i * 0.13, dur: 0.08, gain: 0.05 });
  },
  // ring-necked dove: "work HARD-er"
  (o) => {
    [[0, 520, 0.18], [0.24, 640, 0.3], [0.62, 500, 0.22]].forEach(([delay, freq, dur]) =>
      tone(o, { freq: [freq, freq * 1.04, freq * 0.94], delay, dur, gain: 0.07, attack: 0.05 }),
    );
  },
  // falling whistle
  (o) => tone(o, { freq: [1900, 2100, 1300], dur: 0.45, gain: 0.04, attack: 0.05, vibrato: [22, 60] }),
];

/** Starts the loop on `dest`; the returned function fades it out and frees everything. */
export function startAmbience(ctx: AudioContext, dest: AudioNode): () => void {
  const bus = ctx.createGain();
  bus.gain.setValueAtTime(0, ctx.currentTime);
  bus.gain.linearRampToValueAtTime(1, ctx.currentTime + 1.5);
  bus.connect(dest);

  const sources: AudioScheduledSourceNode[] = [];
  const bed = (type: BiquadFilterType, freq: number, q: number, level: number, pulse?: [number, number]): void => {
    const source = noiseSource(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = level;
    source.connect(filter).connect(gain);
    let tail: AudioNode = gain;
    if (pulse) {
      // chirp rate on top of a slow swell, so the insects come and go
      for (const [i, rate] of pulse.entries()) {
        const stage = ctx.createGain();
        stage.gain.value = 0.5;
        const osc = ctx.createOscillator();
        osc.frequency.value = rate;
        const depth = ctx.createGain();
        depth.gain.value = i === 0 ? 0.5 : 0.4;
        osc.connect(depth).connect(stage.gain);
        osc.start();
        sources.push(osc);
        tail = tail.connect(stage);
      }
    }
    tail.connect(bus);
    source.start(0, Math.random());
    sources.push(source);
  };

  bed('lowpass', 320, 0.5, 0.05);
  bed('bandpass', 4600, 14, 0.18, [17, 0.23]);
  bed('bandpass', 6200, 18, 0.1, [29, 0.13]);

  let timer: ReturnType<typeof setTimeout>;
  const sing = (): void => {
    BIRDS[Math.floor(Math.random() * BIRDS.length)]({ ctx, dest: bus, at: ctx.currentTime + 0.05 });
    timer = setTimeout(sing, rand(2500, 6500));
  };
  timer = setTimeout(sing, 1200);

  return () => {
    clearTimeout(timer);
    const end = ctx.currentTime + 0.4;
    bus.gain.cancelScheduledValues(ctx.currentTime);
    bus.gain.setValueAtTime(bus.gain.value, ctx.currentTime);
    bus.gain.linearRampToValueAtTime(0, end);
    sources.forEach((s) => s.stop(end));
    sources[sources.length - 1].onended = () => bus.disconnect();
  };
}
