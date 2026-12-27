/** Park wildlife that is scenery, not a photo target. All face RIGHT. */
import { GAIT, eye, legs } from './animals/parts';
import { INK, group, line, oval, path, tube } from './draw';

const PINK = '#F58BA0';
const ROSE = '#E2607E';
const BLUSH = '#FFC2CC';

/** Head with the flamingo's bent, black-tipped bill, centred on (x, y). */
const flamingoHead = (x: number, y: number): string =>
  path(`M${x + 6} ${y - 6}Q${x + 20} ${y - 5} ${x + 21} ${y + 7}L${x + 18} ${y + 17}Q${x + 13} ${y + 8} ${x + 4} ${y + 5}Z`, '#FFF4DC', 3) +
  path(`M${x + 20.5} ${y + 3}L${x + 21} ${y + 7}L${x + 18} ${y + 17}Q${x + 15} ${y + 12} ${x + 13} ${y + 7}Z`, INK, 2) +
  oval(x, y, 11, 9.5, PINK, 3.5) + eye(x + 1, y - 1, 'open', 1, 2.8);

const webbed = (x: number, y: number): string => line(`M${x - 4} ${y + 1}h13`, 3.5, ROSE);

export const flamingo = (): string =>
  oval(58, 119, 30, 5, '#000" fill-opacity=".18', 0) +
  // standing leg, then the folded one with its knee pointing back
  tube('M56 78L60 98L56 116', 2.5, ROSE) + webbed(56, 116) +
  tube('M64 78L42 95L62 100', 2.5, ROSE) +
  path('M18 76Q28 52 58 52Q84 54 82 70Q76 88 52 86Q34 86 30 78Z', PINK) +
  path('M18 76L34 68Q52 62 68 68Q56 82 36 76Z', ROSE, 3) +
  line('M34 76l10-4M46 79l12-6', 2, INK) +
  tube('M74 64C100 56 92 42 78 36C68 30 72 16 86 20', 7, PINK) +
  flamingoHead(90, 22);

/** Two frames, wings up and wings down: swap them to flap. */
export function flamingoFly(up: boolean): string {
  const wing = up
    ? 'M46 66Q34 40 20 16Q48 20 62 36Q74 50 76 66Z'
    : 'M46 66Q34 92 22 114Q50 108 64 92Q74 80 76 66Z';
  const tips = up
    ? 'M20 16Q36 18 46 25L42 31L36 28L36 37L30 32Z'
    : 'M22 114Q38 111 48 104L43 99L38 102L37 93L32 99Z';
  const farWing = up
    ? 'M58 66Q60 40 56 22Q76 32 82 48Q86 58 82 66Z'
    : 'M58 66Q62 86 60 102Q76 92 81 80Q85 72 82 66Z';
  return (
    path(farWing, ROSE, 3) +
    tube('M40 72L6 80', 2.5, ROSE) + tube('M42 68L10 68', 2.5, ROSE) +
    path('M32 68Q46 56 70 60Q86 64 82 72Q66 82 46 78Q36 76 32 68Z', PINK) +
    tube('M80 66Q92 66 104 58', 7, PINK) +
    flamingoHead(105, 56) +
    path(wing, PINK) + path(tips, INK, 2) +
    line(up ? 'M46 56q8-2 16-10M42 44q8-2 12-10' : 'M46 76q8 2 16 10M42 88q8 2 12 10', 2.5, BLUSH)
  );
}

const HIDE = '#6F625A';
const HIDE_FAR = '#4E443F';
const MANE = '#2E231D';

/** A wildebeest, in two walking frames: high shoulders, sloping back, shaggy beard. */
export function wildebeest(pose: 'walk0' | 'walk1'): string {
  const [far, near] = legs(
    { hips: [36, 80, 28, 72], top: 76, ground: 114, width: 6, near: HIDE, far: HIDE_FAR },
    GAIT[pose],
    (x, y) => path(`M${x - 5} ${y - 2}h9l3 6h-12z`, INK, 2),
  );
  const bob = pose === 'walk1' ? -2 : 0;
  const tail = tube('M24 68Q10 72 12 88', 4, HIDE) + path('M10 82q-8 12-4 24q6-2 8-8q4-8 2-16z', MANE, 3);
  const body =
    path('M20 72Q20 60 42 58Q56 54 66 44Q84 36 92 54Q96 74 86 84Q70 92 54 84Q30 90 22 82Z', HIDE) +
    line('M50 62l-3 18M59 58l-3 24M68 55l-2 26', 3, HIDE_FAR) +
    // mane along the neck and withers
    path('M62 48L68 38L73 43L79 33L84 40L92 34L96 48L80 46Z', MANE, 3);
  const head =
    // far horn
    tube('M98 44Q94 30 82 32', 3.5, '#A99678') +
    path('M84 56Q82 44 96 42Q108 40 112 52L120 74Q122 86 110 86Q100 84 98 74Q86 70 84 56Z', HIDE) +
    path('M103 70Q114 66 120 74Q122 86 110 86Q101 84 103 70Z', MANE, 3) +
    oval(114, 77, 2, 2.6, '#8A7A70', 0) +
    path('M88 66Q96 70 101 76L104 92L97 86L95 97L90 85L83 91L83 72Z', MANE, 3) +
    path('M86 48l-12 2q4 9 14 6z', HIDE, 3) +
    tube('M96 44Q98 32 112 36Q118 36 118 28', 4, '#D8C6A2') +
    path('M90 44q6-6 16-3l-4 7z', MANE, 2.5) +
    eye(101, 55, 'open', 1, 3.4);
  return (
    oval(60, 118, 44, 6, '#000" fill-opacity=".18', 0) +
    far + group(`translate(0 ${bob})`, tail + body) + near + group(`translate(0 ${bob})`, head)
  );
}
