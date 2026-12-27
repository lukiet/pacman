import type { AnimalId, PhotoResult, Rating } from '../shared/types';
import type { Pose } from '../shared/services';

export const ANIMAL_INFO: Record<AnimalId, { name: string; swahili: string; fact: string }> = {
  lion: { name: 'Lion', swahili: 'Simba', fact: 'Lions are unusual among cats: they live in family groups called prides.' },
  leopard: { name: 'Leopard', swahili: 'Chui', fact: 'Leopards often drag their food up a tree, away from lions and hyenas.' },
  elephant: { name: 'Elephant', swahili: 'Tembo', fact: "An elephant's trunk has no bones: it is all muscle." },
  buffalo: { name: 'Buffalo', swahili: 'Nyati', fact: 'African buffalo can gather in herds of hundreds.' },
  rhino: { name: 'Rhino', swahili: 'Kifaru', fact: "A rhino's horn is made of keratin, like your fingernails." },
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
