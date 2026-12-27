/** The four themed parks: their ground, their water and Amboseli's distant mountain. */
import { line, oval, path, wrap } from './draw';

const SIZE = 256;

/** A repeatable pseudo-random sequence, so every build draws the same ground. */
function random(seed: number): () => number {
  return () => (seed = (seed * 48271) % 2147483647) / 2147483647;
}

type Mark = (x: number, y: number, rand: () => number) => string;

/** Scatters marks on a jittered grid: even cover without visible rows. */
function scatter(seed: number, cells: number, mark: Mark): string {
  const rand = random(seed);
  const step = SIZE / cells;
  let out = '';
  for (let i = 0; i < cells; i++) {
    for (let j = 0; j < cells; j++) {
      const x = Math.round((i + 0.1 + rand() * 0.8) * step);
      const y = Math.round((j + 0.1 + rand() * 0.8) * step);
      out += mark(x, y, rand);
    }
  }
  return out;
}

const pebbles = (seed: number, cells: number, color: string, r = 2.4): string =>
  scatter(seed, cells, (x, y, rand) => oval(x, y, Math.round((r + rand() * 1.5) * 15) / 10, Math.round(r + rand()), color, 0));

const tufts = (seed: number, cells: number, color: string): string =>
  scatter(seed, cells, (x, y, rand) => {
    const h = Math.round(7 + rand() * 4);
    return line(`M${x - 6} ${y - h + 3}L${x - 2} ${y}M${x} ${y - h}V${y}M${x + 6} ${y - h + 3}L${x + 2} ${y}`, 2, color);
  });

/** Soft irregular blotches of a second colour, to break up the flat fill. */
const patches = (seed: number, cells: number, color: string, r: number): string =>
  scatter(seed, cells, (x, y, rand) => {
    const w = r * (0.7 + rand() * 0.6);
    const h = w * 0.55;
    return path(
      `M${x - w} ${y}Q${x - w * 0.7} ${y - h} ${x} ${y - h * 0.7}Q${x + w * 0.8} ${y - h * 1.1} ${x + w} ${y}` +
      `Q${x + w * 0.6} ${y + h} ${x - w * 0.1} ${y + h * 0.7}Q${x - w * 0.8} ${y + h} ${x - w} ${y}Z`,
      color, 0,
    );
  });

const ground = (base: string, body: string): string =>
  `<rect width="${SIZE}" height="${SIZE}" fill="${base}"/>` + wrap(SIZE, body);

/* The grounds are deliberately quiet so that animals stand out against them. */

/** Maasai Mara: long golden-green grass. */
export const groundMara = (): string =>
  ground(
    '#C6A84A',
    patches(11, 3, '#B7A244', 34) + patches(29, 3, '#D2B453', 22) +
    tufts(5, 5, '#8E8A34') + tufts(71, 4, '#DEC468') + pebbles(13, 4, '#AD9540', 1.8),
  );

/** A short branching crack in dry mud. */
const cracks = (seed: number, cells: number, color: string): string =>
  scatter(seed, cells, (x, y, rand) => {
    const d = (n: number): number => Math.round((rand() - 0.5) * n);
    const mx = x + 14 + d(8);
    const my = y + d(16);
    return line(`M${x - 10} ${y + d(10)}L${x} ${y}L${mx} ${my}L${mx + 12} ${my + d(16)}M${x} ${y}L${x + d(12)} ${y + 14}`, 1.8, color);
  });

/** Amboseli: a pale, cracked lake bed that the wind picks up. */
export const groundAmboseli = (): string =>
  ground(
    '#D9BE8C',
    patches(3, 3, '#E3CB9C', 36) + patches(41, 2, '#CFB27E', 26) +
    cracks(17, 3, '#B59866') + pebbles(23, 4, '#BFA06C') + tufts(59, 2, '#9C8F55'),
  );

/** Tsavo: red earth, stones and dry twigs. */
export const groundTsavo = (): string =>
  ground(
    '#BC6A40',
    patches(7, 3, '#AE5D36', 34) + patches(31, 3, '#C9784A', 22) +
    pebbles(19, 5, '#984C2C') + pebbles(43, 3, '#D89466', 2) +
    scatter(67, 3, (x, y) => line(`M${x - 9} ${y + 3}L${x + 9} ${y - 4}M${x} ${y}l5 5`, 2, '#7E3D24')) +
    tufts(83, 2, '#8A7A36'),
  );

/** Lake Nakuru: damp green shore with crusts of white soda. */
export const groundNakuru = (): string =>
  ground(
    '#A4AA62',
    patches(37, 3, '#959D55', 34) + patches(53, 2, '#D6D3AC', 24) +
    tufts(9, 4, '#6F7A38') + tufts(61, 3, '#BDC27A') + pebbles(47, 4, '#E6E2C4', 1.6),
  );

const ripple = (x: number, y: number, w: number, color: string): string =>
  line(`M${x} ${y}q${w / 4} -6 ${w / 2} 0t${w / 2} 0`, 3, color);

export const river = (): string =>
  '<rect width="128" height="128" fill="#5F9DB8"/>' +
  wrap(
    128,
    oval(30, 34, 34, 11, '#5792AE', 0) + oval(96, 96, 38, 12, '#5792AE', 0) + oval(104, 24, 22, 8, '#6BA9C2', 0) +
    ripple(10, 20, 30, '#A9D3DF') + ripple(70, 48, 36, '#86BCD0') + ripple(28, 74, 24, '#86BCD0') +
    ripple(84, 110, 28, '#A9D3DF') + ripple(114, 70, 26, '#86BCD0') + ripple(2, 118, 30, '#86BCD0'),
  );

const stone = (x: number, y: number, rx: number, ry: number): string =>
  oval(x, y + 3, rx + 5, ry + 3, '#D6EDF2', 0) + oval(x, y, rx, ry, '#B9A37E', 2.5) +
  oval(x - rx * 0.2, y - ry * 0.3, rx * 0.5, ry * 0.35, '#D3BF98', 0);

/** Shallow water over a sandy bed with stepping stones: safe to wade. */
export const ford = (): string =>
  '<rect width="128" height="128" fill="#97BFB6"/>' +
  wrap(
    128,
    oval(34, 40, 36, 20, '#ABC6A8', 0) + oval(94, 96, 40, 22, '#ABC6A8', 0) +
    ripple(62, 16, 24, '#D6EDF2') + ripple(6, 82, 22, '#D6EDF2') + ripple(96, 58, 22, '#D6EDF2') +
    stone(30, 30, 16, 11) + stone(84, 56, 12, 8) + stone(46, 92, 15, 10) + stone(112, 112, 9, 6),
  );

/** A flat-topped snow mountain, hazy with distance. Its foot is the bottom edge of the texture. */
export const mountain = (): string => {
  const haze = (d: string, fill: string): string => `<path d="${d}" fill="${fill}"/>`;
  const edge = '#6E7F98';
  return (
    line('M2 254C50 236 76 170 102 122Q108 112 116 114Q128 106 142 112Q152 108 158 120C182 168 208 236 254 254', 4, edge) +
    haze('M2 256C50 236 76 170 102 122Q108 112 116 114Q128 106 142 112Q152 108 158 120C182 168 208 236 254 256Z', '#93A6BC') +
    haze('M87 149L102 122Q108 112 116 114Q128 106 142 112Q152 108 158 120L175 152L163 145L157 164L147 141L137 156L128 138L116 170L108 144L98 158L97 141Z', '#F7F4EA') +
    line('M60 214q14-18 22-34M196 216q-12-16-18-32M122 196l8-22', 3, '#7F92AB') +
    haze('M0 256V236Q34 222 66 238Q100 224 134 240Q172 222 204 238Q232 226 256 236V256Z', '#8A9470')
  );
};
