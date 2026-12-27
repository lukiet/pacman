import type { Pose } from '../../shared/services';
import { CREAM, group, line, oval, path, tube } from '../draw';
import { GAIT, dust, eye, eyesFor, legs } from './parts';

const SKIN = '#98AAB8';
const FAR = '#758795';
const EAR = '#AABBC7';
const PINK = '#D9968C';

const toes = (x: number, y: number): string =>
  oval(x - 5, y + 2, 3, 3.5, CREAM, 2) + oval(x + 3, y + 3, 3.2, 3.5, CREAM, 2);

/** The African elephant's huge ear, drawn over the back of the head. */
const ear = (flare: boolean): string =>
  group(
    flare ? 'translate(68 52) scale(1.18 1.08) translate(-68 -52)' : '',
    path('M82 28C62 14 34 22 36 48C36 66 50 70 56 84C62 94 76 90 80 76C88 62 92 38 82 28Z', EAR) +
      path('M76 36C62 26 45 32 46 49C47 62 58 66 62 76C66 82 72 80 74 70C79 58 82 44 76 36Z', PINK, 0),
  );

function head(pose: Pose): string {
  const charge = pose === 'charge';
  const trunk = charge
    ? 'M102 58C118 62 122 48 118 30'
    : pose === 'rest'
      ? 'M102 58C114 70 108 90 120 90'
      : pose === 'walk0'
        ? 'M102 58C118 68 108 92 116 100Q122 106 123 96'
        : 'M102 58C116 70 104 92 108 100Q114 110 120 101';
  return (
    oval(90, 48, 24, 26, SKIN) +
    tube(trunk, 14, SKIN) +
    // hide the seam where the trunk joins the face
    oval(98, 56, 12, 12, SKIN, 0) +
    line(charge ? 'M112 53l11 1M114 43l10-1' : 'M106 77l12-2M105 86l11-1', 2) +
    path(charge ? 'M95 66C102 82 116 80 123 66C112 72 108 70 104 61Z' : 'M93 66C96 84 108 86 118 79C108 79 105 74 104 63Z', CREAM, 3) +
    ear(charge) +
    eye(96, 44, eyesFor(pose), 1, 4)
  );
}

const tail = (d: string, x: number, y: number): string => tube(d, 4, SKIN) + oval(x, y, 4, 6, '#3F3A36', 2);

export function elephant(pose: Pose): string {
  if (pose === 'rest') {
    return (
      tail('M16 88C6 94 8 104 9 108', 9, 111) +
      path('M12 110C10 70 34 52 60 54C90 54 100 76 98 110C98 122 14 122 12 110Z', SKIN) +
      line('M20 112C18 92 40 88 44 104', 3) +
      group('translate(-1 24)', head(pose)) +
      oval(84, 114, 17, 9, SKIN) + toes(94, 112) +
      oval(34, 115, 16, 8, SKIN) + toes(44, 112)
    );
  }
  const [far, near] = legs(
    { hips: [34, 82, 22, 68], top: 82, ground: 112, width: 17, near: SKIN, far: FAR },
    GAIT[pose],
    (x, y) => toes(x, y),
  );
  const bob = pose === 'walk1' ? -2 : 0;
  const body =
    tail(pose === 'charge' ? 'M14 62C6 56 4 48 6 40' : 'M14 68C4 76 6 90 8 96', pose === 'charge' ? 6 : 8, pose === 'charge' ? 36 : 99) +
    path('M12 80C8 46 36 32 62 38C88 42 100 58 96 82C94 102 72 102 52 100C28 104 14 100 12 80Z', SKIN);
  if (pose === 'charge') {
    return dust() + far + group('rotate(4 60 90)', body) + near + group('translate(1 5) rotate(5 85 55)', head(pose));
  }
  return far + group(`translate(0 ${bob})`, body) + near + group(`translate(0 ${bob})`, head(pose));
}
