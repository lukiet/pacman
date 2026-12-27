/**
 * The only place the UI touches src/art.
 * INTEGRATION: replace everything below this comment with
 *   export { svgDataUrl } from '../art';
 */
import type { AnimalId } from '../shared/types';
import type { Pose } from '../shared/services';

const TINT: Record<AnimalId, string> = {
  lion: '#D9A441', leopard: '#E8B65A', elephant: '#9A9A96', buffalo: '#5A4636', rhino: '#8A8578',
};

export function svgDataUrl(animal: AnimalId, pose: Pose): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="100" viewBox="0 0 120 100">` +
    `<g stroke="#2B1A0E" stroke-width="4" fill="${TINT[animal]}">` +
    `<ellipse cx="52" cy="${pose === 'rest' ? 70 : 58}" rx="40" ry="24"/><circle cx="90" cy="42" r="22"/></g>` +
    `<circle cx="97" cy="37" r="3.5" fill="#2B1A0E"/>` +
    `<text x="50" y="68" font-family="sans-serif" font-size="24" text-anchor="middle" fill="#FFF4DC">${animal.slice(0, 2)}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
