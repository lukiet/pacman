import { ANIMALS, type AnimalId, type PhotoResult, type Rating } from '../shared/types';
import { PHOTO, ANIMAL } from './config';
import { clamp } from './math';

export interface Shot {
  animal: AnimalId;
  distance: number;
  /** Angle between the explorer's facing and the animal, radians. */
  offCentre: number;
  mood: PhotoResult['mood'];
  facingCamera: boolean;
  /** A sharp photo of this animal already exists. */
  repeat: boolean;
}

export function evaluateShot(shot: Shot): PhotoResult {
  const seen = Math.max(0, shot.distance - ANIMAL[shot.animal].size);
  const closeness = clamp((PHOTO.range - seen) / (PHOTO.range - PHOTO.closeDistance), 0, 1);
  const centring = clamp(1 - shot.offCentre / PHOTO.halfAngle, 0, 1);
  const special = shot.mood === 'resting' || shot.mood === 'charging';
  const quality =
    PHOTO.closeWeight * closeness +
    PHOTO.centreWeight * centring +
    (shot.facingCamera ? PHOTO.facingBonus : 0) +
    (special ? PHOTO.moodBonus : 0);

  let rating: Rating = 'good';
  if (closeness < PHOTO.blurryCloseness) rating = 'blurry';
  // A cover needs the animal's face.
  else if (shot.facingCamera && quality >= PHOTO.coverQuality && closeness >= PHOTO.coverCloseness) rating = 'cover';
  else if (quality >= PHOTO.greatQuality) rating = 'great';

  const raw =
    (PHOTO.baseScore + PHOTO.closeScore * closeness + PHOTO.centreScore * centring) *
    (1 + (shot.facingCamera ? PHOTO.facingScoreBonus : 0) + (special ? PHOTO.moodScoreBonus : 0)) *
    PHOTO.ratingScore[rating] *
    (shot.repeat ? PHOTO.repeatFactor : 1);

  return {
    animal: shot.animal,
    rating,
    score: Math.round(raw / 10) * 10,
    distance: shot.distance,
    mood: shot.mood,
    facingCamera: shot.facingCamera,
  };
}

/** Animals that must be photographed on a level (also the animals that appear). */
export function targetsForLevel(level: number): AnimalId[] {
  return ANIMALS.slice(0, clamp(Math.floor(level) || 1, 1, ANIMALS.length));
}

/** Animals with at least one photo that is not blurry. */
export function photographed(photos: readonly PhotoResult[]): AnimalId[] {
  return ANIMALS.filter((id) => photos.some((p) => p.animal === id && p.rating !== 'blurry'));
}
