import type { AnimalId, ParkId, PhotoResult, Rating } from '../shared/types';
import type { Pose } from '../shared/services';

/** facts are unlocked by any photo, a great one and a cover shot, in that order. */
export const ANIMAL_INFO: Record<AnimalId, { name: string; swahili: string; facts: readonly [string, string, string] }> = {
  lion: {
    name: 'Lion', swahili: 'Simba', facts: [
      'Lions are unusual among cats: they live in family groups called prides.',
      'Lionesses do most of the hunting, often working as a team.',
      "A lion's roar can carry for several kilometres.",
    ],
  },
  leopard: {
    name: 'Leopard', swahili: 'Chui', facts: [
      'Leopards often drag their food up a tree, away from lions and hyenas.',
      'A leopard’s spots are called rosettes, and no two leopards have the same pattern.',
      'Leopards mostly live alone and do much of their hunting at night.',
    ],
  },
  elephant: {
    name: 'Elephant', swahili: 'Tembo', facts: [
      "An elephant's trunk has no bones: it is all muscle.",
      'African elephants flap their big ears to help them cool down.',
      'Elephants rumble to each other in voices too low for people to hear.',
    ],
  },
  buffalo: {
    name: 'Buffalo', swahili: 'Nyati', facts: [
      'African buffalo can gather in herds of hundreds.',
      'Both male and female African buffalo have horns.',
      'Birds called oxpeckers ride on buffalo and pick off ticks.',
    ],
  },
  rhino: {
    name: 'Rhino', swahili: 'Kifaru', facts: [
      "A rhino's horn is made of keratin, like your fingernails.",
      'Rhinos see poorly, but their hearing and sense of smell are sharp.',
      'Black rhinos have a pointed lip for plucking leaves; white rhinos have a wide one for grazing.',
    ],
  },
};

/** How many of an animal's facts its best rating has unlocked. */
export const factsUnlocked = (rating: Rating | undefined): number =>
  rating === undefined ? 0 : rating === 'cover' ? 3 : rating === 'great' ? 2 : 1;

export const PARK_TWIST: Record<ParkId, string> = {
  savanna: 'The classic park.',
  mara: 'Cross the river at the stepping stones, and dodge the wildebeest herd.',
  amboseli: 'Dust storms hide you, and shorten your camera’s reach.',
  tsavo: 'Thick bush, and an elephant that flattens it.',
  nakuru: 'Walk too near the flamingos and they warn everyone.',
};

/** Parts of a twist that only happen in the open park. */
export const TRAILS_TWIST: Partial<Record<ParkId, string>> = {
  mara: 'Long grass country. The river and herd are in the Open Park.',
};

export const RATING_LABEL: Record<Rating, string> = {
  blurry: 'Blurry', good: 'Good', great: 'Great', cover: 'Cover shot!',
};

/** Swahili callouts, with the English meaning so players pick them up. */
export const CALLOUT: Record<Rating, { word: string; meaning: string }> = {
  blurry: { word: 'Pole sana!', meaning: 'So sorry!' },
  good: { word: 'Vizuri!', meaning: 'Nicely done!' },
  great: { word: 'Safi sana!', meaning: 'Really great!' },
  cover: { word: 'Hodari!', meaning: 'Brilliant, expert work!' },
};

export const photoPose = (p: PhotoResult): Pose =>
  p.mood === 'resting' ? 'rest' : p.mood === 'charging' ? 'charge' : 'walk0';

export const bestPhoto = (photos: readonly PhotoResult[]): PhotoResult | null =>
  photos.reduce<PhotoResult | null>((best, p) => (!best || p.score > best.score ? p : best), null);
