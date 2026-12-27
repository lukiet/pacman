# Design and build notes

Snap the Big Five. See `../roadmap.md` for scope. Contracts are in `src/shared/`.

## Ownership
| Folder | Contents |
|---|---|
| `src/shared` | Contracts (lead designer only) |
| `src/core` | Game rules. Pure TypeScript, no Phaser or DOM, tested in `tests/` |
| `src/art`, `src/audio` | Original cartoon art (SVG in code) and synthesised sound |
| `src/ui` | DOM screens, HUD, input, saving |
| `src/scenes`, `src/main.ts` | Phaser rendering that joins the above |
| `legacy/` | The first version, kept for reference. Not built. |

## Rules
- Original game. Maps, art and mechanics are our own. No elements copied from existing games
  (no power-up pellets that turn enemies edible, no ghost-style personalities, no copied mazes).
- No external art, fonts, sounds or network calls. The explorer image is the only bitmap.
- Kid friendly: a charging animal "bowls you over"; nobody is hurt. No hunting.
- Palette: ochre #D9A441, earth #8B4513, savanna green #7A8B3C, dusk orange #E8763A,
  sky #86B6C9, ink #2B1A0E, cream #FFF4DC. Cartoon style with thick ink outlines, to match the explorer.
- Phone first: playable in portrait at 360x640, and on desktop.

## Rules of play (both parts)
- Goal: photograph every target animal before sunset. Trails targets grow by level
  (lion; then +leopard; +elephant; +buffalo; +rhino). Round 90 s, 3 lives, 10 shots of film.
- Closer shots score more. Bonus for the animal facing you, and for resting or charging.
- Animals see in a cone; alertness rises while you are in it, falls when out. At 1 they charge.
- Tall grass hides you (and slows you in the park).
- Each animal differs: lion rests often and sprints in bursts; leopard hides, then appears;
  elephant is slow and large; buffalo charges in straight lines and turns badly;
  rhino is short-sighted but hears movement, so standing still is safe.

## Parks, night and extras
| Feature | Rule | Numbers live in `src/core/config.ts` |
|---|---|---|
| Parks | Savanna first; winning a safari in one unlocks the next (order in `src/ui/store.ts`) | `PARKS` |
| Night | Camera and torch share one cone; animals see less; photo scores are higher | `NIGHT` |
| Fruit | Thrown ahead; the nearest animal to smell it eats it (poor sight, bonus shot) | `FRUIT` |
| Bushes | Block trails and the park until an elephant goes through | |
| River and herd | Mara, Open Park only. Cross at fords; the herd is announced before it runs | `RIVER`, `HERD` |
| Dust | Amboseli. Shortens sight and camera | `DUST` |
| Flamingos | Nakuru. Walking close puts them up and alerts nearby animals | `FLAMINGO` |
| Combo | Consecutive sharp photos of different animals, up to x3; lost on a blurry shot or a hit | `COMBO` |
| Mission | One per round, chosen at random (by the date for the daily) | `MISSIONS` |
| Daily | Everything follows from the UTC date (`src/core/daily.ts`), the same date as the daily board | |

## Saving
One `localStorage` entry, `version: 1`. Fields added later are optional when read, so saves from the first
release keep their album and best scores (`tests/store.test.ts`). The album keeps the best rating and the
best score of each animal separately, because a combo can make a lower rating outscore a cover shot.

## Leaderboard rules
Scores are sent once, when a round ends, and never for daily replays or at speed below 100%.
`MAX_SCORE` in `src/online/boards.ts` must stay above the richest possible round.
