import type { Pose } from '../../shared/services';
import { INK, group, line, oval, path, tube } from '../draw';
import { GAIT, dust, eye, eyesFor, legs, paw } from './parts';

const FUR = '#EDB04A';
const FAR = '#C98A31';
const MANE = '#A4481C';
const MUZZLE = '#FFF0CE';

/** Shaggy ring: points on a circle joined by outward bumps. */
function mane(cx: number, cy: number, r: number, bumps: number, fill: string): string {
  const at = (i: number, radius: number): string => {
    const a = (i / bumps) * Math.PI * 2;
    return `${(cx + Math.cos(a) * radius).toFixed(1)} ${(cy + Math.sin(a) * radius).toFixed(1)}`;
  };
  let d = `M${at(0, r)}`;
  for (let i = 0; i < bumps; i++) d += `Q${at(i + 0.5, r * 1.3)} ${at(i + 1, r)}`;
  return path(`${d}Z`, fill);
}

function head(pose: Pose): string {
  const eyes = eyesFor(pose);
  const mouth = pose === 'charge'
    ? path('M76 71q11-4 22 0q-2 17-11 17t-11-17z', '#7A2418', 3) +
      path('M79 71l3 7l4-6M90 72l4 6l3-7', '#fff', 1.5)
    : line('M87 69v5q-5 6-10 1M87 74q5 6 10 1', 2.8);
  return (
    mane(84, 56, 31, 13, MANE) +
    oval(68, 34, 8, 8, FUR) + oval(68, 34, 3, 3, MANE, 0) +
    oval(102, 34, 8, 8, FUR) + oval(102, 34, 3, 3, MANE, 0) +
    oval(85, 58, 23, 24, FUR) +
    oval(80, 69, 9, 8, MUZZLE, 0) + oval(94, 69, 9, 8, MUZZLE, 0) +
    path('M81 61h12q-1 7-6 8q-5-1-6-8z', INK, 2) +
    mouth +
    eye(76, 52, eyes, 1) + eye(96, 52, eyes, -1)
  );
}

const tail = (d: string, x: number, y: number): string => tube(d, 6, FUR) + oval(x, y, 7, 9, MANE, 3.5, -20);

export function lion(pose: Pose): string {
  if (pose === 'rest') {
    return (
      tail('M24 108C2 112 2 90 12 88', 12, 86) +
      oval(52, 96, 36, 22, FUR) +
      line('M24 104q0-20 20-18', 3) +
      paw(48, 115, 17, FUR) +
      group('translate(0 20)', head(pose)) +
      paw(77, 116, 13, FUR) + paw(105, 116, 13, FUR)
    );
  }
  const [far, near] = legs(
    { hips: [34, 76, 26, 66], top: 88, ground: 114, width: 12, near: FUR, far: FAR },
    GAIT[pose],
    (x, y) => oval(x + 2, y + 1, 9, 6, MUZZLE, 3),
  );
  const bob = pose === 'walk1' ? -2 : 0;
  const tailD = pose === 'charge' ? 'M24 76C10 68 14 48 12 46' : `M22 80C2 78 ${pose === 'walk0' ? 6 : 14} 54 12 48`;
  const body = tail(tailD, 12, 45) + oval(50, 82, 34, 22, FUR);
  if (pose === 'charge') {
    return dust() + far + group('rotate(5 60 90)', body) + near + group('translate(3 10) rotate(8 85 60)', head(pose));
  }
  return far + group(`translate(0 ${bob})`, body) + near + group(`translate(0 ${bob})`, head(pose));
}
