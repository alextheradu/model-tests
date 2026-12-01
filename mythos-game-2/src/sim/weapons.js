// Weapon + attachment definitions and stat resolution. All names are fictional.
// Damage is against a 100 HP soldier; head shots are lethal unless noted.

export const WEAPONS = {
  // --- assault rifles
  ar_sentinel: {
    name: 'MK4 SENTINEL', cls: 'ar', slot: 0, desc: 'Balanced 5.56 carbine. Predictable climb, dependable at every range.',
    dmg: 41, rpm: 720, mag: 30, reserve: 150, reload: 2.3, reloadEmpty: 2.8, modes: ['auto', 'burst', 'semi'],
    range: [20, 40], minDmg: 0.6, vel: 880, recoilV: 0.95, recoilH: 0.32, recoilRecover: 7, spreadHip: 2.6, spreadAds: 0.08, bloom: 0.22,
    adsTime: 0.3, mobility: 0.95, equip: 0.55, pen: 1.0, pellets: 1, sightHeight: 0.062, sound: 'ar_mid',
    sights: ['iron', 'reflex', 'holo', 'scope25'], barrels: ['none', 'suppressor', 'compensator', 'flash'], grips: ['none', 'vertical', 'angled'], unders: ['none', 'laser'],
  },
  ar_harrier: {
    name: 'VK-12 HARRIER', cls: 'ar', slot: 0, desc: 'Heavy 7.62 battle rifle. Hits hard, kicks harder, slower cyclic rate.',
    dmg: 49, rpm: 600, mag: 25, reserve: 125, reload: 2.6, reloadEmpty: 3.1, modes: ['auto', 'semi'],
    range: [24, 45], minDmg: 0.65, vel: 760, recoilV: 1.35, recoilH: 0.5, recoilRecover: 6, spreadHip: 3.0, spreadAds: 0.07, bloom: 0.3,
    adsTime: 0.36, mobility: 0.9, equip: 0.6, pen: 1.3, pellets: 1, sightHeight: 0.064, sound: 'ar_heavy',
    sights: ['iron', 'reflex', 'holo', 'scope25'], barrels: ['none', 'suppressor', 'compensator', 'flash'], grips: ['none', 'vertical', 'angled'], unders: ['none', 'laser'],
  },
  ar_lynx: {
    name: 'LX-556 LYNX', cls: 'ar', slot: 0, desc: 'Bullpup with a blistering fire rate. Lower damage per round, wild horizontal drift.',
    dmg: 35, rpm: 860, mag: 30, reserve: 150, reload: 2.5, reloadEmpty: 3.0, modes: ['auto', 'semi'],
    range: [18, 36], minDmg: 0.6, vel: 900, recoilV: 0.85, recoilH: 0.55, recoilRecover: 8, spreadHip: 2.4, spreadAds: 0.09, bloom: 0.2,
    adsTime: 0.27, mobility: 0.97, equip: 0.5, pen: 0.9, pellets: 1, sightHeight: 0.075, sound: 'ar_light',
    sights: ['iron', 'reflex', 'holo', 'scope25'], barrels: ['none', 'suppressor', 'compensator', 'flash'], grips: ['none', 'vertical', 'angled'], unders: ['none', 'laser'],
  },
  // --- submachine guns
  smg_wasp: {
    name: 'S9 WASP', cls: 'smg', slot: 0, desc: 'Compact 9mm buzzsaw. Shreds up close, falls off fast.',
    dmg: 27, rpm: 950, mag: 32, reserve: 160, reload: 1.9, reloadEmpty: 2.3, modes: ['auto', 'semi'],
    range: [12, 26], minDmg: 0.55, vel: 400, recoilV: 0.6, recoilH: 0.42, recoilRecover: 9, spreadHip: 2.0, spreadAds: 0.12, bloom: 0.14,
    adsTime: 0.22, mobility: 1.0, equip: 0.42, pen: 0.6, pellets: 1, sightHeight: 0.058, sound: 'smg_fast',
    sights: ['iron', 'reflex', 'holo'], barrels: ['none', 'suppressor', 'compensator', 'flash'], grips: ['none', 'vertical', 'angled'], unders: ['none', 'laser'],
  },
  smg_thumper: {
    name: 'UK-45 THUMPER', cls: 'smg', slot: 0, desc: '.45 subgun. Slow, steady and controllable with real stopping power.',
    dmg: 36, rpm: 620, mag: 25, reserve: 125, reload: 2.1, reloadEmpty: 2.5, modes: ['auto', 'burst', 'semi'],
    range: [14, 28], minDmg: 0.6, vel: 320, recoilV: 0.7, recoilH: 0.24, recoilRecover: 8, spreadHip: 2.1, spreadAds: 0.11, bloom: 0.16,
    adsTime: 0.24, mobility: 0.98, equip: 0.45, pen: 0.7, pellets: 1, sightHeight: 0.06, sound: 'smg_heavy',
    sights: ['iron', 'reflex', 'holo'], barrels: ['none', 'suppressor', 'compensator', 'flash'], grips: ['none', 'vertical', 'angled'], unders: ['none', 'laser'],
  },
  // --- shotguns
  sg_breacher: {
    name: 'M12 BREACHER', cls: 'sg', slot: 0, desc: 'Pump-action 12 gauge. Opens soft walls and anyone standing behind them.',
    dmg: 17, rpm: 78, mag: 7, reserve: 35, reload: 0.55, reloadEmpty: 0.55, shellReload: true, modes: ['pump'],
    range: [6, 14], minDmg: 0.2, vel: 380, recoilV: 3.4, recoilH: 0.9, recoilRecover: 5, spreadHip: 3.6, spreadAds: 3.0, bloom: 0,
    adsTime: 0.3, mobility: 0.94, equip: 0.55, pen: 0.5, pellets: 9, sightHeight: 0.05, sound: 'sg_pump', carve: 0.11, frameDmg: 90,
    sights: ['iron', 'reflex', 'holo'], barrels: ['none', 'suppressor', 'choke'], grips: ['none', 'vertical', 'angled'], unders: ['none', 'laser'],
  },
  sg_riot: {
    name: 'SA-8 RIOT', cls: 'sg', slot: 0, desc: 'Semi-automatic 12 gauge with a box magazine. Fast follow-ups, wider pattern.',
    dmg: 13, rpm: 230, mag: 8, reserve: 40, reload: 2.4, reloadEmpty: 2.9, modes: ['semi'],
    range: [5, 12], minDmg: 0.2, vel: 360, recoilV: 2.6, recoilH: 1.0, recoilRecover: 6, spreadHip: 4.4, spreadAds: 3.8, bloom: 0,
    adsTime: 0.28, mobility: 0.95, equip: 0.5, pen: 0.45, pellets: 8, sightHeight: 0.055, sound: 'sg_semi', carve: 0.1, frameDmg: 70,
    sights: ['iron', 'reflex', 'holo'], barrels: ['none', 'suppressor', 'choke'], grips: ['none', 'vertical', 'angled'], unders: ['none', 'laser'],
  },
  // --- marksman rifles
  dmr_longbow: {
    name: 'DMR-14 LONGBOW', cls: 'dmr', slot: 0, desc: 'Semi-automatic marksman rifle. Two rounds to the chest ends any argument.',
    dmg: 64, rpm: 380, mag: 15, reserve: 75, reload: 2.7, reloadEmpty: 3.2, modes: ['semi'],
    range: [40, 80], minDmg: 0.8, vel: 850, recoilV: 2.2, recoilH: 0.4, recoilRecover: 5.5, spreadHip: 4.2, spreadAds: 0.03, bloom: 0.5,
    adsTime: 0.4, mobility: 0.88, equip: 0.65, pen: 1.6, pellets: 1, sightHeight: 0.066, sound: 'dmr', carve: 0.045,
    sights: ['iron', 'reflex', 'holo', 'scope25', 'scope4'], barrels: ['none', 'suppressor', 'compensator', 'flash'], grips: ['none', 'vertical', 'angled'], unders: ['none', 'laser'],
  },
  // --- pistols
  p_guardian: {
    name: 'P9 GUARDIAN', cls: 'pistol', slot: 1, desc: 'Service 9mm. Light, accurate and always there when the primary runs dry.',
    dmg: 38, rpm: 420, mag: 15, reserve: 60, reload: 1.5, reloadEmpty: 1.8, modes: ['semi'],
    range: [14, 28], minDmg: 0.6, vel: 380, recoilV: 1.3, recoilH: 0.3, recoilRecover: 9, spreadHip: 1.6, spreadAds: 0.12, bloom: 0.3,
    adsTime: 0.16, mobility: 1.03, equip: 0.3, pen: 0.5, pellets: 1, sightHeight: 0.034, sound: 'pistol',
    sights: ['iron', 'reflex'], barrels: ['none', 'suppressor', 'compensator'], grips: ['none'], unders: ['none', 'laser'],
  },
  p_marshal: {
    name: 'R6 MARSHAL', cls: 'pistol', slot: 1, desc: 'Six-shot .44 revolver. Monstrous damage, punches through cover, slow to load.',
    dmg: 74, rpm: 170, mag: 6, reserve: 30, reload: 2.6, reloadEmpty: 2.6, modes: ['semi'],
    range: [18, 34], minDmg: 0.7, vel: 430, recoilV: 4.2, recoilH: 0.7, recoilRecover: 5, spreadHip: 2.0, spreadAds: 0.1, bloom: 0.8,
    adsTime: 0.2, mobility: 1.0, equip: 0.38, pen: 1.4, pellets: 1, sightHeight: 0.038, sound: 'revolver', carve: 0.045,
    sights: ['iron', 'reflex'], barrels: ['none'], grips: ['none'], unders: ['none', 'laser'],
  },
  p_stinger: {
    name: 'MP-5 STINGER', cls: 'pistol', slot: 1, desc: 'Machine pistol. A full-auto backup that empties itself in under a second.',
    dmg: 24, rpm: 1050, mag: 20, reserve: 80, reload: 1.7, reloadEmpty: 2.0, modes: ['auto', 'semi'],
    range: [9, 20], minDmg: 0.5, vel: 360, recoilV: 1.0, recoilH: 0.7, recoilRecover: 8, spreadHip: 2.6, spreadAds: 0.2, bloom: 0.16,
    adsTime: 0.18, mobility: 1.02, equip: 0.34, pen: 0.45, pellets: 1, sightHeight: 0.036, sound: 'mpistol',
    sights: ['iron', 'reflex'], barrels: ['none', 'suppressor', 'compensator'], grips: ['none'], unders: ['none', 'laser'],
  },
};

export const WEAPON_CLASSES = { ar: 'ASSAULT RIFLE', smg: 'SUBMACHINE GUN', sg: 'SHOTGUN', dmr: 'MARKSMAN RIFLE', pistol: 'SIDEARM' };

export const ATTACHMENTS = {
  sight: {
    iron: { name: 'IRON SIGHTS', desc: 'Factory sights. Fastest aim, widest view.', zoom: 1.12, ads: 0.92 },
    reflex: { name: 'RX-1 REFLEX', desc: 'Open red dot. Clean sight picture.', zoom: 1.2, ads: 1.0 },
    holo: { name: 'HV HOLOGRAPHIC', desc: 'Ring reticle in a boxed window. Slightly more zoom.', zoom: 1.35, ads: 1.04 },
    scope25: { name: 'TA-25 PRISM 2.5x', desc: 'Magnified prism optic. Slower to aim, less awareness.', zoom: 2.5, ads: 1.22 },
    scope4: { name: 'LR-4 SCOPE 4x', desc: 'Long range glass for marksman rifles.', zoom: 4.0, ads: 1.4 },
  },
  barrel: {
    none: { name: 'STANDARD MUZZLE', desc: 'No muzzle device.' },
    suppressor: { name: 'SUPPRESSOR', desc: 'Quiet shots, no tracer, hidden muzzle flash. -12% damage.', dmg: 0.88, silent: true, recoilV: 0.94 },
    compensator: { name: 'COMPENSATOR', desc: 'Vents gas sideways. -35% horizontal recoil.', recoilH: 0.65 },
    flash: { name: 'FLASH HIDER', desc: 'Tames the first shots. -22% vertical recoil, less flash.', recoilV: 0.78, dimFlash: true },
    choke: { name: 'FULL CHOKE', desc: 'Tighter pellet pattern, longer effective range.', spread: 0.68, range: 1.25 },
  },
  grip: {
    none: { name: 'NO GRIP', desc: 'Bare handguard.' },
    vertical: { name: 'VERTICAL GRIP', desc: '-20% vertical recoil.', recoilV: 0.8 },
    angled: { name: 'ANGLED GRIP', desc: '30% faster aim down sights.', ads: 0.7 },
  },
  under: {
    none: { name: 'NO ACCESSORY', desc: 'Empty rail.' },
    laser: { name: 'LASER MODULE', desc: '-45% hip-fire spread. The beam is visible to enemies.', hip: 0.55, laser: true },
  },
};

export const DEFAULT_ATT = { sight: 'reflex', barrel: 'none', grip: 'none', under: 'none' };

export function allowedAtt(wid, type) {
  const w = WEAPONS[wid];
  return w[{ sight: 'sights', barrel: 'barrels', grip: 'grips', under: 'unders' }[type]] || ['none'];
}

export function sanitizeAtt(wid, att) {
  const out = {};
  for (const t of ['sight', 'barrel', 'grip', 'under']) {
    const al = allowedAtt(wid, t);
    out[t] = att && al.includes(att[t]) ? att[t] : (al.includes(DEFAULT_ATT[t]) ? DEFAULT_ATT[t] : al[0]);
  }
  return out;
}

// Resolve final stats for a weapon + attachments.
export function weaponStats(wid, att) {
  const b = WEAPONS[wid];
  const a = sanitizeAtt(wid, att);
  const s = ATTACHMENTS.sight[a.sight], br = ATTACHMENTS.barrel[a.barrel], g = ATTACHMENTS.grip[a.grip], u = ATTACHMENTS.under[a.under];
  return {
    id: wid, att: a, def: b,
    dmg: b.dmg * (br.dmg || 1),
    interval: 60 / b.rpm,
    mag: b.mag, reserve: b.reserve,
    recoilV: b.recoilV * (br.recoilV || 1) * (g.recoilV || 1),
    recoilH: b.recoilH * (br.recoilH || 1),
    spreadHip: b.spreadHip * (u.hip || 1) * (b.pellets > 1 ? (br.spread || 1) : 1),
    spreadAds: b.spreadAds * (b.pellets > 1 ? (br.spread || 1) : 1),
    adsTime: b.adsTime * s.ads * (g.ads || 1),
    zoom: s.zoom,
    silent: !!br.silent, dimFlash: !!br.dimFlash || !!br.silent, laser: !!u.laser,
    range0: b.range[0] * (br.range || 1), range1: b.range[1] * (br.range || 1),
  };
}

export function makeWeaponState(wid, att) {
  const st = weaponStats(wid, att);
  return {
    id: wid, stats: st, ammo: st.mag, reserve: st.reserve, cool: 0, reloadT: 0, reloading: false,
    modeIdx: 0, burstLeft: 0, bloom: 0, shotIdx: 0, lastShot: -9, pumpT: 0, triggerHeld: false, shotsFired: 0,
  };
}

// Deterministic recoil pattern: climbs, then settles into a side-to-side weave.
export function recoilKick(st, idx, out) {
  const d = st.def;
  const climb = idx < 8 ? 1 : 0.55;
  const first = idx === 0 ? 1.25 : 1;
  out.v = st.recoilV * climb * first * 0.0105;
  const weave = Math.sin(idx * 0.9 + (d.rpm % 7)) * 0.7 + Math.sin(idx * 2.3) * 0.3;
  out.h = st.recoilH * weave * 0.008 * (idx < 3 ? 0.4 : 1);
  return out;
}
