/** Which textures a park uses, in both parts. */
import type { ParkId } from '../shared/types';

export const groundKey = (park: ParkId): string => (park === 'savanna' ? 'ground' : `ground-${park}`);

/** About one tuft in three is the seeding kind, so cover does not look stamped. */
export const grassKey = (x: number, y: number): string => ((x * 7 + y * 3) % 3 === 0 ? 'tall-grass-2' : 'tall-grass');
