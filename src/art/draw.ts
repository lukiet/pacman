/** Tiny SVG helpers shared by the animal and scenery drawings. Output must stay ASCII. */

export const INK = '#2B1A0E';
export const CREAM = '#FFF4DC';
export const LINE = 4;

const stroke = (width: number): string =>
  `stroke="${INK}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"`;

export const path = (d: string, fill: string, width = LINE): string =>
  `<path d="${d}" fill="${fill}" ${width ? stroke(width) : ''}/>`;

/** Unfilled stroke, for creases, mouths and whiskers. */
export const line = (d: string, width = 2.5, color = INK): string =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;

export const oval = (cx: number, cy: number, rx: number, ry: number, fill: string, width = LINE, rot = 0): string =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" ${width ? stroke(width) : ''}` +
  `${rot ? ` transform="rotate(${rot} ${cx} ${cy})"` : ''}/>`;

/** A rounded, outlined limb, trunk or tail following an open path. */
export const tube = (d: string, width: number, color: string): string =>
  line(d, width + LINE * 2 - 1, INK) + line(d, width, color);

export const group = (transform: string, body: string): string => `<g transform="${transform}">${body}</g>`;

export const svg = (size: number, body: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${body}</svg>`;

/** Repeats a shape across all neighbouring tiles so anything crossing an edge wraps around. */
export function wrap(size: number, body: string): string {
  let out = '';
  for (const x of [-size, 0, size]) {
    for (const y of [-size, 0, size]) out += `<g transform="translate(${x} ${y})">${body}</g>`;
  }
  return out;
}
