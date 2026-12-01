# BREACHLINE

An original tactical first-person shooter that runs entirely in the browser: round-based 5v5
attack/defend with destructible walls and floors, operator gadgets, bots, a full training
facility and real online multiplayer. Built with three.js (WebGL 2), a custom headless
simulation shared by client and server, and procedurally generated weapons, textures and audio.

It is a tactical shooter in the breach-and-clear genre. Name, operators, weapons, map and
branding are original; see [CREDITS.md](CREDITS.md) for the few third-party assets.

![Main menu](docs/menu.jpg)

| | |
| --- | --- |
| ![Destruction](docs/destruction.jpg) | ![Weapon range](docs/range.jpg) |
| ![Living room](docs/living-room.jpg) | ![Exterior](docs/exterior.jpg) |
| ![Drone in the preparation phase](docs/drone.jpg) | ![Operators](docs/operators.jpg) |
| ![Kitchen](docs/kitchen.jpg) | ![Server room objective](docs/server-room.jpg) |
| ![Characters](docs/characters.jpg) | ![Loadouts](docs/loadouts.jpg) |
| ![Operator pick](docs/operator-pick.jpg) | ![Results](docs/results.jpg) |
| ![Destruction lab](docs/destruction-lab.jpg) | ![Reinforced wall](docs/reinforced-wall.jpg) |
| ![Aim arena](docs/aim-arena.jpg) | ![Match HUD](docs/match-hud.jpg) |

All screenshots were captured from the running game in headless Chromium.

## Quick start

Requires Node.js 20 or newer.

```bash
npm install
```

```bash
npm run dev
```

Open <http://localhost:5173> in Chrome. Everything except online multiplayer works from this
one command, and works offline once dependencies are installed (all assets are local).

For multiplayer, or to serve the production build:

```bash
npm run build
```

```bash
npm start
```

Then open <http://localhost:8080>. `npm start` serves the built game and the WebSocket game
server on the same port (`PORT` environment variable, default 8080; the Dockerfile uses 3000).

Other scripts: `npm test` runs a complete bot-versus-bot match headlessly (no browser),
`node tools/balance.mjs normal 6` prints win rates over several matches,
`node tools/mp-test.mjs` runs the two-browser multiplayer integration test against a running server.

## Controls

All keys can be rebound under SETTINGS, KEY BINDINGS.

| Action | Default |
| --- | --- |
| Move | W A S D |
| Look | Mouse (click the game to capture the pointer) |
| Sprint / quiet walk | Left Shift / Left Alt |
| Crouch / prone | C or Left Ctrl / Z |
| Vault or jump | Space (vaults when facing a low obstacle or a window, otherwise hops) |
| Lean left / right | Q / E |
| Fire / aim down sights | Left mouse / right mouse |
| Reload | R |
| Fire mode | B |
| Melee (also opens drywall, breaks barricades and glass) | V |
| Interact, hold to reinforce / barricade / plant / disable / retrieve | F |
| Operator ability | Middle mouse or X |
| Secondary gadget (press again to detonate placed charges) | G |
| Drone (attackers) / camera network (defenders) | 5 |
| Drone: drive / hop / leave | W A S D / Space / F or 5 |
| Ping from drone or camera | Left mouse while observing, or T |
| Primary / sidearm / swap | 1 / 2 / mouse wheel |
| Scoreboard | Tab |
| Pause menu | Esc |
| Performance overlay | F3 |
| Training panel (training modes) | N |

## What is in the game

**Modes**
- PLAY: UPLINK, a round-based 5v5 objective mode against bots. Operator pick, preparation
  phase (attackers scout by drone, defenders reinforce and barricade), action phase, one life
  per round, sides swap every two rounds, first to N rounds. Attackers win by planting the
  intrusion spike in the relay core room and keeping it alive, or by elimination. Defenders win
  by elimination, by running out the clock, or by disabling a planted spike. Spectator view
  after death, scoreboard, round and match results. Rounds to win, round time and preparation
  time are configurable.
- QUICK PLAY: straight into the action phase with configurable map, enemies, teammates,
  difficulty, operator, starting weapon, respawns and round duration.
- SHOOTING RANGE: the Killhouse training facility (below), plus three practice scenarios
  inside the competitive map.
- MULTIPLAYER: private lobbies for up to ten players, bots fill empty slots.

**Map: HIGHPOINT RESIDENCE.** A modern three-story residence on a walled lot: basement (server
room, wine cellar, mechanical room, cold storage, gym, home theater, cellar bar), ground floor
(garage, utility, pantry, kitchen, dining, living room, lounge, library, office, foyer, main
hall, powder room), upper floor (master suite with bath and closet, three bedrooms, bathroom,
media room, security office, rec room), a west terrace, a south balcony and an accessible
roof. Three interior staircases, three exterior stairs, an exterior basement entry, six
drop hatches, 40 barricadable doorways and windows, 17 hinged doors, seven security cameras,
four objective rooms, pool, patio, driveway and gardens.

**Destruction.** Soft walls, soft floors, hatches and barricades store their integrity in a
per-surface mask (about 3 cm resolution) that drives rendering, bullets, line of sight and
collision together. Bullets punch small holes you can see and shoot through, shotguns and
melee chew larger ones and break studs, explosives and breaching tools cut openings you can
vault, crouch or walk through, and floors can be opened to drop through. Glass shatters,
doors can be opened, shot apart or blown off, defenders can reinforce walls and hatches
(only the thermal lance gets through) and build or remove barricades. Bots re-plan through
new openings because the navigation grid is rebuilt locally whenever collision changes.

**Gunplay.** Eleven original weapons in five classes (three assault rifles, two SMGs, a pump
and a semi-auto shotgun, a marksman rifle, a pistol, a revolver, a machine pistol), each with
its own model, damage and falloff, recoil pattern, fire rate, magazine, reload, handling and
sound. Hip fire and ADS, fire modes, per-shot spread bloom, material penetration, location
damage (head, torso, legs), tracers, shell ejection, impact decals and effects per material.
Attachments change behaviour: five sights (irons, reflex, holographic, 2.5x, 4x), suppressor,
compensator, flash hider, choke, vertical and angled grips, laser module.

**Operators.** Three attackers and three defenders with different armor, speed, weapons,
ability and gadget:

| Operator | Side | Ability | Gadget |
| --- | --- | --- | --- |
| TALON | Attack | ECHO scanner: reveals enemies through walls nearby | Stun grenades |
| RAM | Attack | Ramrod launcher: impact breaching rounds for soft walls and floors | Frag grenades |
| CINDER | Attack | Thermal lance: burns through reinforced walls and hatches | Breach charges |
| BULWARK | Defend | Rampart deployable ballistic shield | Impact grenades |
| STATIC | Defend | NULL jammer: disables drones, scanners and charges | Impact grenades |
| ARGUS | Defend | Watcher throwable cameras | Satchel charge |

Attackers also get recon drones, defenders get reinforcements, barricades and the camera
network. Deployed gadgets can be shot, blown up or retrieved.

**Bots.** Bots are the same entity as the player and use the same movement, weapons and
gadgets. They only act on what they have seen (view cone and line of sight after a reaction
delay), heard (footsteps, gunfire, glass, breaches, attenuated by walls) or been told (pings,
cameras, scans, teammate callouts), and remember last known positions for a limited time.
Defenders reinforce, barricade, deploy gadgets, hold angles or roam; attackers stagger and
stack before entry, open or break doors, barricades and windows, vault, throw grenades at
known positions, scan, breach, plant and guard the spike; defenders retake and disable it.

**Teammates.** Bots on a human's team play a notch above the selected difficulty (faster
reactions, tighter aim). On attack, two of them are wingmen: they stay within a few metres of
you, cover the angles you are not looking at, and only go in on their own when the clock runs
low or you are down; the other two attack as a second squad. Every teammate calls out a
contact with a ping at the enemy's position. Nobody can be damaged before the action phase
starts, and bots hold their fire on soldiers until then.

**Drones.** The drone hops (Space), climbs stairs, slips under barricades and pushes closed
doors open (which makes the usual door noise). It cannot get through windows.
Four difficulty levels change reaction time, aim error, turn speed, hearing, memory, burst
discipline and gadget use.

**Training facility.**
- Weapon range: five lanes, targets from 5 to 35 m, stationary and moving targets with
  adjustable speed, a recoil board with a live recoil-pattern plot, damage numbers, and a wall
  board with accuracy, damage, DPS, shots, hits and headshots.
- Aim arena: flick, tracking, target switch, reaction time and a 60 second speed run, four
  difficulty levels, scores and personal bests saved locally.
- Destruction lab: soft walls, a reinforced and an unreinforced panel, windows, barricaded
  doorways, doors, a mezzanine with a destructible floor and hatch, unlimited gadgets and a
  reset button.
- Combat arena: a plywood killhouse with configurable enemy count, difficulty and behaviour
  (patrol, stationary, aggressive, passive) and instant respawn.
- Training settings (wall terminals, the N key, or the pause menu): infinite health, infinite
  ammunition, no reload, enemy movement, reset statistics, reset environment, change operator,
  weapon and attachments at any time.

**Interface and audio.** Animated 3D main menu, operator roster with 3D preview, loadout editor
with stat bars, settings for graphics, audio, controls, key bindings and crosshair, service
record, tactical HUD (health, ammo, gadgets, compass, location, objective marker, kill feed,
hit markers, damage direction, interaction prompts, round timer, scoreboard, spectator and
drone/camera overlays). All sound is synthesised in the browser: distinct weapon reports with
suppressed variants, reloads, footsteps per surface, destruction, glass, gadgets, doors,
ambience, music and stingers, positioned in 3D with distance and wall occlusion, on separate
master, music, effects and interface volumes.

**Persistence.** Settings, key bindings, loadouts, preferred operators, match statistics,
weapon usage, training records and playtime are stored in `localStorage`. No account.

## Multiplayer

The server is authoritative: it runs the same headless simulation as single player (movement,
hit detection, destruction, gadgets, bots, round rules) at 30 Hz. Clients send one input
packet per frame, predict their own movement and firing, reconcile against acknowledged
server state by replaying pending inputs, and interpolate everyone else 100 ms in the past.
Shots are lag compensated on the server by rewinding other players to what the shooter saw.
Destruction is replicated as an operation log, so every client carves identical holes. The
server rejects inputs that would simulate more time than has passed, clamps all inputs, owns
all ammunition, damage and gadget state, and keeps a disconnected player's slot (driven by a
bot) so they can reconnect.

**Networks that block WebSockets (school and office filters).** The client tries a WebSocket
first. If the upgrade is refused, never completes within four seconds, or opens but stays
silent, it switches by itself to ordinary HTTPS requests against the same server and port:
one long streamed response for server-to-client traffic and small batched POSTs for input.
If the filter also holds streamed responses back, it drops to long polling. Nothing needs to
be configured on the server. MULTIPLAYER has a Connection option (AUTO, WEBSOCKET, HTTPS
ONLY), and `?net=http` in the address forces the HTTPS path. The lobby screen and the F3
overlay show which transport is in use. The HTTPS path costs latency: input is sent in
batches about 30 times a second and played back smoothly on the server, and long polling
adds up to one more round trip, so expect it to feel like a connection with 50 to 150 ms of
extra ping. It cannot help if the filter blocks the game's address itself.

Host locally:

```bash
npm run build
```

```bash
npm start
```

Open <http://localhost:8080>, choose MULTIPLAYER, CREATE LOBBY, and send the invite link (or the
five-letter code) to friends on the same network using your machine's LAN address. Players
pick teams, ready up, and the host starts.

Play across the internet, free options:
- Any host that runs a Dockerfile or a Node process works (WebSocket support on the host is
  preferred; without it every player uses the slower HTTPS path). The included
  `Dockerfile` builds the client and starts the server on port 3000. Free tiers such as
  Render, Fly.io, Koyeb or Railway are enough for a ten-player lobby (the server uses well
  under one CPU core).
- Or keep the server on your own machine and expose it with a tunnel that supports WebSockets,
  for example `cloudflared tunnel --url http://localhost:8080`, then share the tunnel URL.
- If the game is served from a different place than the server (for example `npm run dev`),
  enter the server address under MULTIPLAYER, or use an invite link with `&server=host:port`.

## Performance

**Measured in this build environment** (a 4-core cloud VM with no GPU, Chromium rendering in
software through SwiftShader):

| What | Result |
| --- | --- |
| Simulation, 10 bots, full match, Node | 0.3 ms per 30 Hz step |
| Simulation inside the browser frame (10 soldiers, firefight) | about 1.3 ms per frame |
| View update per frame (characters, effects, HUD, audio routing) | about 2 to 2.5 ms |
| World raycasts | about 2 million per second |
| Navigation grid build, villa (13,700 nodes) | about 0.25 s |
| Light bake, villa (about 4 million rays) | about 3.5 to 4 s, cached for the session |
| Draw calls per frame, whole villa in view (depth, shadow and colour passes together) | about 370 |
| Triangles submitted per frame, same view | about 1.3 million |
| Built-in benchmark, software renderer | about 1 FPS |

The last row says nothing about real hardware: software rasterisation of a full PBR scene is
hundreds of times slower than a GPU. **The game has not been run on an Apple Silicon Mac or
any other GPU, so there is no measured frame rate for a MacBook Air M4, and none is claimed.**

**Estimated, not measured:** the renderer was designed around a 60 FPS, 1080p budget on
integrated-class GPUs: one draw call per zone for all static geometry (texture arrays plus
per-vertex material parameters), a depth pre-pass so the PBR shader runs once per pixel, baked
indirect light and lamps (the only real-time lights are the sun and three pooled flash
lights), instanced and pooled effects with hard caps, and dynamic resolution scaling. I expect
Medium to hold 60 FPS at 1080p on an M4 and Competitive to run well above that, but this is an
expectation only. Run PERFORMANCE BENCHMARK from the main menu (a 40 second scripted 5v5
firefight with destruction) to get real numbers on your machine; F3 shows live FPS, frame
time graph, draw calls, triangles, particles, CPU split, resolution scale, memory and ping.

Graphics settings: Competitive, Low, Medium, High and Ultra presets, render resolution,
maximum pixel ratio, dynamic resolution with a target frame rate, shadow quality, ambient
occlusion, bloom, film grade, anti-aliasing, texture quality, particle quality, field of
view and camera bob.

## Testing that was done

All of this was run in headless Chromium (Playwright) and Node in the build environment.

| Test | How | Result |
| --- | --- | --- |
| Full bot match, headless | `npm test` | Completes; reinforcing, barricading, breaching, grenades, plants, disables, eliminations and side swaps all occur |
| Balance probe | `tools/balance.mjs` | Normal: attackers 13, defenders 10 over 23 rounds; beginner and expert also complete |
| Navigation | `tools/nav-test.mjs` | Every objective reachable from every spawn group; every room has nodes |
| Full competitive match in the browser | Automated, with fast-forward | Operator pick, preparation with drone, four rounds with side swap, results screen, statistics saved |
| Quick play in the browser | Automated | Starts in the action phase, respawns, round end, results |
| Every operator ability and gadget | Automated in the destruction lab | Thermal lance, breach charge, launcher, frag, stun, impact, satchel, scanner, shield, jammer and cameras all function; melee, reinforce, barricade, door and drone verified |
| Training facility | Automated | Range statistics, target hits, moving targets, flick and tracking drills, arena bots |
| Benchmark | Automated | Runs and reports (software renderer numbers above) |
| Multiplayer | `tools/mp-test.mjs`, two separate browser sessions against the real server | Lobby create and join by code, team switch, ready, start, operator pick, replicated movement with zero prediction error at rest, mirrored reinforcements and entities, holes carved by gunfire identical on both clients, disconnect and reconnect, no console errors |
| Multiplayer over HTTPS only | The same test with the transport forced to streamed HTTPS, forced to long polling, and with every WebSocket made to fail so the client has to fall back by itself | All three: lobby, match start, replicated movement, identical holes on both clients, disconnect and reconnect over the fallback. Run on one machine, not through a real filtering proxy |
| Drone and openings | `tools/drone-test.mjs` | Drone hops, climbs all 7 staircases and passes all 17 doors and every doorway from both sides; no damage is dealt in the preparation phase |
| Teammates | Scripted human attacker in headless matches | Two wingmen stay about 5 m from the human while escorting; contact pings are emitted; with an idle human the four teammates won 5 of 10 matches against five enemies on normal |
| Real browser input | Playwright mouse and keyboard events, no injection | Click captures the pointer, mouse look turns the view, W moves, the trigger fires, no console errors |
| Menus | Screenshots of every screen | Rendered and reviewed |

Not tested: real GPUs, a human playing with a physical mouse in a visible window (most runs
injected input through the game's own input layer, one used real browser events), audio by ear (verified numerically: no silent,
clipping or invalid buffers), more than two simultaneous network clients, and real internet
latency.

## Known limitations

- Performance on real hardware is unverified (see above).
- Bots do not drive drones during the preparation phase; attacker bots simply wait and then
  attack. Their knowledge comes from sight, sound and shared pings only.
- Wingmen follow and cover; they do not take orders (no hold, regroup or breach commands).
- Multiplayer over the HTTPS fallback adds latency (see Multiplayer) and was only exercised
  on a local machine, never through a real school or office filter.
- Six operators for 5v5 means duplicates on a team.
- Characters use one shared soldier body with procedural gear, IK weapon handling and a
  scripted death collapse (no ragdoll, no turn-in-place steps).
- Baked lighting is static: blowing a hole in a wall lets you see and shoot through it but
  does not let new bounced light in. Furniture standing on a destroyed floor does not fall.
- No rappelling or ladders; vertical routes are stairs, vaults, hatches and floor holes.
- Multiplayer predicts movement and firing; gadget use, interactions and hit confirmation
  wait for the server. Joining a match in progress spawns you at the next round. There is no
  matchmaking, voice chat or account system.
- Texture and particle quality changes apply at the next map load.
- Occlusion culling is limited to frustum culling per zone plus the depth pre-pass.

## Architecture

```
src/sim/      Headless simulation, no rendering or DOM. Runs in the browser, in Node tests and on the server.
  world.js      box colliders in a uniform grid, raycasts, movement queries
  surface.js    destructible surface masks (the single source of truth for holes)
  soldier.js    kinematic movement: stances, lean, step-up, vault
  combat.js     weapon state machine, hitscan with penetration, melee, explosions
  gadgets.js    throwables, charges, drones, deployables, cameras, interactions
  nav.js        flood-filled navigation grid with local rebuilds and gates
  bot.js        perception, memory, decisions, steering, difficulty
  match.js      round and objective rules
  maps/         map definitions written in a small builder DSL (mapbuilder.js)
src/view/     Rendering of the sim: engine and post pipeline, world material, light baker,
              destructible surface shader, map meshes, props, weapons, arms, characters, effects
src/game/     Session glue: controller, game loop and event routing, training modes
src/ui/       HUD and menus (DOM)
src/core/     Settings, input, procedural audio, performance overlay and benchmark
src/net/      Multiplayer client (prediction, reconciliation, interpolation, HTTP fallback socket)
server/       Authoritative game server (WebSocket, with an HTTP fallback) and static file host
tools/        Headless tests and the screenshot helper
```

Decisions that shaped the project:

1. **Sim and view are separate.** The simulation never touches three.js; it emits plain
   events (`shot`, `impact`, `surfaceFx`, `kill`, ...) that the view, audio and HUD consume.
   That is why the same code can run a match in Node in two seconds, power the bots, and act
   as the multiplayer server without a second implementation.
2. **Destruction is a mask, not a mesh swap.** Each soft surface owns a small RGBA mask
   (panel, frame, reinforcement, scorch). The GPU reads it from one layer of a shared array
   texture and discards destroyed texels, drawing studs and the far sheet with a parallax
   lookup; the CPU reads the same bytes for bullets, vision and movement. Damage costs a few
   hundred bytes of upload, never a geometry rebuild, and memory is fixed.
3. **One material for the world.** All PBR texture sets live in two array textures and
   per-material values are vertex attributes, so every zone of static geometry is a single
   draw call. This took the villa from about 470 draw calls per pass to roughly 120.
4. **Baked light.** Sky light, one bounce of sun and every lamp are ray traced into vertex
   colours at load using the collision world, with cached probes for moving objects. Interiors
   get plausible soft lighting from dozens of fixtures at zero per-frame cost.
5. **Bots are players.** Bots fill the same command structure as a human, which keeps them
   honest (no teleporting, no wall-hacks) and means every mechanic a player has is available
   to them.
6. **Authoritative server with shared code.** Multiplayer adds transport, prediction and
   interpolation, but no gameplay logic of its own.

About 15,000 lines of JavaScript. Parts of the content (prop builders, weapon and character
models, the audio synthesiser) were produced by parallel worker agents against interfaces
defined in the core, then integrated and tested together.
