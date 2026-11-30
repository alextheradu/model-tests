# ECHO PROTOCOL

A first-person sci-fi survival shooter that runs entirely in the browser. You wake from cryosleep aboard Meridian Station, whose controlling intelligence, ECHO, has turned on the crew. Restore power, fight through four procedurally generated decks, destroy the core and reach an escape pod before the station breaks up.

Everything is generated at runtime: station layouts, 3D models, PBR textures, lighting, sound effects and music. The game loads no image, model or audio assets.

![Main menu](docs/menu.jpg)

| | |
| --- | --- |
| ![Powered corridor](docs/corridor.jpg) | ![Combat](docs/combat.jpg) |
| ![Observation deck](docs/observation.jpg) | ![Reactor online](docs/reactor.jpg) |

![ECHO core](docs/boss.jpg)

## Run it

```bash
npm start
```

Then open http://localhost:3000 (`PORT=8080 npm start` or `node server.js 8080` picks another port). Any static file server works too (for example `python3 -m http.server`); there is no build step and no dependency to install, because Three.js is vendored under `vendor/three`.

A browser with WebGL2 is required. Chrome, Edge and Firefox on a machine with a discrete or recent integrated GPU are the target.

## Deploy

The folder is self-contained, so point a platform at `mythos-game-1/` and it runs.

**Dokploy**

1. Create an Application and pick the GitHub repo and branch.
2. Set **Build Path** to `/mythos-game-1`.
3. Set **Build Type** to `Dockerfile`, with Docker File `Dockerfile`. Leave the context path empty.
4. Add a domain with container port **3000**.

Nixpacks and Railpack also work without changes: they detect `package.json`, run `npm start`, and the server listens on 3000 unless `PORT` says otherwise. The Static build type works too, since the site is plain files.

**Docker**

```bash
docker build -t echo-protocol .
```

```bash
docker run --rm -p 3000:3000 echo-protocol
```

The image runs as a non-root user, serves only the site files (`index.html`, `src/`, `styles/`, `vendor/`, `docs/`), gzips text assets and answers `GET /healthz` for health checks. Saves live in the player's browser, so the container is stateless and needs no volume.

## Controls

| Input | Action |
| --- | --- |
| W A S D / mouse | Move / look |
| Shift | Sprint (drains stamina, loud) |
| C (hold) | Crouch (silent, harder to spot, required for crawlways) |
| Space | Jump |
| Left mouse | Fire (hold to charge the railgun) |
| R | Reload |
| 1 to 4, mouse wheel | Switch weapon |
| E | Interact |
| Q | Use medkit |
| F | Flashlight (makes you easier to see) |
| M | Station map (drag to pan, wheel to zoom); `-` / `=` zoom the minimap |
| Tab | Inventory |
| Esc | Pause, settings, save |

## The game

| Deck | Objective |
| --- | --- |
| 04 Habitat Ring | The deck is dark. Find two power cells, load the auxiliary generator and solve the power-routing puzzle to bring the grid and the lift online. |
| 03 Research Labs | Find the blue keycard, reach Security Control and break the lockdown with a waveform-matching override. The armory keypad code is split across two lab terminals. |
| 02 Reactor Core | Prime three coolant pumps under ambush, then run the ignition calibration to relight the reactor. |
| 01 Command Spire | Fight ECHO in three phases: destroy the relay nodes shielding it, survive the cutting beam, then the shockwaves. When it dies the station starts to fall and you have 150 seconds to reach the pods. |

- **Weapons.** Arc sidearm (semi-auto), Breacher-12 (pellet spread, shell-by-shell reload), AR-9 Vector (full auto with bloom), Lance railgun (charged, pierces everything in line). Each has its own recoil, spread, damage falloff and reload animation.
- **Robots.** Scuttlers rush and lunge, sentry drones orbit and fire bursts, enforcers plant and suppress. They patrol, see with a cone that shrinks in darkness and when you crouch, hear footsteps, gunfire and explosions, investigate noises, remember your last known position, search when they lose you, call nearby units and open doors. Glowing optics are weak points.
- **Resources.** Health and medkits, a regenerating shield, stamina, four ammo types, keycards and scrap. Fabricators convert scrap into ammo, medkits and permanent upgrades.
- **Difficulty** rises by deck (tougher mixes, more health and damage), by reinforcement waves when objectives complete, and by hunters ECHO sends as you clear a deck.
- **Saving.** Checkpoints are written to `localStorage` on arriving at a deck and at each objective milestone, and you can save manually from the pause menu. Continue from the main menu restores inventory, opened doors, destroyed robots, collected items and explored map.
- **Seeds.** Enter a seed on the main menu to replay a specific station.

## How it works

```
src/
  main.js, game.js       bootstrap, renderer, state machine, main loop, save/load
  objectives.js          per-deck mission scripts and the pressure "director"
  cinematics.js          menu backdrop and the extraction ending
  core/                  config tables, seeded RNG, input, settings, save storage
  world/
    generator.js         rooms + A*-carved corridors + crawlways on a tile grid
    populate.js          furnishing, loot, enemies, objectives (reachability-checked)
    builder.js           walls, windows, door frames, fixtures -> batched geometry
    geokit.js            modelling DSL and the geometry batcher
    props.js             procedural prop library
    textures.js          procedural PBR textures, sign atlas, animated screens
    lightgrid.js         flood-filled irradiance grid (baked "GI")
    materials.js         shader patch that samples the light grid
    nav.js               nav grid, A* with clearance, string pulling, line of sight
    world.js             assembly, collision queries, raycasts
    interactables.js     doors, terminals, generator, pumps, lifts, reactor, pods
    space.js             planet, rings, stars, nebula, derelict ships, hull
  entities/              player, weapons, enemies, boss, projectiles, pickups
  fx/                    particles, tracers, decals, light pool, post-processing
  audio/audio.js         synthesized effects, positional audio, ambience, score
  ui/                    HUD, fog-of-war map, menus, terminal minigames
```

A few design notes for the curious:

- **Guaranteed navigability.** Rooms are joined along a minimum spanning tree with extra loop edges, so the trunk is connected by construction. Rooms that get locked are leaves with exactly one entrance, and their keys are only ever placed in the trunk. A flood fill re-validates every layout and the generator retries with a derived seed if anything fails. During furnishing, each solid prop is kept only if every entrance and interactable in the room is still mutually reachable.
- **Lighting.** A forward renderer cannot afford dozens of real lights, so static lighting is flood-filled on the CPU into a small 2D irradiance texture that bends around corners like bounce light. Every lit material samples it by world position. Two grids (emergency and main power) are blended by a uniform, which is what makes restoring power a deck-wide event. On top, a fixed pool of real lights is reassigned to the nearest fixtures for specular response, flicker and dynamic shadows, and the sun casts a static shadow map through the windows.
- **Draw calls.** All static architecture and props are merged into per-chunk, per-material batches at load.
- **Determinism.** A deck is a pure function of the run seed, so a save only stores what the player changed.

## Tests

```bash
npm test            # optional: needs Playwright installed
```

`tools/smoke-test.mjs` boots the game in headless Chromium and lets an autopilot (`tools/bot.js`) play all four decks through to the ending. The bot drives the real input layer and steps the simulation directly, so it exercises collision, doors, crawlways, pathfinding, combat, objectives, the boss and the extraction sequence. Pass a seed as the first argument to test a specific station, and set `BASE_URL=https://your-deployment` to run it against a live deployment instead of a local server. `tools/screenshot.mjs <deck> <seed> <roomType>` captures a room for visual checks.

## Credits

Built on [Three.js](https://threejs.org) (MIT, vendored in `vendor/three`). Everything else in this folder is original.
