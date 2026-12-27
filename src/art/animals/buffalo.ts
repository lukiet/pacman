import type { Pose } from '../../shared/services';
import { group, line, oval, path, tube } from '../draw';
import { GAIT, dust, eye, eyesFor, legs } from './parts';

const HIDE = '#6B4634';
const FAR = '#4F3225';
const FACE = '#7A5440';
const MUZZLE = '#C29B84';
const HORN = '#E8D7AE';

/** The Cape buffalo's signature: a heavy boss on the brow and two wide hooked horns. */
const horns = (): string =>
  path('M88 47C78 36 58 36 58 52C58 66 66 68 74 64C68 60 68 52 74 51C80 51 84 56 89 58Z', HORN) +
  path('M88 47C98 36 124 34 125 50C126 64 118 69 110 65C116 60 117 52 110 51C102 51 96 56 87 58Z', HORN) +
  path('M76 44C82 36 94 36 101 44C104 52 98 58 92 55L88 51L84 55C77 58 73 52 76 44Z', HORN) +
  line('M88 39v11M68 43q-3 3-3 8M109 41q6 1 8 5', 2.5);

function head(pose: Pose): string {
  const eyes = eyesFor(pose);
  const white = (x: number, inner: 1 | -1): string =>
    (eyes === 'closed' ? '' : oval(x, 64, 5.5, 6, '#FFF4DC', 2)) + eye(x, 64, eyes, inner, 3.2);
  return (
    path('M74 62C62 58 54 66 56 74C64 78 72 74 78 70Z', FACE) + line('M62 71q6 1 10-4', 2.5) +
    path('M106 62C118 58 126 66 124 74C116 78 108 74 102 70Z', FACE) + line('M118 71q-6 1-10-4', 2.5) +
    path('M73 54C76 46 104 46 107 54C108 72 104 84 103 90L77 90C76 84 72 72 73 54Z', FACE) +
    oval(90, 89, 19, 14, MUZZLE) +
    oval(81, 87, 3.5, 4.5, FAR, 2, 20) + oval(99, 87, 3.5, 4.5, FAR, 2, -20) +
    line('M82 97q8 4 16 0', 2.8) +
    (pose === 'charge' ? line('M72 89q-9-3-11 3t4 6M108 89q9-3 11 3t-4 6', 3.5, '#FFF4DC') : '') +
    horns() +
    white(81, 1) + white(99, -1)
  );
}

const tail = (d: string, x: number, y: number): string => tube(d, 5, HIDE) + oval(x, y, 5, 8, '#2F1D14', 2.5);

const hoof = (x: number, y: number): string => path(`M${x - 8} ${y + 7}l2-9h13l3 9z`, '#35231A', 3);

export function buffalo(pose: Pose): string {
  if (pose === 'rest') {
    return (
      tail('M14 92C4 100 10 112 22 112', 25, 112) +
      path('M10 108C8 82 24 76 38 76C46 56 80 56 90 76C100 90 98 112 88 118L22 118C14 118 10 114 10 108Z', HIDE) +
      line('M20 112C20 94 40 92 44 108', 3) +
      group('translate(0 15)', head(pose)) +
      oval(68, 117, 12, 6.5, HIDE) + oval(40, 118, 12, 6, HIDE)
    );
  }
  const [far, near] = legs(
    { hips: [32, 80, 22, 68], top: 86, ground: 111, width: 12, near: HIDE, far: FAR },
    GAIT[pose],
    hoof,
  );
  const bob = pose === 'walk1' ? -2 : 0;
  const body =
    tail(pose === 'charge' ? 'M14 70C6 62 10 52 8 46' : 'M14 72C4 78 8 94 8 98', 8, pose === 'charge' ? 43 : 101) +
    path('M12 82C10 64 30 62 42 62C50 40 82 40 90 60C100 74 96 100 76 100C50 104 14 106 12 82Z', HIDE) +
    line('M46 66q-8 12-3 28', 2.5);
  if (pose === 'charge') {
    return dust() + far + group('rotate(5 60 90)', body) + near + group('translate(0 9) rotate(7 90 70)', head(pose));
  }
  return far + group(`translate(0 ${bob})`, body) + near + group(`translate(0 ${bob})`, head(pose));
}
