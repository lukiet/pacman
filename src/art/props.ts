/** Smaller things: cover, the hidden leopard, fruit, dust and the night torch. */
import { line, oval, path, tube } from './draw';

const blade = (x: number, h: number, lean: number, fill: string): string =>
  path(`M${x - 4} 60Q${x - 4} ${60 - h * 0.6} ${x + lean} ${60 - h}Q${x + 3} ${60 - h * 0.5} ${x + 4} 60Z`, fill, 2.5);

const seedHead = (x: number, y: number, lean: number): string =>
  line(`M${x - lean} 60Q${x - lean * 0.6} ${y + 18} ${x} ${y + 6}`, 2, '#66762F') +
  oval(x, y, 3, 8, '#D9B45A', 2, lean * 3);

/** A thinner, seeding tuft to mix with 'tall-grass' so cover does not look stamped. */
export const tallGrass2 = (): string =>
  seedHead(14, 14, -5) + seedHead(46, 10, 4) +
  blade(10, 30, -7, '#7A8B3C') + blade(22, 44, 5, '#66762F') + blade(32, 30, -6, '#8FA046') +
  blade(40, 40, -3, '#66762F') + blade(54, 46, 5, '#7A8B3C') + blade(27, 24, 6, '#97A84C') +
  seedHead(31, 22, 2) + blade(47, 26, 7, '#97A84C') + blade(16, 22, 3, '#8FA046') +
  path('M4 61q9-11 17-3q6-6 12-1q9-9 16 1q6-7 11 3z', '#66762F', 2.5);

/** A low, leafy tree rooted in the ground, thick enough to hide a leopard in. */
export const leopardTree = (): string =>
  oval(64, 118, 40, 7, '#000" fill-opacity=".18', 0) +
  path('M52 120q6-6 6-18l-2-28L36 60l6-6l20 12l2-18h9l-1 20l20-16l6 7l-24 22q-2 24 6 39l-9-4l-5 5l-5-5z', '#8B4513') +
  line('M64 84q2 10-1 22', 2.5, '#5E3717') +
  path('M10 58Q0 40 22 32Q22 12 46 16Q62 2 80 14Q106 10 108 32Q128 40 118 60Q112 74 94 68Q80 80 64 70Q48 80 34 68Q16 74 10 58Z', '#55652A') +
  path('M22 46Q18 28 40 27Q50 10 68 18Q92 12 96 34Q112 40 104 54Q90 50 82 58Q68 48 56 58Q42 48 22 46Z', '#7A8B3C', 0) +
  path('M34 32Q46 18 64 23Q80 18 88 30Q72 28 64 36Q52 28 34 32Z', '#97A84C', 0) +
  line('M22 58q7 5 14 0M52 64q7 5 14 0M88 58q7 5 14 0M70 42q6 4 12 0M36 40q6 4 12 0', 2.5, '#3F4D1C') +
  // tufts round the roots, so it never looks as though it floats
  path('M34 120q3-14 11-6q5-9 10 6zM74 120q4-13 11-6q6-8 10 6z', '#7A8B3C', 2.5);

/** The leopard's tail on its own, hanging from the top centre so it can swing from there. */
export const leopardTail = (): string =>
  tube('M32 4C32 22 20 30 24 44C28 57 44 56 45 44', 8, '#F6C64B') +
  [[30, 18], [24, 32], [25, 45], [34, 53]].map(([x, y]) => oval(x!, y!, 3, 3, '#3A2210', 0)).join('') +
  oval(45, 43, 5, 6, '#3A2210', 2);

const splinter = (d: string): string => path(d, '#E9C58A', 2.5);
const leaf = (x: number, y: number, rot: number, fill = '#66762F'): string => oval(x, y, 9, 4.5, fill, 2.5, rot);

/** What is left of a bush after an elephant: flattened leaves and snapped stems. */
export const stump = (): string =>
  oval(64, 108, 56, 13, '#000" fill-opacity=".18', 0) +
  path('M12 108Q6 98 24 96Q30 86 48 94Q64 84 80 94Q102 86 106 98Q124 100 116 110Q104 118 84 114Q64 122 44 114Q18 118 12 108Z', '#66762F') +
  path('M28 102q14-10 30-2q18-10 36 0q-16 6-32 4q-18 6-34-2z', '#8FA046', 0) +
  tube('M56 104L28 92', 5, '#8B4513') + tube('M70 102L104 96', 5, '#8B4513') + tube('M62 104L78 118', 4, '#8B4513') +
  path('M50 106L52 88L57 94L61 80L65 92L72 84L74 106Q62 112 50 106Z', '#8B4513', 3) +
  splinter('M52 89L57 94L61 80L65 92L72 84L68 97L60 95L55 99Z') +
  leaf(24, 90, -30) + leaf(38, 112, 15, '#8FA046') + leaf(100, 110, -18) + leaf(108, 90, 35, '#8FA046') + leaf(90, 82, -40) +
  [[30, 108], [92, 102]].map(([x, y]) => oval(x!, y!, 4, 3, '#E8763A', 2)).join('');

/** A ripe mango. */
export const fruit = (): string =>
  path('M32 14C48 10 60 24 57 39C54 54 40 60 28 57C13 54 5 40 11 28C16 18 23 16 32 14Z', '#F2A12E') +
  path('M55 30C59 46 46 58 31 56C43 50 50 42 48 26Z', '#D9472B', 0) +
  oval(22, 29, 6, 9, '#FFD873', 0, 35) +
  line('M32 14q-1-6 3-10', 4) +
  path('M35 10q10-10 22-4q-9 12-22 4z', '#7A8B3C', 3);

/** A soft cloud of blown dust. Scale, spin and drift several of these to make a storm. */
export const dustPuff = (): string => {
  const soft = (x: number, y: number, r: number, color: string, alpha: number): string =>
    `<radialGradient id="d${x}-${y}"><stop offset="0" stop-color="${color}" stop-opacity="${alpha}"/>` +
    `<stop offset=".6" stop-color="${color}" stop-opacity="${alpha * 0.7}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/>` +
    `</radialGradient><circle cx="${x}" cy="${y}" r="${r}" fill="url(#d${x}-${y})"/>`;
  return (
    soft(46, 74, 42, '#D2AD72', 0.85) + soft(82, 66, 44, '#E3C48C', 0.85) + soft(64, 48, 34, '#EDD5A4', 0.8) +
    soft(96, 84, 30, '#C79F66', 0.7) + soft(30, 56, 26, '#E3C48C', 0.7) +
    line('M30 76q16-12 34-2q10 4 6-6M62 56q18-10 34 2M46 92q20 8 40-2', 3, '#FFF4DC" stroke-opacity=".55')
  );
};

/** Night with a round pool of light in the middle. The edges are 90% night. */
export const torch = (): string =>
  '<radialGradient id="torch" cx="128" cy="128" r="128" gradientUnits="userSpaceOnUse">' +
  '<stop offset="0" stop-color="#FFE9A8" stop-opacity=".10"/><stop offset=".42" stop-color="#FFE9A8" stop-opacity=".06"/>' +
  '<stop offset=".62" stop-color="#0B1030" stop-opacity=".45"/><stop offset=".86" stop-color="#0B1030" stop-opacity=".9"/>' +
  '<stop offset="1" stop-color="#0B1030" stop-opacity=".9"/></radialGradient>' +
  '<rect width="256" height="256" fill="url(#torch)"/>';
