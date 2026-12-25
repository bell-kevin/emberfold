# Emberfold

[Play Emberfold](https://bell-kevin.github.io/emberfold/) · [Report a bug](https://github.com/bell-kevin/emberfold/issues)

Emberfold is an original 3D action adventure that runs in the browser on phones, tablets and computers. There is nothing to install and no account to make.

The Gloam, a creeping dusk, has swallowed the three beacons of Emberfold Valley. You play Pell, the village lamplighter. Explore the valley, find the three sanctums, solve their puzzles, beat the warden at the heart of each, and light the beacons again.

## What's in it

- **Emberfold Valley:** a river valley with a village, woods, a canyon and a ridge, which changes from day to night as you play. The lamp keeper in the village refills your glow and gives hints.
- **Three sanctums**, each with locked doors, a key, a Warden Seal for the great door, a Chart that maps every room and a Lodestone that marks the chests and the warden:
  - **Rootdeep Sanctum** in the west woods, where you find the **Gale Lantern**. Its gusts push blocks from afar, turn wind wheels and knock foes off balance.
  - **Cinder Sanctum** past the east canyon, where you find the **Ember Sling**. Its embers light braziers and strike crystals from across lava.
  - **Gloam Spire** to the north, which opens once two beacons burn and asks for both tools.
- **Puzzles:** blocks to push onto pressure plates, crystals that swap red and blue pillars, braziers to light, wind wheels to turn, rooms whose gates open once every foe is beaten, and bridges that rise from water and lava.
- **Combat:** a sword, a dodge roll you cannot be hurt in, and focus, which keeps you facing a foe so you can circle and strike. Four kinds of foe, including the shielded thornback.
- **Three wardens**, each with a weak point that one of your tools can open up: the Bramblewarden, the Kilnback and the Gloam itself.
- **A map** for each area, a pause menu with sound, music and camera settings, and an ending.

On a phone, the game goes full screen when you start or resume it, or when you turn the phone sideways and tap, and it stays full screen when you turn the phone. The pause menu also has a full screen button. iPhone Safari doesn't allow full screen for web pages, so on an iPhone add the game to your Home Screen from the Share menu to play without Safari's bars.

Everything you see and hear is made by the game's own code from simple shapes and generated sound. It saves by itself in your browser's local storage, on this device only.

## Controls

| Action | Touch | Keyboard and mouse | Gamepad |
| --- | --- | --- | --- |
| Move | Drag on the left half | W A S D | Left stick or D-pad |
| Look around | Drag on the right half | Click the game, then move the mouse; or Z and C, or the arrow keys | Right stick |
| Attack, talk, open | Sword button | Left click, J or Enter | A |
| Roll | Roll button | Space, Shift or K | B |
| Use tool | Tool button | E, I or middle click | X |
| Switch tool | Arrows button | Q | Y |
| Focus on a foe | Target button | Right click, F, L or Tab | A bumper or trigger |
| Map | Map button | M | Back or View |
| Pause | Pause button | Esc or P | Start or Menu |

## Running it yourself

You need Node.js 22 or later.

```sh
npm ci
npm run dev
```

Then open the address Vite prints. Other scripts:

- `npm test` runs the game tests with Node's built-in test runner.
- `npm run lint` and `npm run typecheck` check the code.
- `npm run build` makes the production site in `dist/`.

## How it's built

- `src/game` holds the rules, with no drawing or sound, so the tests can play the game directly. The areas are text maps in `src/game/areas`, one character per cell.
- `src/render` draws the game with [three.js](https://threejs.org/) (MIT licence), using low-poly shapes and instancing so it runs smoothly on mid-range phones.
- `src/audio` makes the sound effects and music with the Web Audio API.
- `src/input` gathers keyboard, mouse, gamepad and touch input.
- `src/ui` is the React interface: title, controls, map, pause and ending screens.

The tests check every map, play through combat, puzzles and all three warden fights, and include a paper playthrough that shows the whole game can be finished.

Every push to `main` is built and published to GitHub Pages by `.github/workflows/deploy.yml`.

## Licence

Emberfold is free software under the [GNU Affero General Public License v3.0 or later](LICENSE).
