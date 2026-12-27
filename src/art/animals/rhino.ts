import type { Pose } from '../../shared/services';
import { group, line, oval, path, tube } from '../draw';
import { GAIT, dust, eye, eyesFor, legs } from './parts';

const SKIN = '#B3A496';
const FAR = '#8D7F73';
const EAR_IN = '#D9968C';
const HORN = '#F3E4BC';

/** Long low profile head with the two nose horns that make a rhino a rhino. */
function head(pose: Pose): string {
  return (
    path('M74 50C68 40 69 33 73 31C81 33 86 41 86 48Z', FAR) +
    path('M83 52C81 40 85 35 91 32C98 38 98 46 96 53Z', SKIN) +
    path('M88 48C87 43 89 40 91 38C94 42 94 46 93 50Z', EAR_IN, 0) +
    path('M70 58C74 44 94 42 102 54C106 66 116 68 122 76C128 90 118 102 106 98C96 96 92 92 82 92C70 90 66 72 70 58Z', SKIN) +
    // small rear horn, then the big front horn
    path('M96 60C100 52 101 46 101 40C108 48 112 58 111 70C105 68 99 65 96 60Z', HORN) +
    path('M108 72C116 58 118 42 113 24C128 36 130 62 122 80C117 80 111 77 108 72Z', HORN) +
    eye(90, 64, eyesFor(pose), 1, 3.8) +
    line('M84 56q6-4 13-1', 2.5) +
    oval(115, 85, 2.8, 3.8, '#3A2A20', 1.5, -35) +
    line(pose === 'charge' ? 'M118 95q-10-4-18-2' : 'M118 94q-8 0-13-5', 2.8)
  );
}

const tail = (d: string, x: number, y: number): string => tube(d, 4, SKIN) + oval(x, y, 3.5, 6, '#4A3A30', 2);

const toes = (x: number, y: number): string =>
  oval(x - 4, y + 3, 3.2, 3.2, HORN, 2) + oval(x + 4, y + 3, 3.2, 3.2, HORN, 2);

export function rhino(pose: Pose): string {
  if (pose === 'rest') {
    return (
      tail('M12 90C2 96 6 108 8 110', 9, 112) +
      path('M8 108C6 74 28 62 46 68C66 56 94 66 92 100C94 122 10 122 8 108Z', SKIN) +
      line('M18 113C16 92 40 88 42 108M62 70q-10 18-2 46', 3) +
      group('translate(-2 20)', head(pose)) +
      oval(72, 116, 14, 7, SKIN) + toes(80, 113) +
      oval(34, 117, 13, 6, SKIN) + toes(42, 113)
    );
  }
  const [far, near] = legs(
    { hips: [32, 80, 20, 66], top: 84, ground: 112, width: 16, near: SKIN, far: FAR },
    GAIT[pose],
    toes,
  );
  const bob = pose === 'walk1' ? -2 : 0;
  const body =
    tail(pose === 'charge' ? 'M12 68C4 60 6 52 5 46' : 'M12 70C2 76 5 88 6 94', pose === 'charge' ? 5 : 6, pose === 'charge' ? 43 : 97) +
    path('M9 80C8 52 30 46 46 54C58 42 86 44 90 66C96 100 76 102 52 99C28 104 10 102 9 80Z', SKIN) +
    line('M34 54q-10 20-2 44M70 50q-10 16-6 46', 2.8);
  if (pose === 'charge') {
    return dust() + far + group('rotate(5 60 90)', body) + near + group('translate(-1 9) rotate(10 90 70)', head(pose));
  }
  return far + group(`translate(0 ${bob})`, body) + near + group(`translate(0 ${bob})`, head(pose));
}
