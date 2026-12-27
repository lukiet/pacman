import type { Pose } from '../../shared/services';
import type { AnimalId } from '../../shared/types';
import { group, svg } from '../draw';
import { buffalo } from './buffalo';
import { elephant } from './elephant';
import { leopard } from './leopard';
import { lion } from './lion';
import { rhino } from './rhino';

const DRAW: Record<AnimalId, (pose: Pose) => string> = { lion, leopard, elephant, buffalo, rhino };

/** Nudges each drawing so trunks, horns and tails stay inside the square. */
const FIT: Record<AnimalId, string> = {
  lion: '',
  leopard: '',
  elephant: 'translate(1 4) scale(.96)',
  buffalo: '',
  rhino: '',
};

export const animalSvg = (id: AnimalId, pose: Pose): string => svg(128, group(FIT[id], DRAW[id](pose)));
