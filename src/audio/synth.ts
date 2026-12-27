/** Two building blocks, a pitched tone and a filtered noise burst, that every sound is made from. */

export interface Out {
  ctx: BaseAudioContext;
  dest: AudioNode;
  at: number;           // start time of the whole sound, in context seconds
}

interface Envelope {
  delay?: number;       // seconds after Out.at
  dur: number;
  gain: number;
  attack?: number;
  hold?: number;        // fraction of dur held at full gain before fading
}

export interface Tone extends Envelope {
  type?: OscillatorType;
  freq: number | readonly number[];       // several values glide evenly over dur
  vibrato?: readonly [rate: number, depth: number];   // depth in Hz
  tremolo?: readonly [rate: number, depth: number];   // depth 0..1, gives growls their rattle
  filter?: readonly [BiquadFilterType, number, number?];
}

export interface Noise extends Envelope {
  filter: readonly [BiquadFilterType, number, number?];
  sweepTo?: number;     // filter frequency at the end
}

const SILENT = 0.0001;

function shape(ctx: BaseAudioContext, start: number, env: Envelope): GainNode {
  const node = ctx.createGain();
  const attack = env.attack ?? 0.008;
  node.gain.setValueAtTime(SILENT, start);
  node.gain.exponentialRampToValueAtTime(env.gain, start + attack);
  node.gain.setValueAtTime(env.gain, start + Math.max(attack, env.dur * (env.hold ?? 0)));
  node.gain.exponentialRampToValueAtTime(SILENT, start + env.dur);
  return node;
}

function biquad(ctx: BaseAudioContext, [type, freq, q]: Noise['filter']): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  if (q !== undefined) f.Q.value = q;
  return f;
}

function lfo(ctx: BaseAudioContext, rate: number, depth: number, target: AudioParam, start: number, stop: number): void {
  const osc = ctx.createOscillator();
  const amount = ctx.createGain();
  osc.frequency.value = rate;
  amount.gain.value = depth;
  osc.connect(amount).connect(target);
  osc.start(start);
  osc.stop(stop);
}

export function tone(out: Out, t: Tone): void {
  const { ctx } = out;
  const start = out.at + (t.delay ?? 0);
  const stop = start + t.dur + 0.02;
  const freqs = typeof t.freq === 'number' ? [t.freq] : t.freq;
  const osc = ctx.createOscillator();
  osc.type = t.type ?? 'sine';
  osc.frequency.setValueAtTime(freqs[0], start);
  for (let i = 1; i < freqs.length; i++) {
    osc.frequency.linearRampToValueAtTime(freqs[i], start + (t.dur * i) / (freqs.length - 1));
  }
  if (t.vibrato) lfo(ctx, t.vibrato[0], t.vibrato[1], osc.frequency, start, stop);

  let node: AudioNode = osc;
  if (t.filter) node = node.connect(biquad(ctx, t.filter));
  if (t.tremolo) {
    const trem = ctx.createGain();
    trem.gain.value = 1 - t.tremolo[1] / 2;
    lfo(ctx, t.tremolo[0], t.tremolo[1] / 2, trem.gain, start, stop);
    node = node.connect(trem);
  }
  node.connect(shape(ctx, start, t)).connect(out.dest);
  osc.start(start);
  osc.stop(stop);
}

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();

/** Two seconds of white noise, made once per context and looped. */
export function noiseSource(ctx: BaseAudioContext): AudioBufferSourceNode {
  let buffer = noiseCache.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noiseCache.set(ctx, buffer);
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  return source;
}

export function noise(out: Out, n: Noise): void {
  const { ctx } = out;
  const start = out.at + (n.delay ?? 0);
  const source = noiseSource(ctx);
  const filter = biquad(ctx, n.filter);
  if (n.sweepTo !== undefined) {
    filter.frequency.setValueAtTime(n.filter[1], start);
    filter.frequency.exponentialRampToValueAtTime(n.sweepTo, start + n.dur);
  }
  source.connect(filter).connect(shape(ctx, start, n)).connect(out.dest);
  source.start(start, Math.random());
  source.stop(start + n.dur + 0.02);
}
