import type { Pose } from '../../shared/services';
import { INK, group, line, oval, path, tube } from '../draw';
import { GAIT, dust, eye, eyesFor, legs, paw } from './parts';

const FUR = '#F6C64B';
const FAR = '#D29A30';
const PALE = '#FFF4DC';
const SPOT = '#3A2210';

/** A leopard rosette: a broken dark ring around a tawny centre. */
const rosette = (x: number, y: number, r = 5): string =>
  oval(x, y, r * 0.7, r * 0.6, '#C9781F', 0) +
  `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${SPOT}" stroke-width="3.2" ` +
  `stroke-dasharray="${(r * 1.7).toFixed(1)} ${(r * 0.9).toFixed(1)}" stroke-linecap="round"/>`;

const dot = (x: number, y: number, r = 2.2): string => oval(x, y, r, r, SPOT, 0);

function head(pose: Pose): string {
  const eyes = eyesFor(pose);
  const green = (x: number, inner: 1 | -1): string =>
    (eyes === 'closed' ? '' : oval(x, 56, 6, 6.5, '#B9D65A', 2)) + eye(x, 56, eyes, inner, 3.6);
  const mouth = pose === 'charge'
    ? path('M82 75q11-4 22 0q-2 15-11 15t-11-15z', '#7A2418', 3) + path('M85 75l3 7l3-6M96 76l3 6l3-7', '#fff', 1.5)
    : line('M93 73v4q-4 5-9 1M93 77q4 5 9 1', 2.8);
  return (
    oval(72, 37, 9, 10, FUR, 4, -25) + oval(72, 38, 4, 5, SPOT, 0, -25) +
    oval(112, 37, 9, 10, FUR, 4, 25) + oval(112, 38, 4, 5, SPOT, 0, 25) +
    path('M67 60C67 30 117 30 117 60C121 70 113 72 112 75C105 91 79 91 72 75C71 72 63 70 67 60Z', FUR) +
    dot(86, 41) + dot(93, 39, 2.6) + dot(100, 41) + dot(90, 47, 1.8) + dot(96, 47, 1.8) +
    dot(73, 65) + dot(111, 65) + dot(76, 73, 1.8) + dot(108, 73, 1.8) +
    path('M93 68C86 62 76 72 82 79C87 83 92 79 93 75C94 79 99 83 104 79C110 72 100 62 93 68Z', PALE, 0) +
    path('M88 66h10q-1 6-5 7q-4-1-5-7z', '#C4624E', 2.5) +
    mouth +
    line('M80 73l-16 1M80 77l-14 6M106 73l16 1M106 77l14 6', 1.6) +
    green(82, 1) + green(104, -1)
  );
}

const tail = (d: string, tipX: number, tipY: number, spots: readonly (readonly [number, number])[]): string =>
  tube(d, 8, FUR) + spots.map(([x, y]) => dot(x, y, 3)).join('') + oval(tipX, tipY, 4, 4, PALE, 2.5);

export function leopard(pose: Pose): string {
  if (pose === 'rest') {
    return (
      tail('M22 108C2 120 30 122 58 118', 60, 118, [[12, 113], [22, 118], [40, 119]]) +
      oval(52, 96, 38, 20, FUR) +
      rosette(30, 90) + rosette(47, 84) + rosette(46, 101) + rosette(64, 92) + rosette(24, 104, 4) +
      group('translate(-2 24)', head(pose)) +
      paw(76, 115, 13, FUR) + paw(105, 115, 13, FUR)
    );
  }
  const charge = pose === 'charge';
  const [far, near] = legs(
    { hips: [34, 80, 24, 70], top: 86, ground: 115, width: 10, near: FUR, far: FAR },
    GAIT[pose],
    (x, y) => oval(x + 2, y, 8.5, 5.5, PALE, 3),
  );
  const tailArt = charge
    ? tail('M22 76C12 70 14 52 4 46', 4, 46, [[13, 62], [10, 54]])
    : pose === 'walk0'
      ? tail('M20 78C0 76 0 40 18 34C28 32 32 42 24 46', 24, 46, [[5, 66], [5, 49], [15, 36]])
      : tail('M20 78C4 74 2 44 14 30C22 24 32 30 28 38', 28, 38, [[7, 64], [7, 46], [17, 29]]);
  const body =
    tailArt +
    path('M16 82C16 64 34 66 52 68C68 66 88 64 90 80C92 98 74 98 54 96C34 100 16 98 16 82Z', FUR) +
    rosette(29, 77) + rosette(46, 79) + rosette(63, 75) + rosette(38, 89, 4.5) + rosette(55, 90, 4.5);
  const bob = pose === 'walk1' ? -2 : 0;
  if (charge) {
    return dust() + far + group('rotate(5 60 90)', body) + near + group('translate(3 8) rotate(9 92 60)', head(pose));
  }
  return far + group(`translate(0 ${bob})`, body) + near + group(`translate(0 ${bob})`, head(pose) + line('M71 80q6 6 12 7', 2, INK));
}
