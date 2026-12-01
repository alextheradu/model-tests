// Original operators. team 0 = attackers, team 1 = defenders.
// armor 1..3 (light..heavy) trades off against speed 3..1.

export const OPERATORS = {
  talon: {
    name: 'TALON', team: 0, role: 'RECON', origin: 'Signals Intercept Group', armor: 1, speed: 3,
    primaries: ['smg_wasp', 'ar_lynx'], secondaries: ['p_guardian', 'p_stinger'],
    ability: 'scanner', gadget: 'stun', color: 0x3fa9c9, accent: '#4fc3e8',
    bio: 'Former signals analyst who traded a desk for a breaching stack. Talon finds the fight before it finds the team.',
    strengths: 'Fast. Reveals enemies through walls.', weaknesses: 'Light armor. Scanner is jammed by NULL fields.',
  },
  ram: {
    name: 'RAM', team: 0, role: 'SOFT BREACH', origin: 'Combat Engineer Regiment', armor: 3, speed: 1,
    primaries: ['ar_harrier', 'sg_riot'], secondaries: ['p_marshal', 'p_guardian'],
    ability: 'launcher', gadget: 'frag', color: 0xc9772f, accent: '#f09a3c',
    bio: 'Believes every wall is a door that has not been asked firmly enough. Opens rooms from across the hall.',
    strengths: 'Heavy armor. Remakes soft walls and floors from range.', weaknesses: 'Slow. Launcher cannot open reinforced surfaces.',
  },
  cinder: {
    name: 'CINDER', team: 0, role: 'HARD BREACH', origin: 'Urban Rescue Task Unit', armor: 2, speed: 2,
    primaries: ['ar_sentinel', 'dmr_longbow'], secondaries: ['p_guardian', 'p_stinger'],
    ability: 'thermal', gadget: 'breach', color: 0xd94f3a, accent: '#ff6a4d',
    bio: 'Ex-firefighter who cuts people out of wrecks and cuts teams into strongholds. Reinforced steel is a suggestion.',
    strengths: 'Burns through reinforced walls and hatches.', weaknesses: 'Thermal lances are loud, slow and can be jammed.',
  },
  bulwark: {
    name: 'BULWARK', team: 1, role: 'ANCHOR', origin: 'Close Protection Detail', armor: 3, speed: 1,
    primaries: ['smg_thumper', 'sg_breacher'], secondaries: ['p_marshal', 'p_guardian'],
    ability: 'shield', gadget: 'impact', color: 0x5d7f4a, accent: '#8fbf6a',
    bio: 'Spent a decade standing between principals and bullets. Now she brings her own wall.',
    strengths: 'Heavy armor. Deployable RAMPART shields create cover anywhere.', weaknesses: 'Slow. Shields fall to explosives.',
  },
  static: {
    name: 'STATIC', team: 1, role: 'DENIAL', origin: 'Electronic Warfare Cell', armor: 2, speed: 2,
    primaries: ['smg_wasp', 'sg_riot'], secondaries: ['p_guardian', 'p_stinger'],
    ability: 'jammer', gadget: 'impact', color: 0x8a5fc9, accent: '#b48cff',
    bio: 'If it has a battery, Static can make it useless. Drones, charges and scanners die at his doorstep.',
    strengths: 'NULL jammers disable drones, scanners and charges.', weaknesses: 'Jammers are fragile and audible.',
  },
  argus: {
    name: 'ARGUS', team: 1, role: 'INTEL', origin: 'Covert Surveillance Branch', armor: 1, speed: 3,
    primaries: ['smg_thumper', 'ar_lynx'], secondaries: ['p_stinger', 'p_marshal'],
    ability: 'camera', gadget: 'satchel', color: 0xc9b23f, accent: '#ecd35a',
    bio: 'Watched embassies for a living. Sticks an eye on every approach and is never where you expect.',
    strengths: 'Fast. WATCHER cameras spot attackers for the whole team.', weaknesses: 'Light armor. Cameras die to a single round.',
  },
};

export const ABILITIES = {
  scanner: { name: 'ECHO SCANNER', uses: 3, cooldown: 12, desc: 'Handheld pulse that outlines every enemy within 14 m through walls for a few seconds.' },
  launcher: { name: 'RAMROD LAUNCHER', uses: 4, cooldown: 1.2, desc: 'Fires impact breaching rounds that blow holes in soft walls, floors and barricades from range.' },
  thermal: { name: 'THERMAL LANCE', uses: 2, cooldown: 1, desc: 'Placed charge that burns a doorway through reinforced walls and hatches after a short fuse.' },
  shield: { name: 'RAMPART SHIELD', uses: 2, cooldown: 1, desc: 'Deployable bulletproof barrier. Waist-high cover that can be placed in any doorway or hall.' },
  jammer: { name: 'NULL JAMMER', uses: 2, cooldown: 1, desc: 'Field emitter that disables drones, scanners and remote charges within 5 m.' },
  camera: { name: 'WATCHER CAM', uses: 3, cooldown: 1, desc: 'Throwable adhesive camera. Sticks to any surface and feeds the defender camera network.' },
};

export const GADGETS = {
  breach: { name: 'BREACH CHARGE', uses: 2, desc: 'Placed charge. Blows a doorway through soft walls, floors, hatches and barricades.' },
  frag: { name: 'FRAG GRENADE', uses: 2, desc: 'Timed fragmentation grenade. Lethal up close, shreds soft cover.' },
  stun: { name: 'STUN GRENADE', uses: 3, desc: 'Blinds and deafens anyone with line of sight.' },
  impact: { name: 'IMPACT GRENADE', uses: 2, desc: 'Detonates on contact. Opens rotation holes in soft walls.' },
  satchel: { name: 'SATCHEL CHARGE', uses: 1, desc: 'Thrown remote explosive. Devastating in a tight room.' },
  drone: { name: 'RECON DRONE', uses: 2, desc: 'Remote wheeled drone for scouting. Tag enemies with the fire key.' },
  reinforce: { name: 'REINFORCEMENT', uses: 2, desc: 'Armour plate for soft walls and hatches. Stops bullets and regular explosives.' },
};

export const ARMOR_FACTOR = [1, 1.0, 0.87, 0.76];
export const SPEED_FACTOR = [1, 0.92, 1.0, 1.08];
export const ATTACKERS = Object.keys(OPERATORS).filter(k => OPERATORS[k].team === 0);
export const DEFENDERS = Object.keys(OPERATORS).filter(k => OPERATORS[k].team === 1);
