# Credits and asset licences

BREACHLINE is an original game. The name, operators, weapons, map layouts, UI and all
code in this folder were written for this project. Weapons, gadgets, first-person arms,
architecture, most furniture, every texture except the three listed below, and all audio
are generated procedurally at runtime from code in `src/`.

Third-party assets shipped in `public/assets`:

## Character

| File | Source | Notes |
| --- | --- | --- |
| `models/soldier.glb` | three.js examples (`examples/models/gltf/Soldier.glb`), the "Vanguard" character with Idle / Walk / Run clips from Adobe Mixamo | Used as the base body for every operator. Team colours, gear, weapon handling (IK), crouch / prone / lean / death are added in code. Mixamo characters and animations are free to use in games under the Adobe Mixamo terms. |

## Furniture and props (Khronos glTF Sample Assets)

Taken from <https://github.com/KhronosGroup/glTF-Sample-Assets>, textures downsized and
geometry compressed (meshopt) for the web. Licence identifiers are copied from each model's
`LICENSE.md` in that repository, which also carries the full attribution for every model.

| File | Upstream model | Licence (model files) |
| --- | --- | --- |
| `models/sofa_velvet.glb` | GlamVelvetSofa | CC-BY-4.0 |
| `models/sofa_leather.glb` | SheenWoodLeatherSofa | CC-BY-4.0 and CC0-1.0 parts |
| `models/chair_sheen.glb` | SheenChair | CC0-1.0 |
| `models/chair_damask.glb` | ChairDamaskPurplegold | CC-BY-4.0 |
| `models/pouf.glb` | SpecularSilkPouf | CC-BY-4.0 |
| `models/plant.glb` | DiffuseTransmissionPlant | CC-BY-4.0 and CC0-1.0 parts |
| `models/vase.glb` | GlassVaseFlowers | CC0-1.0 |
| `models/candle.glb` | GlassHurricaneCandleHolder | CC-BY-4.0 |
| `models/lantern.glb` | Lantern | CC0-1.0 |
| `models/boombox.glb` | BoomBox | CC0-1.0 |
| `models/bottle.glb` | WaterBottle | CC0-1.0 |
| `models/cone.glb` | TrafficCone | CC-BY-4.0 and CC0-1.0 parts |
| `models/car.glb` | CarConcept | CC-BY-4.0 |
| `models/fridge.glb` | CommercialRefrigerator | CC-BY-4.0 |

The Khronos licences exclude logos and trademarks; none are used here.

## Textures and skies

| File | Source |
| --- | --- |
| `textures/hardwood2_*.jpg`, `textures/brick_*.jpg` | three.js examples (`examples/textures`), MIT-licensed repository |
| `textures/grass.jpg` | three.js examples (`textures/terrain/grasslight-big.jpg`), originally from OpenGameArt ("dark grass") |
| `hdr/blouberg_sunrise_2_1k.hdr`, `hdr/pedestrian_overpass_1k.hdr` | Poly Haven HDRIs (CC0), as distributed with the three.js examples |

## Libraries

three.js (MIT), postprocessing (Zlib), n8ao (ISC), ws (MIT), Vite (MIT), Fontsource
packages of the Rajdhani and Share Tech Mono typefaces (SIL Open Font Licence).
