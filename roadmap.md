# Safari Adventure Roadmap

## Where the game is today

A single-screen maze chase: an explorer collects dots while a leopard, lion, elephant and buffalo wander a fixed map. It has score, three lives, keyboard and touch controls, and a safari theme.

What holds it back:

- **It plays like a reskinned arcade tutorial.** The file names, variables and leftover images still say Pac-Man and ghost, and the safari theme changes only how things look, not how they play.
- **Controls feel stiff.** Turns are easy to miss.
- **Nothing builds.** No sound, no animation, no difficulty curve, no reason to play a second round.
- **The animals are hard to see.** Wide photos are squeezed into 32×32 squares.

## The hook: "Snap the Big Five"

You are a wildlife photographer, not a dot collector. You already have four of the Big Five (the rhino is the missing one).

**The core loop:** get close enough to an animal to photograph it, then escape before it charges. The closer the shot, the more points and the greater the danger. Fill your photo album before sunset.

That one idea gives the game its own identity, a risk-and-reward choice every few seconds, and a reason to come back (the album).

Items are sized **S** (small), **M** (medium) or **L** (large).

The game comes in two parts, sharing the explorer, animals, sounds, photo reveal and album:

- **Part 1: Trails.** Photograph animals along maze trails. Build and release this first.
- **Part 2: Open Park.** Photograph animals in the open savanna.

# Part 1: Trails

## Phase 0: Fix what is broken

| Item | Detail | Size |
|---|---|---|
| Queue the next turn | A turn pressed slightly early is lost. Remember it and apply it at the next opening. | S |
| React on key press | Input is read on `keyup`, which adds lag. Use `keydown`. | S |
| Stop the tap speed boost | Each accepted direction press also moves the player 8 px. | S |
| Standard keys | Controls are W, A, **Z**, **S** (S moves right). Use WASD plus arrows, and stop arrows scrolling the page. | S |
| Missing wall image | `images/wall2.png` is requested but does not exist. | S |
| Smooth game loop | Replace `setTimeout` with `requestAnimationFrame` and time-based movement. | M |
| Animal movement | Animals can get two steps in one tick and pick blocked directions at random. Choose only from open paths. | S |
| Safe restart | Any key restarts instantly after game over. Add a Play Again button. | S |
| Sharp text | `"24px bold sans-serif"` is invalid CSS font order, so the size and weight are ignored. Use `"bold 24px sans-serif"`. | S |

## Phase 1: Make it feel good

| Item | Detail | Size |
|---|---|---|
| Readable sprites | Crop the padding, keep proportions, draw animals larger than one tile. | S |
| Face the direction of travel | Flip sprites left and right. Draw real up and down views (the two files are currently identical). | M |
| Walk animation | A few frames, or a simple bob and squash. | M |
| Sound | Footsteps, camera shutter, a distinct call per animal as it nears, savanna ambience, mute button. | M |
| Juice | Camera flash, floating "+500", screen shake on a charge, dust trails. | M |
| Savanna map art | Grass, acacia trees, rocks and water instead of brown squares. | M |
| Clean background | The current one has explorer figures baked into it that compete with the game. | S |
| HUD | Score, lives, level and album above the board, not drawn over the maze. | S |
| Screens | Title, how to play, pause (and auto-pause when the tab is hidden), level complete, game over. | M |

## Phase 2: Build the hook

| Item | Detail | Size |
|---|---|---|
| Photo mechanic | A shutter button. Score depends on distance and on catching the animal facing you. | M |
| Alert meter | Each animal has a visible cone of sight. Stay in it too long and it charges. | L |
| Lion | Rests often, then sprints in short bursts. A sleeping lion is a bonus shot. | M |
| Leopard | Hides in trees and drops into a path. Watch for the tail. | M |
| Elephant | Slow, but knocks down bushes and opens or blocks paths. | M |
| Buffalo | Charges in straight lines and cannot turn quickly. | M |
| Rhino | The rare fifth animal. Short-sighted but hearing well: stand still to survive. | M |
| Tall grass | Hides you, but slows you down. | M |
| Throwable fruit | Distracts one animal. Limited supply. | S |
| Photo album | Saves your best shot of each animal with a star rating. | M |

## Phase 3: Keep them coming back

| Item | Detail | Size |
|---|---|---|
| New parks | Original maps inspired by Maasai Mara, Amboseli, Tsavo and Lake Nakuru, each with one twist (river crossing, dust storm, flamingo flock). | L |
| Sunset timer | The sky darkens through the level. Night levels use a torch. | M |
| Difficulty curve | Faster and more alert animals, gentle first level. | S |
| Combos | Chain shots of different animals for multipliers. | S |
| Missions | "Photograph the lion while it yawns", "finish without being spotted". | M |
| High score | Save best score and album in `localStorage`. | S |
| Daily safari | Same seeded map and animal behaviour for everyone each day. | M |
| Share card | An image of your best photo and score to post to friends. | M |
| Field journal | One real animal fact unlocked per photo. | S |
| Swahili callouts | "Twende!", "Hodari!", "Pole sana!" for character. | S |

## Phase 4: Ship it

| Item | Detail | Size |
|---|---|---|
| Phone controls | Swipe to move, a large shutter button, board that fits without scrolling. | M |
| Installable and offline | Web app manifest and service worker. | M |
| Lighter images | Resize sprites to their display size and use WebP (about 2.5 MB of images now). | S |
| Code cleanup | Rename `pacman.*` and ghost identifiers, split into modules, remove unused cherry and scared-ghost images and debug logs. | M |
| Accessibility | Reduced-motion option, warnings that do not rely on colour or sound alone, adjustable speed. | S |
| Image rights | Confirm you may use each animal photo and the background before publishing. | S |
| Online leaderboard | Only after the game is fun offline; needs a server and anti-cheat checks. | L |

## Suggested order

1. **Phase 0**, so it stops fighting the player.
2. **Readable sprites, sound and camera flash**, the biggest change in feel for the least work.
3. **Photo mechanic with one animal (the lion).** Playtest it before building the other four: if it is not fun with one, adjust the idea first.
4. **Remaining animals, album and high score.**
5. **New parks, daily safari and sharing.**

## How to tell it is working

Watch a few people play without explaining anything:

- Do they understand the goal within 30 seconds?
- Do they press Play Again without being asked?
- Do they talk about a particular animal or shot afterwards?

# Part 2: Open Park

## Direction update: open savanna and the photo reveal

These additions form Part 2. The photo reveal and cartoon animals are built once and used in both parts.

### Open savanna instead of a maze

Sneaking up on animals in tight corridors still feels like a maze chase. An open park suits photography better.

| Item | Detail | Size |
|---|---|---|
| Open map | Free movement across a park that is wider than the screen, with a camera that follows the explorer. | L |
| Cover | Tall grass, rocks, bushes and trees that break an animal's line of sight. | M |
| Waterholes | Animals gather here, giving better shots and more danger. | M |
| Touch joystick | Free movement needs a thumb stick in place of four arrow buttons. | M |
| Animal wandering | Animals roam, rest and drink instead of following corridors. | L |

### The photo reveal

The game's signature moment: press the shutter, the action freezes, and the photo you took appears.

| Item | Detail | Size |
|---|---|---|
| Freeze and frame | A shutter click, a flash, then the captured shot in a print-style frame. | M |
| Rating | "Blurry", "Good", "Great" or "Cover shot!", based on distance, framing and what the animal was doing. | M |
| Magazine cover | Your best shot of a round becomes a cover you can save and share. | M |

### Short rounds

| Item | Detail | Size |
|---|---|---|
| 90-second safari | Each round starts in daylight and ends at sunset. | S |
| Results screen | Photos taken, best shot, score and a one-press "One more safari". | M |

### One art style

The explorer is a cartoon and the animals are real photos. Redraw the animals, including the rhino, as cartoons in the explorer's style. Add soft shadows, layered grass and a changing sky for depth.

| Item | Detail | Size |
|---|---|---|
| Cartoon animals | Lion first, then leopard, elephant, buffalo and rhino. Each needs walking, resting and charging poses. | L |
| Depth effects | Shadows, grass that passes in front of characters, sunset colours. | M |

### 2D or 3D

**Stay in 2D for now.** The game is currently 2D, drawn on an HTML canvas. A 3D photo safari viewed through the camera could be great, but it means rebuilding with something like Three.js, making animated 3D animals, and accepting weaker performance on cheap phones. Revisit once the 2D version has proved fun.

### First playable version

Build only this before anything else:

- One open park
- The explorer, with free movement
- The lion (cartoon), with resting, watching and charging
- Tall grass to hide in
- The shutter and photo reveal
- A 90-second round
- Shutter, lion and ambience sounds

From Phase 0, the loop, key-press and key-binding fixes still apply. The turn queue, tap speed boost and corridor movement fixes matter only if the maze stays.

**Go on when** players take a second round without being asked.

# Build status

Added 27 December 2026. The plan above is left as written; this records what the game now does.

**Built**

- Phase 0 and 1: the Pac-Man version was replaced (it is kept in `legacy/`), with new cartoon art, sound,
  screens and HUD.
- Photo mechanic, alert cones, all five animals, tall grass, throwable fruit, photo album.
- Parks inspired by Maasai Mara (river crossing and herd, Open Park only), Amboseli (dust storm), Tsavo
  (bush and elephant) and Lake Nakuru (flamingos), with unlocking.
- Sunset timer, night with a torch, difficulty curve, combos, missions, high score, daily safari,
  share card (magazine cover), field journal.
- Part 2: open map, cover, waterholes, touch joystick, wandering animals, freeze-and-frame photo reveal,
  ratings, magazine cover, 90-second rounds.
- Phone controls, adjustable speed, reduced motion, warnings shown with shapes and words.
- Online leaderboard with generated nicknames (needs a database switched on: `docs/leaderboard.md`).

**Partly built**

- Swahili callouts: the existing ones only.

**Not built**

- Installable and offline (web app manifest and service worker).
- Anti-cheat for the leaderboard: scores can be faked.
