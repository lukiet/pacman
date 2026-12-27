/**
 * The only names allowed on the leaderboard: "<Adjective> <Animal> <10-99>".
 * Shared by the game and the server, so players never type anything and no personal
 * data can be submitted. Removing a word rejects names already saved in browsers.
 */
export const NICKNAME_ADJECTIVES: readonly string[] = [
  'Swift', 'Brave', 'Clever', 'Gentle', 'Happy', 'Jolly', 'Lucky', 'Mighty',
  'Nimble', 'Quiet', 'Sunny', 'Speedy', 'Kind', 'Bright', 'Calm', 'Cheerful',
  'Daring', 'Eager', 'Friendly', 'Golden', 'Merry', 'Noble', 'Patient', 'Playful',
  'Proud', 'Sharp', 'Silver', 'Smiling', 'Sneaky', 'Steady', 'Wise', 'Zippy',
];

export const NICKNAME_ANIMALS: readonly string[] = [
  'Gazelle', 'Lion', 'Leopard', 'Elephant', 'Buffalo', 'Rhino', 'Giraffe', 'Zebra',
  'Cheetah', 'Meerkat', 'Hippo', 'Ostrich', 'Flamingo', 'Impala', 'Kudu', 'Oryx',
  'Warthog', 'Mongoose', 'Hornbill', 'Tortoise', 'Gecko', 'Eagle', 'Heron', 'Jackal',
  'Serval', 'Caracal', 'Aardvark', 'Pangolin', 'Dikdik', 'Eland', 'Weaver', 'Otter',
];

/** A new random nickname, e.g. "Swift Gazelle 42". `random` returns 0 <= n < 1. */
export function generateNickname(random: () => number = Math.random): string {
  const pick = (words: readonly string[]) => words[Math.floor(random() * words.length)];
  return `${pick(NICKNAME_ADJECTIVES)} ${pick(NICKNAME_ANIMALS)} ${10 + Math.floor(random() * 90)}`;
}

export function isNickname(name: unknown): name is string {
  if (typeof name !== 'string') return false;
  const [adjective, animal, number, ...rest] = name.split(' ');
  return (
    rest.length === 0 &&
    NICKNAME_ADJECTIVES.includes(adjective) &&
    NICKNAME_ANIMALS.includes(animal) &&
    /^[1-9][0-9]$/.test(number ?? '')
  );
}
