# Safari Adventure: Snap the Big Five

A small browser game. You are a wildlife photographer: photograph every target animal before sunset.
The closer the shot, the more it scores and the more likely the animal is to charge.
A charge only bowls you over; nobody gets hurt.

The game has two parts, which share the animals, sounds, photo reveal and album:

- **Part 1: Trails.** Maze paths through the bush. Level 1 has the lion; each level adds the leopard,
  elephant, buffalo and rhino in turn.
- **Part 2: Open Park.** A savanna wider than the screen, with rocks, trees, waterholes and tall grass.
  Winning and choosing "One more safari" adds the next animal.

A round lasts 90 seconds, with 3 lives and 10 shots of film. Best scores and the album are saved in the browser.

## Controls

| Action | Keyboard | Touch |
|---|---|---|
| Move | Arrows or WASD | Trails: d-pad or swipe. Park: thumb stick |
| Take a photo | Space | Big round button |
| Stand still (Trails) | X or Shift | Middle of the d-pad |
| Pause | Esc or P | Pause button |

## Playing it well

- Each animal has a visible cone of sight. It turns from pale to red as the animal notices you.
- Tall grass hides you.
- Brackets show what the camera would capture, and how good the shot would be.
- The leopard sometimes hides up a tree: watch for its tail.
- The rhino sees badly but hears movement. Stand still.

## Run, test and build

Needs Node 24 (see `.nvmrc`).

```sh
nvm use          # or: nvm install 24
npm install
npm run dev      # development server
npm test         # unit tests
npm run build    # type check, then build into dist/
npm run preview  # serve the built game
```

**Host the contents of `dist/`.** It is a static site with relative paths, so it works from a domain
root or a sub-folder. Serve it over HTTP(S); opening `index.html` straight from disk will not work.

## Layout

| Folder | Contents |
|---|---|
| `src/core` | Game rules: pure TypeScript, tested in `tests/` |
| `src/scenes`, `src/main.ts` | Phaser rendering and the game flow |
| `src/ui` | Menus, HUD, input and saving |
| `src/online`, `api` | Optional online leaderboard: client and Vercel function. See `docs/leaderboard.md` |
| `src/art`, `src/audio` | Cartoon art drawn in code and synthesised sound |
| `src/shared` | Types the folders agree on |
| `legacy/` | The first version, kept for reference. Not built |

See `docs/design.md` for the rules of play and `roadmap.md` for what comes next.
