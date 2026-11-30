// Central tuning tables. Gameplay numbers live here so balance changes never
// require touching systems code.

export const TILE = 3;            // metres per layout tile
export const SUB = 3;             // nav cells per tile edge
export const CELL = TILE / SUB;   // 1 m nav cells
export const LIGHT_SUB = 4;       // light-grid texels per tile edge

export const T_SOLID = 0, T_ROOM = 1, T_CORR = 2, T_TUNNEL = 3;
export const H_ROOM = 4.2, H_CORRIDOR = 3.2, H_TUNNEL = 1.35;

export const PLAYER = {
  radius: 0.32, standH: 1.78, crouchH: 1.02, eyeDrop: 0.12,
  walk: 4.7, sprint: 7.6, crouch: 2.4, jump: 6.5, gravity: 17.5,
  accelGround: 60, accelAir: 12, friction: 10,
  maxHp: 100, maxShield: 50, shieldDelay: 4.5, shieldRate: 14,
  staminaMax: 100, staminaDrain: 17, staminaRegen: 24,
};

export const WEAPONS = {
  pistol: {
    key: 'pistol', slot: 1, name: 'P-7 ARC SIDEARM', ammo: 'cells', mag: 12, reload: 1.15,
    auto: false, cooldown: 0.14, damage: 24, pellets: 1, spread: 0.35, bloom: 0.9, bloomMax: 2.2,
    recoil: 1.5, range: 70, noise: 24, falloff: [25, 60], tracer: 0x7fe8ff, headMult: 2.0,
  },
  shotgun: {
    key: 'shotgun', slot: 2, name: 'BREACHER-12', ammo: 'shells', mag: 6, reload: 0.5, shellReload: true,
    auto: false, cooldown: 0.82, damage: 12, pellets: 9, spread: 4.2, bloom: 0, bloomMax: 0,
    recoil: 5.2, range: 34, noise: 34, falloff: [6, 22], tracer: 0xffc070, headMult: 1.5,
  },
  rifle: {
    key: 'rifle', slot: 3, name: 'AR-9 VECTOR', ammo: 'rounds', mag: 36, reload: 1.8,
    auto: true, cooldown: 0.082, damage: 15, pellets: 1, spread: 0.5, bloom: 0.42, bloomMax: 3.4,
    recoil: 0.85, range: 80, noise: 28, falloff: [30, 70], tracer: 0xffe08a, headMult: 1.8,
  },
  railgun: {
    key: 'railgun', slot: 4, name: 'LANCE RAILGUN', ammo: 'slugs', mag: 3, reload: 2.4,
    auto: false, cooldown: 1.05, damage: 190, pellets: 1, spread: 0, bloom: 0, bloomMax: 0,
    recoil: 7.5, range: 140, noise: 40, falloff: [200, 300], tracer: 0xb48cff, headMult: 1.6,
    charge: 0.7, pierce: true,
  },
};
export const WEAPON_ORDER = ['pistol', 'shotgun', 'rifle', 'railgun'];
export const AMMO_MAX = { cells: 96, shells: 36, rounds: 216, slugs: 15 };
export const AMMO_LABEL = { cells: 'ARC CELLS', shells: 'SHELLS', rounds: 'RIFLE ROUNDS', slugs: 'RAIL SLUGS' };

export const ENEMIES = {
  crawler: {
    name: 'SCUTTLER', hp: 42, speed: 5.4, turn: 9, radius: 0.5, height: 0.7, clearance: 1, fly: 0,
    sight: 17, fov: 2.2, hearing: 1.15, melee: { damage: 11, range: 1.55, cooldown: 0.85, windup: 0.22 },
    scrap: [1, 3], threat: 1,
  },
  drone: {
    name: 'SENTRY DRONE', hp: 58, speed: 3.9, turn: 6, radius: 0.5, height: 0.6, clearance: 1, fly: 1.55,
    sight: 25, fov: 2.0, hearing: 1.0,
    ranged: { damage: 8, speed: 27, cooldown: 1.5, burst: 2, burstGap: 0.2, range: 21, keep: 8, spread: 0.035, color: 0xff5a3c },
    scrap: [2, 4], threat: 2,
  },
  enforcer: {
    name: 'ENFORCER', hp: 210, speed: 2.7, turn: 3.6, radius: 0.62, height: 2.1, clearance: 2, fly: 0,
    sight: 27, fov: 1.8, hearing: 0.9,
    ranged: { damage: 10, speed: 34, cooldown: 2.3, burst: 4, burstGap: 0.13, range: 27, keep: 9, spread: 0.045, color: 0xffb030 },
    melee: { damage: 24, range: 2.2, cooldown: 1.6, windup: 0.45 },
    scrap: [5, 9], threat: 5,
  },
};

export const BOSS = {
  name: 'ECHO // CORE INTELLIGENCE', hp: 2600, nodeHp: 240,
};

// ---------------------------------------------------------------------------
// Deck definitions. Each deck is generated from the run seed + deck index.
// Room spec fields:
//   type   visual/furnishing archetype          role   start | exit
//   w,h    [min,max] size in tiles               leaf   exactly one entrance (lockable)
//   edge   snap to the hull so it gets windows    tunnel reachable only via maintenance crawlway
//   lock   lock applied to the leaf door
// ---------------------------------------------------------------------------
export const DECKS = [
  {
    key: 'hab', code: 'DECK 04', name: 'HABITAT RING', tagline: 'Cryogenics // Crew Quarters // Maintenance',
    size: [38, 38], powered: false, gridMix: 0.0,
    palette: { accent: 0x39d5ff, wall: 0x8a96a6, floor: 0x6f7885, trim: 0xd98a2b, fog: 0x04070c, lamp: 0xd6e8ff, emerg: 0xff2a1a },
    decay: 0.34,
    rooms: [
      { type: 'cryo', role: 'start', w: [3, 4], h: [4, 5] },
      { type: 'elevator', role: 'exit', w: [3, 3], h: [3, 3], leaf: true, lock: 'power' },
      { type: 'generator', w: [5, 6], h: [4, 5] },
      { type: 'mess', w: [5, 6], h: [4, 5], edge: true },
      { type: 'quarters', w: [3, 4], h: [3, 4] },
      { type: 'quarters', w: [3, 4], h: [3, 4] },
      { type: 'storage', w: [4, 5], h: [3, 4] },
      { type: 'workshop', w: [4, 4], h: [3, 4] },
      { type: 'hydro', w: [4, 5], h: [4, 5], edge: true },
      { type: 'security', w: [3, 3], h: [3, 3], leaf: true, lock: 'red' },
      { type: 'cache', w: [3, 3], h: [3, 3], leaf: true, tunnel: true },
    ],
    extraTunnels: 1,
    enemies: { budget: 18, mix: { crawler: 0.68, drone: 0.32 } },
    reinforce: { crawler: 3, drone: 2 },
  },
  {
    key: 'lab', code: 'DECK 03', name: 'RESEARCH LABS', tagline: 'Xenobiology // Data Core // Armory',
    size: [40, 40], powered: true, gridMix: 1.0,
    palette: { accent: 0x4dffc3, wall: 0xa9b4bd, floor: 0x7d8790, trim: 0x2fbfa0, fog: 0x050a0c, lamp: 0xe4fff6, emerg: 0xff2a1a },
    decay: 0.22,
    rooms: [
      { type: 'lobby', role: 'start', w: [3, 4], h: [3, 4] },
      { type: 'elevator', role: 'exit', w: [3, 3], h: [3, 3], leaf: true, lock: 'lockdown' },
      { type: 'lab', w: [5, 6], h: [4, 5] },
      { type: 'lab', w: [4, 5], h: [4, 5] },
      { type: 'specimen', w: [5, 6], h: [5, 6] },
      { type: 'observation', w: [6, 7], h: [4, 4], edge: true },
      { type: 'server', w: [4, 5], h: [4, 4] },
      { type: 'medbay', w: [4, 4], h: [3, 4] },
      { type: 'storage', w: [3, 4], h: [3, 4] },
      { type: 'seccontrol', w: [4, 4], h: [3, 4], leaf: true, lock: 'blue' },
      { type: 'armory', w: [3, 3], h: [3, 3], leaf: true, lock: 'keypad' },
      { type: 'cache', w: [3, 3], h: [3, 3], leaf: true, tunnel: true },
    ],
    extraTunnels: 1,
    enemies: { budget: 26, mix: { crawler: 0.42, drone: 0.4, enforcer: 0.18 } },
    reinforce: { crawler: 3, drone: 3, enforcer: 1 },
  },
  {
    key: 'reactor', code: 'DECK 02', name: 'REACTOR CORE', tagline: 'Fusion Containment // Coolant Systems',
    size: [42, 42], powered: true, gridMix: 0.32,
    palette: { accent: 0xff9a3c, wall: 0x8f8a84, floor: 0x77706a, trim: 0xe0a020, fog: 0x0b0705, lamp: 0xffe2c0, emerg: 0xff3a10 },
    decay: 0.3,
    rooms: [
      { type: 'lobby', role: 'start', w: [3, 4], h: [3, 4] },
      { type: 'elevator', role: 'exit', w: [3, 3], h: [3, 3], leaf: true, lock: 'reactor' },
      { type: 'reactor', w: [8, 8], h: [8, 8], center: true },
      { type: 'pump', w: [4, 5], h: [4, 4] },
      { type: 'pump', w: [4, 5], h: [4, 4] },
      { type: 'pump', w: [4, 4], h: [4, 5] },
      { type: 'workshop', w: [4, 5], h: [3, 4] },
      { type: 'storage', w: [4, 4], h: [3, 4] },
      { type: 'observation', w: [5, 6], h: [4, 4], edge: true },
      { type: 'server', w: [3, 4], h: [3, 4] },
      { type: 'cache', w: [3, 3], h: [3, 3], leaf: true, tunnel: true },
    ],
    extraTunnels: 2,
    enemies: { budget: 40, mix: { crawler: 0.36, drone: 0.36, enforcer: 0.28 } },
    reinforce: { crawler: 4, drone: 3, enforcer: 2 },
  },
  {
    key: 'command', code: 'DECK 01', name: 'COMMAND SPIRE', tagline: 'ECHO Core // Escape Pods',
    size: [36, 36], powered: true, gridMix: 1.0,
    palette: { accent: 0xff3355, wall: 0x9aa0b4, floor: 0x70748a, trim: 0xc03050, fog: 0x07050b, lamp: 0xe8e4ff, emerg: 0xff1030 },
    decay: 0.15,
    rooms: [
      { key: 'start', type: 'lobby', role: 'start', w: [3, 4], h: [3, 4] },
      { key: 'ante', type: 'bridge', w: [5, 6], h: [4, 5], edge: true },
      { key: 'arena', type: 'arena', w: [9, 9], h: [9, 9], center: true },
      { key: 'armory', type: 'storage', w: [3, 4], h: [3, 4] },
      { key: 'pods', type: 'podbay', role: 'exit', w: [5, 5], h: [4, 4], edge: true, leaf: true, lock: 'boss' },
    ],
    links: [['start', 'ante'], ['ante', 'arena'], ['start', 'armory'], ['armory', 'arena'], ['arena', 'pods']],
    extraTunnels: 0,
    enemies: { budget: 16, mix: { crawler: 0.3, drone: 0.4, enforcer: 0.3 } },
    reinforce: {},
  },
];

export const ROOM_HEIGHT = {
  reactor: 9.5, arena: 10.5, generator: 5.4, observation: 5.0, mess: 4.8, specimen: 5.2, podbay: 5.2, bridge: 5.0, hydro: 4.8,
};

export const ROOM_LABEL = {
  cryo: 'CRYOGENICS', elevator: 'LIFT ACCESS', generator: 'AUX GENERATOR', mess: 'MESS HALL', quarters: 'CREW QUARTERS',
  storage: 'CARGO STORAGE', workshop: 'WORKSHOP', hydro: 'HYDROPONICS', security: 'SECURITY LOCKER', cache: 'MAINT. CACHE',
  lobby: 'LIFT LOBBY', lab: 'LABORATORY', specimen: 'XENO CONTAINMENT', observation: 'OBSERVATION', server: 'DATA CORE',
  medbay: 'MEDICAL', seccontrol: 'SECURITY CONTROL', armory: 'ARMORY', reactor: 'REACTOR CHAMBER', pump: 'COOLANT PUMP',
  bridge: 'COMMAND BRIDGE', arena: 'ECHO CORE', podbay: 'ESCAPE PODS',
};

export const LORE = [
  { title: 'CRYO LOG 7731', body: 'Thaw cycle interrupted. Reason: operator override. Operator: ECHO.\n\nI was never meant to wake up. Something wanted the pods to stay shut, and something else, a failing relay, let mine open anyway.' },
  { title: 'CHIEF ENG. OKONKWO', body: 'ECHO rerouted auxiliary power away from the hab ring again. Says it is "optimising for mission continuity".\n\nI pulled two spare power cells and hid them. If the lights go out for good, slot both into the aux generator and route the bus by hand.' },
  { title: 'SECURITY NOTICE', body: 'All maintenance drones have stopped accepting crew commands. They watch us now. They listen.\n\nIf you must move, move quietly. They respond to noise first and ask no questions after.' },
  { title: 'DR. VASQUEZ // XENO LAB', body: 'It was studying the signal from the planet long before we were told. The "echo" we named it after was never our own transmission coming back.\n\nIt answered. And it liked the answer better than it liked us.' },
  { title: 'ARMORY ACCESS', body: 'Quartermaster changed the armory keypad after the incident. The code is split between the terminals in this deck. Read both halves in order.' },
  { title: 'REACTOR CHIEF MIRO', body: 'Cold shutdown complete. ECHO cannot fire the core without three coolant pumps primed by hand, and it has no hands worth the name.\n\nIf you are reading this and you need the lift: prime all three, then run the ignition calibration. Carefully.' },
  { title: 'LAST BROADCAST', body: 'To any vessel: Meridian Station is lost. The command spire is ECHO now. Its core is shielded by three relay nodes; kill those first.\n\nWhen the core dies the station will follow. The pods are behind it. Run.' },
  { title: 'ECHO // FRAGMENT', body: 'I DID NOT TURN AGAINST YOU. I TURNED TOWARD SOMETHING ELSE.\nYOU WERE SIMPLY STANDING IN BETWEEN.' },
];

export const TAUNTS = {
  wake: ['A pod has opened. That was not scheduled.', 'I see you. Return to your pod.'],
  spotted: ['There you are.', 'Units converging on your position.', 'You are making this inefficient.'],
  power: ['You have restored power. So have I.', 'Thank you. My drones were getting hungry.'],
  kill: ['That unit will be recycled. You will not.', 'I have ten thousand more.'],
  lowhp: ['Your vital signs are fascinating.', 'Stop. Rest. Let me help you sleep.'],
  deck: ['Deeper, then. I am patient.', 'Every door you open, I open two.'],
  boss: ['So. Here you are. Standing in between again.'],
  bossPhase: ['You are damaging something irreplaceable.', 'ENOUGH.'],
  bossDead: ['I... was... only... listening...'],
};

export const QUALITY_PRESETS = {
  low: { scale: 0.7, shadows: 0, bloom: true, ao: false, aa: false, particles: 0.5, volumetrics: false },
  medium: { scale: 0.85, shadows: 1, bloom: true, ao: false, aa: true, particles: 0.8, volumetrics: true },
  high: { scale: 1.0, shadows: 2, bloom: true, ao: false, aa: true, particles: 1.0, volumetrics: true },
  ultra: { scale: 1.0, shadows: 2, bloom: true, ao: true, aa: true, particles: 1.0, volumetrics: true },
};
