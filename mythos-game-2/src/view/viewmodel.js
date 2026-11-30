// First-person viewmodel: weapon + arms rig under the view camera with fully
// procedural animation (sway, bob, ADS, recoil, reloads, switch, melee, throws).
// It only reads the sim Soldier; the sim stays authoritative for gameplay.
import * as THREE from 'three';
import { buildWeaponModel } from './weaponmodels.js';
import { buildGadgetModel } from './gadgetmodels.js';
import { buildArms, HAND_POSES, ARM_STYLES } from './arms.js';
import { setBake } from './materials.js';
import { canvasTexture } from './textures.js';

const PI = Math.PI;
const HIP_FOV = 58;
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _m = new THREE.Matrix4();
const _tp = new THREE.Vector3(), _tq = new THREE.Quaternion();
const ZAXIS = new THREE.Vector3(0, 0, 1);
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const tri = (t) => t <= 0 || t >= 1 ? 0 : t < 0.4 ? t / 0.4 : 1 - (t - 0.4) / 0.6;   // fast back, slower return
const bell = (a, b, c, d, x) => sstep(a, b, x) * (1 - sstep(c, d, x));               // 0 -> 1 -> 0 envelope

// Per weapon-kind tuning. Positions are the weapon origin (grip) in camera space.
const KIND = {
  rifle: { hip: [0.1, -0.165, -0.36], hipRot: [0.05, 0.06, 0.0], adsFov: 42, kick: [0.5, 1.0, 0.5, 0.9], cyc: 0.07, flash: 1.0 },
  smg: { hip: [0.1, -0.155, -0.36], hipRot: [0.05, 0.06, 0.0], adsFov: 42, kick: [0.34, 0.65, 0.5, 0.8], cyc: 0.055, flash: 0.8 },
  shotgun: { hip: [0.1, -0.165, -0.35], hipRot: [0.05, 0.06, 0.0], adsFov: 42, kick: [1.7, 2.6, 0.6, 1.6], cyc: 0.09, flash: 1.5 },
  pistol: { hip: [0.074, -0.098, -0.4], hipRot: [0.0, 0.02, 0.0], adsFov: 48, kick: [0.55, 2.4, 0.7, 1.2], cyc: 0.06, flash: 0.75 },
};
const SIGHT_FOV = { scope25: 36, scope4: 34 };
const CLS_KICK = { dmr: [1.1, 1.6, 0.5, 1.2] };

// Hand attachment tables. rot = Euler (YXZ) of the hand root, pos = wrist position.
// Firing hand: relative to the weapon's handR anchor.
const RH = {
  rifle: { pos: [0.036, -0.03, 0.078], rot: [0.32, 0.38, -PI / 2 + 0.1] },
  pistol: { pos: [0.03, -0.022, 0.092], rot: [0.25, 0.36, -PI / 2 + 0.06] },
};
// Support hand: relative to the handL anchor, by grip kind.
const LH = {
  handguard: { pos: [-0.058, -0.03, 0.03], rot: [0.0, 0.0, 0.0], basis: 'under', yaw: 0.55, pose: 'support' },
  pump: { pos: [-0.058, -0.022, 0.03], rot: [0, 0, 0], basis: 'under', yaw: 0.55, pose: 'support' },
  angled: { pos: [-0.058, -0.03, 0.035], rot: [0, 0, 0], basis: 'under', yaw: 0.7, pose: 'support' },
  vertical: { pos: [-0.034, 0.012, 0.085], rot: [0.2, -0.4, PI / 2 - 0.1], pose: 'vgrip' },
  pistol: { pos: [-0.04, -0.016, 0.085], rot: [0.5, -0.5, PI / 2 - 0.25], pose: 'wrap' },
};

let flashTex = null;
function getFlashTex() {
  if (flashTex) return flashTex;
  flashTex = canvasTexture(128, (x, n) => {
    const c = n / 2; x.fillStyle = '#000'; x.fillRect(0, 0, n, n);
    x.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * PI * 2 + (i % 2) * 0.3, L = n * (0.3 + 0.2 * ((i * 37) % 5) / 5);
      const g = x.createLinearGradient(c, c, c + Math.cos(a) * L, c + Math.sin(a) * L);
      g.addColorStop(0, 'rgba(255,220,150,0.9)'); g.addColorStop(1, 'rgba(255,120,20,0)');
      x.strokeStyle = g; x.lineWidth = 9 + (i % 3) * 5; x.lineCap = 'round';
      x.beginPath(); x.moveTo(c, c); x.lineTo(c + Math.cos(a) * L, c + Math.sin(a) * L); x.stroke();
    }
    const g = x.createRadialGradient(c, c, 0, c, c, n * 0.3); g.addColorStop(0, 'rgba(255,250,230,1)'); g.addColorStop(0.4, 'rgba(255,190,90,0.7)'); g.addColorStop(1, 'rgba(255,120,20,0)');
    x.fillStyle = g; x.fillRect(0, 0, n, n);
  });
  return flashTex;
}

function spring(o, k, c, dt) { // damped spring toward 0
  let n = Math.max(1, Math.ceil(dt / 0.008)); const h = dt / n;
  while (n-- > 0) { o.v += (-k * o.x - c * o.v) * h; o.x += o.v * h; }
}

export class ViewModel {
  constructor(engine, materials, assets) {
    this.engine = engine; this.materials = materials; this.assets = assets;
    this.rig = new THREE.Group(); this.rig.name = 'viewmodel';
    engine.viewCamera.add(this.rig);
    this.holder = new THREE.Group(); this.rig.add(this.holder);
    this.guns = [null, null]; this.arms = null; this.mats = []; this.items = {};
    this.zoom = 1; this.visible = true; this.slot = -1; this.t = 0; this.adsE = 0; this._wasEmpty = false;
    // animation state
    this.bobPhase = 0; this.bobAmp = 0; this.sprintK = 0; this.lowerK = 0; this.reloadK = 0; this.swK = 0;
    this.lagX = 0; this.lagY = 0; this.prevH = 1.8; this.prevThrow = 0; this.prevMelee = 0; this.prevSwitch = 0;
    this.rz = { x: 0, v: 0 }; this.rp = { x: 0, v: 0 }; this.ry = { x: 0, v: 0 }; this.rr = { x: 0, v: 0 }; this.dip = { x: 0, v: 0 };
    this.boltT = 9; this.pumpT = 9; this.shotAge = 9; this.cylAngle = 0; this.cylTarget = 0; this.flashT = 0; this.trig = 0;
    this.act = null; this.actDur = 0.45; this.actEv = null; this.actEvT = -9; this.lhStable = 0; this.lhMode = '';
    this.lhPos = new THREE.Vector3(-0.1, -0.3, -0.2); this.lhQuat = new THREE.Quaternion();
    this.aimLocal = new THREE.Vector3(); this.muzzleLocal = new THREE.Vector3();
    // muzzle flash
    const fm = this.flashMat = new THREE.MeshBasicMaterial({ map: getFlashTex(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    fm.color.setRGB(5, 3.6, 2.2);
    this.flash = new THREE.Group(); this.flash.visible = false;
    const pg = new THREE.PlaneGeometry(1, 1);
    this.flashStar = new THREE.Mesh(pg, fm); this.flash.add(this.flashStar);
    this.flashA = new THREE.Mesh(pg, fm); this.flashA.rotation.y = PI / 2; this.flashA.position.z = -0.5; const fa = new THREE.Group(); fa.add(this.flashA); this.flash.add(fa); this.flashAG = fa;
    this.flashB = new THREE.Mesh(pg, fm); this.flashB.rotation.set(-PI / 2, 0, PI / 2); this.flashB.position.z = -0.5; const fb = new THREE.Group(); fb.add(this.flashB); this.flash.add(fb); this.flashBG = fb;
    this.flash.renderOrder = 8; this.flash.traverse(o => { o.renderOrder = 8; });
    this.holder.add(this.flash);
    this.flashScale = 1;
  }

  // (Re)build weapon + arm models for a soldier. opts: { sleeve, glove, palm }
  setLoadout(soldier, opts = {}) {
    this._clear();
    const mats = this.materials;
    for (let i = 0; i < 2; i++) {
      const wst = soldier.weapons[i]; if (!wst) continue;
      const m = buildWeaponModel(mats, wst.id, wst.stats.att, { lod: 0, lightGroup: 'vm' });
      m.group.visible = false; this.holder.add(m.group);
      m.group.updateMatrixWorld(true);
      const k = KIND[m.kind] || KIND.rifle;
      m.cfg = { ...k, kick: CLS_KICK[m.cls] || k.kick, adsFov: SIGHT_FOV[m.sightKind] || k.adsFov };
      m.aimLocal = m.group.worldToLocal(m.anchors.aim.getWorldPosition(new THREE.Vector3())).clone();
      m.muzzleLocal = m.group.worldToLocal(m.anchors.muzzle.getWorldPosition(new THREE.Vector3())).clone();
      m.rh = m.pistol ? RH.pistol : RH.rifle;
      m.lh = LH[m.gripKind] || LH.handguard;
      m.silent = wst.stats.silent; m.dim = wst.stats.dimFlash; m.zoom = wst.stats.zoom;
      m.shell = !!wst.stats.def.shellReload;
      this.guns[i] = m;
    }
    const style = { ...(ARM_STYLES[soldier.opId] || {}), ...opts, lightGroup: 'vm' };
    this.arms = buildArms(mats, style);
    this.holder.add(this.arms.R.root); this.rig.add(this.arms.L.root); this.rig.add(this.arms.L.forearm); this.rig.add(this.arms.R.forearm);
    // off-hand items
    const item = (kind, parent, pos, rot, scale = 1) => { const g = buildGadgetModel(mats, kind, { lightGroup: 'vm' }); g.position.set(pos[0], pos[1], pos[2]); g.rotation.set(rot[0], rot[1], rot[2], 'YXZ'); g.scale.setScalar(scale); g.visible = false; parent.add(g); this.items[kind] = g; return g; };
    const lh = this.arms.L.hand;
    item('knife', lh, [0.005, -0.03, -0.072], [0, -PI / 2, 0]);
    if (soldier.op && soldier.op.ability === 'launcher') item('launcher', lh, [0.0, -0.035, -0.07], [0, 0, -PI / 2]);
    if (soldier.op && soldier.op.ability === 'scanner') item('scanner', lh, [0.0, -0.04, -0.07], [-0.2, PI, PI / 2]);
    if (this.guns.some(g => g && g.shell)) item('shell', lh, [0.02, -0.03, -0.1], [0, -0.5, 0]);
    if (this.guns.some(g => g && g.revolver)) item('speedloader', lh, [0.02, -0.035, -0.095], [0, -0.3, 0]);
    this.mats.length = 0; const seen = new Set();
    this.rig.traverse(o => { if (o.isMesh && o.material.userData && o.material.userData.uBake && !seen.has(o.material)) { seen.add(o.material); this.mats.push(o.material); } o.frustumCulled = false; });
    this.slot = -1; this.swK = 1; this.act = null;
    this._select(soldier.slot || 0);
  }

  _clear() {
    for (const g of this.guns) if (g) { this.holder.remove(g.group); g.group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
    this.guns = [null, null];
    if (this.arms) for (const a of [this.arms.L, this.arms.R]) { for (const o of [a.root, a.forearm]) { if (o.parent) o.parent.remove(o); o.traverse(c => { if (c.geometry) c.geometry.dispose(); }); } }
    this.arms = null; this.items = {};
  }

  _select(slot) {
    this.slot = slot;
    for (let i = 0; i < 2; i++) if (this.guns[i]) this.guns[i].group.visible = i === slot;
    const g = this.guns[slot]; if (!g) return;
    this.aimLocal.copy(g.aimLocal); this.muzzleLocal.copy(g.muzzleLocal);
    this.flash.position.copy(g.muzzleLocal);
    this.flashScale = g.cfg.flash * (g.dim ? 0.42 : 1);
    const hr = g.anchors.handR.position, r = g.rh, R = this.arms.R.root;
    R.position.set(hr.x + r.pos[0], hr.y + r.pos[1], hr.z + r.pos[2]); R.rotation.set(r.rot[0], r.rot[1], r.rot[2], 'YXZ');
    // support hand base orientation
    const l = g.lh;
    if (l.basis === 'under') { _m.makeBasis(_v.set(0, 0, -1), _v2.set(0, -1, 0), _v3.set(-1, 0, 0)); g.lhQ = g.lhQ || new THREE.Quaternion(); g.lhQ.setFromRotationMatrix(_m); _q.setFromAxisAngle(_v.set(0, 1, 0), l.yaw); g.lhQ.premultiply(_q); }
    else { g.lhQ = g.lhQ || new THREE.Quaternion(); g.lhQ.setFromEuler(_e.set(l.rot[0], l.rot[1], l.rot[2], 'YXZ')); }
    this._resetParts(g);
    this.boltT = 9; this.pumpT = 9; this.lhStable = 0;
  }

  _resetParts(g) {
    for (const p of Object.values(g.parts)) { p.position.copy(p.userData.rest); p.rotation.set(0, 0, 0); p.visible = true; }
    this.cylAngle = this.cylTarget = 0;
  }

  onEvent(ev) {
    const g = this.guns[this.slot];
    switch (ev.type) {
      case 'shot': {
        if (!g) break;
        const k = g.cfg.kick, a = 1 - 0.45 * this.adsE;
        this.rz.v += k[0] * a; this.rp.v += k[1] * a * (0.85 + Math.random() * 0.3);
        this.ry.v += (Math.random() - 0.5) * k[2] * a; this.rr.v += (Math.random() - 0.5) * k[3] * a;
        this.boltT = 0; this.shotAge = 0; this.trig = 1;
        if (g.revolver) this.cylTarget += PI / 3;
        if (!g.silent) {
          this.flashT = 0.05; this.flash.visible = true;
          const s = this.flashScale * (0.8 + Math.random() * 0.5);
          this.flashStar.scale.setScalar(0.11 * s); this.flashStar.rotation.z = Math.random() * PI * 2;
          this.flashAG.rotation.z = Math.random() * PI; this.flashBG.rotation.z = this.flashAG.rotation.z;
          const L = 0.2 * s * (g.pump || g.kind === 'shotgun' ? 1.3 : 1);
          this.flashA.scale.set(L, 0.085 * s, 1); this.flashA.position.z = -L * 0.42; this.flashB.scale.set(L, 0.085 * s, 1); this.flashB.position.z = -L * 0.42;
        }
        break;
      }
      case 'pump': this.pumpT = -0.1; break;
      case 'dry': this.rr.v += 0.25; this.trig = 1; break;
      case 'mode': this.rr.v -= 0.5; break;
      case 'land': this.dip.v -= ev.hard ? 0.9 : 0.5; break;
      case 'jump': this.dip.v += 0.25; break;
      case 'throw': this.actEv = ev.kind === 'ram' ? 'launch' : 'throw'; this.actEvT = this.t; if (ev.kind === 'ram') { this.rz.v += 0.8; this.rp.v += 0.6; } break;
      case 'place': this.actEv = 'place'; this.actEvT = this.t; break;
      case 'melee': this.rr.v += 0.6; break;
      case 'reloadDone': case 'shell': break;
      default: break;
    }
  }

  // look = { dyaw, dpitch } this frame; opts = { bob }
  update(dt, s, look, opts) {
    const eng = this.engine, cam = eng.viewCamera;
    this.t += dt;
    if (!s || !s.alive || s.tool || !this.visible || !this.arms) { this.rig.visible = false; this.zoom += (1 - this.zoom) * Math.min(1, dt * 12); if (cam.fov !== HIP_FOV) { cam.fov = HIP_FOV; cam.updateProjectionMatrix(); } return; }
    this.rig.visible = true;
    if (s.slot !== this.slot && this.guns[s.slot]) this._select(s.slot);
    const g = this.guns[this.slot]; if (!g) return;
    const wst = s.weapons[this.slot], cfg = g.cfg, arms = this.arms;
    const k10 = 1 - Math.exp(-dt * 10), k16 = 1 - Math.exp(-dt * 16);
    // ---- smoothed drivers
    const a = s.ads, e = a * a * (3 - 2 * a); this.adsE = e;
    this.sprintK += ((s.sprinting ? 1 : 0) - this.sprintK) * (1 - Math.exp(-dt * 9));
    const busyLow = s.useT > 0 || s.vault ? 1 : 0;
    this.lowerK += (busyLow - this.lowerK) * k10;
    this.reloadK += ((wst.reloading ? 1 : 0) - this.reloadK) * (1 - Math.exp(-dt * (wst.reloading ? 14 : 9)));
    // weapon switch: lower -> swap -> raise
    let sw = 0;
    if (s.switchT > 0) { const d = s.switchDur || 0.6, up = d - 0.22; sw = s.switchT > up ? 1 - (s.switchT - up) / 0.22 : Math.max(0, s.switchT / Math.max(0.05, up)); }
    this.swK += (sw - this.swK) * (1 - Math.exp(-dt * 30));
    const swE = this.swK * this.swK * (3 - 2 * this.swK);
    // ---- bob / sway / idle
    const moving = s.onGround && !s.vault ? Math.min(1.7, s.speed / 3.5) : 0;
    this.bobPhase += s.speed * dt * 3.9;
    this.bobAmp += (moving - this.bobAmp) * k10;
    const bobScale = this.bobAmp * (1 - 0.88 * e) * (opts && opts.bob === false ? 0.4 : 1) * (1 + this.sprintK * 1.4);
    const bx = Math.sin(this.bobPhase) * 0.0052 * bobScale, by = -Math.abs(Math.cos(this.bobPhase)) * 0.0058 * bobScale + 0.003 * bobScale;
    const broll = Math.sin(this.bobPhase) * 0.012 * bobScale;
    if (look) { this.lagX += look.dyaw; this.lagY += look.dpitch; }
    const decay = Math.exp(-dt * 11); this.lagX *= decay; this.lagY *= decay;
    const swy = Math.max(-0.07, Math.min(0.07, this.lagX * 0.5)) * (1 - 0.75 * e), swp = Math.max(-0.05, Math.min(0.05, this.lagY * 0.5)) * (1 - 0.75 * e);
    const idle = 1 - 0.8 * e;
    const ix = (Math.sin(this.t * 1.13) * 0.0011 + Math.sin(this.t * 0.61) * 0.0008) * idle, iy = Math.sin(this.t * 1.71) * 0.0015 * idle;
    // ---- springs
    spring(this.rz, 300, 24, dt); spring(this.rp, 260, 22, dt); spring(this.ry, 220, 20, dt); spring(this.rr, 240, 18, dt); spring(this.dip, 130, 14, dt);
    const dH = (s.height - this.prevH) / Math.max(dt, 1e-3); this.prevH = s.height; this.dip.v += dH * dt * 1.6;
    // ---- reload / action poses (weights)
    const rl = wst.reloading ? 1 - wst.reloadT / Math.max(0.05, wst.reloadDur || 1) : 1;
    let tiltR = 0, tiltP = 0, tiltY = 0, raise = 0, cx = 0;
    if (this.reloadK > 0.001) {
      const w = this.reloadK;
      if (g.revolver) { tiltP = 0.42 * w * bell(0.05, 0.25, 0.7, 0.92, rl); tiltR = -0.3 * w; raise = 0.03 * w; cx = -0.03 * w; }
      else if (g.shell) { tiltR = -0.62 * w; tiltP = 0.1 * w; raise = 0.035 * w; cx = -0.025 * w; }
      else if (g.pistol) { tiltR = -0.28 * w; tiltP = 0.3 * w; raise = 0.03 * w; cx = -0.02 * w; }
      else { tiltR = -0.36 * w; tiltP = 0.2 * w; tiltY = 0.1 * w; raise = 0.035 * w; cx = -0.03 * w; }
    }
    // melee / throw / place / scan actions (driven by sim timers)
    if (s.throwT > 0 && this.prevThrow <= 0) { this.actDur = s.throwT; this.act = this.t - this.actEvT < 0.2 ? this.actEv : (s.op && s.op.ability === 'scanner' ? 'scan' : 'throw'); }
    this.prevThrow = s.throwT;
    let actQ = -1;
    if (s.meleeT > 0) { this.act = 'melee'; actQ = 1 - s.meleeT / 0.55; }
    else if (s.throwT > 0) actQ = 1 - s.throwT / Math.max(0.05, this.actDur);
    else if (this.act) this.act = null;
    const actW = actQ >= 0 ? Math.sin(Math.min(1, actQ) * PI) : 0;
    // ---- compose holder transform
    const hip = cfg.hip, hr = cfg.hipRot, sp = this.sprintK * (1 - e);
    let px = hip[0] + sp * -0.035, py = hip[1] + sp * -0.035, pz = hip[2] + sp * 0.03;
    let rx = hr[0] + sp * -0.3, ryw = hr[1] + sp * 0.62, rzz = hr[2] + sp * 0.22;
    // ads: move the aim point onto the camera axis, kill hip rotation
    px = lerp(px, -this.aimLocal.x, e); py = lerp(py, -this.aimLocal.y, e); pz = lerp(pz, -this.aimLocal.z, e);
    rx *= 1 - e; ryw *= 1 - e; rzz *= 1 - e;
    const low = Math.max(this.lowerK, swE);
    rx += -0.75 * low + tiltP + this.rp.x + swp * 0.6 - (this.act === 'melee' ? 0.12 * actW : 0) - ((this.act === 'place' || this.act === 'scan') ? 0.3 * actW : 0);
    ryw += 0.25 * this.lowerK + tiltY + this.ry.x - swy + (this.act === 'melee' ? -0.18 * actW : 0);
    rzz += tiltR + this.rr.x + broll - s.lean * 0.1 * (1 - 0.5 * e) + swy * 0.5;
    const ax = bx + ix + cx - swy * 0.012 + (this.act === 'melee' ? 0.05 * actW : 0);
    const ay = by + iy + raise - 0.16 * low + this.dip.x * 0.045 - swp * 0.01 - ((this.act === 'place' || this.act === 'scan') ? 0.06 * actW : 0) - (this.act === 'melee' ? 0.03 * actW : 0);
    const az = this.rz.x * 0.03 + 0.05 * low + (this.act === 'melee' ? 0.06 * actW : 0);
    this.holder.quaternion.setFromEuler(_e.set(rx, ryw, rzz, 'YXZ'));
    // rotate about the grip at the hip and about the eye point when aiming
    _v.copy(this.aimLocal).multiplyScalar(e); _v2.copy(_v).applyQuaternion(this.holder.quaternion);
    this.holder.position.set(px + _v.x - _v2.x + ax, py + _v.y - _v2.y + ay, pz + _v.z - _v2.z + az);
    // ---- fov + zoom
    const fov = lerp(HIP_FOV, cfg.adsFov, e);
    if (Math.abs(cam.fov - fov) > 0.02) { cam.fov = fov; cam.updateProjectionMatrix(); }
    this.zoom = 1 + (g.zoom - 1) * e;
    // ---- moving parts
    const P = g.parts;
    this.boltT += dt; this.shotAge += dt; this.pumpT += dt;
    const locked = wst.ammo === 0 && !g.revolver && !g.pump && this.shotAge < 30 && !(wst.reloading && rl > 0.82);
    let boltOff = g.boltTravel * tri(this.boltT / cfg.cyc);
    if (locked && this.boltT > cfg.cyc * 0.4 && g.boltTravel > 0) boltOff = g.boltTravel * (g.pistol ? 1 : 0.9);
    let chargeOff = 0, magY = 0, magZ = 0, magRot = 0, magVis = true, crane = 0;
    if (wst.reloading && !g.shell) {
      if (g.revolver) { crane = bell(0.08, 0.2, 0.78, 0.88, rl); }
      else {
        const out = sstep(0.12, 0.3, rl), back = sstep(0.42, 0.62, rl);
        const down = out * (1 - back);
        magY = -0.3 * down; magZ = (g.magInGrip ? 0.0 : 0.035) * down; magRot = (g.magInGrip ? 0 : 0.25) * down;
        if (rl > 0.6 && rl < 0.68) raise += 0.006 * Math.sin((rl - 0.6) / 0.08 * PI);
        // empty reload: rack the charging handle / release the slide
        chargeOff = bell(0.76, 0.82, 0.84, 0.88, rl) * (wst.shotsFired >= 0 ? 1 : 0) * (this._wasEmpty ? 1 : 0);
        if (this._wasEmpty && !g.pistol && rl > 0.76 && rl < 0.88) boltOff = Math.max(boltOff, g.boltTravel * chargeOff);
      }
    }
    if (!wst.reloading) this._wasEmpty = wst.ammo === 0; else if (rl < 0.05) this._wasEmpty = this._wasEmpty || wst.ammo === 0;
    if (P.bolt) P.bolt.position.z = P.bolt.userData.rest.z + boltOff;
    if (P.slide) P.slide.position.z = P.slide.userData.rest.z + boltOff;
    if (P.charge) P.charge.position.z = P.charge.userData.rest.z + chargeOff * 0.055;
    if (P.mag) { P.mag.position.y = P.mag.userData.rest.y + magY; P.mag.position.z = P.mag.userData.rest.z + magZ; P.mag.rotation.x = magRot; P.mag.visible = magVis; }
    this.trig += (0 - this.trig) * (1 - Math.exp(-dt * 14));
    if (P.trigger) P.trigger.rotation.x = -0.35 * Math.min(1, this.trig * 1.5);
    if (P.pump) P.pump.position.z = P.pump.userData.rest.z + 0.078 * bell(0.0, 0.12, 0.16, 0.3, this.pumpT);
    if (P.crane) P.crane.rotation.z = crane * 1.25;
    if (P.cylinder) { this.cylAngle += (this.cylTarget - this.cylAngle) * (1 - Math.exp(-dt * 40)); P.cylinder.rotation.z = this.cylAngle + (crane > 0.5 ? this.t * 0 : 0); }
    if (P.hammer) P.hammer.rotation.x = 0.5 * tri(Math.min(1, this.shotAge / 0.12));
    // ---- muzzle flash
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.flash.visible = false; }
    // ---- hands
    this.holder.updateMatrixWorld(true);
    arms.R.blendPose(this.shotAge < 0.25 ? HAND_POSES.trigger : HAND_POSES.grip, k16);
    this._leftHand(dt, s, g, wst, rl, actQ);
    // forearms: from the wrists toward the (off-screen) elbows
    this._forearm(arms.R, 0.27, -0.44, 0.24);
    this._forearm(arms.L, -0.3, -0.46, 0.22);
    // ---- sun + environment in camera space
    const wc = eng.camera;
    if (eng.sunDir) { _v.copy(eng.sunDir).transformDirection(wc.matrixWorldInverse); eng.viewSun.position.copy(_v).multiplyScalar(10); eng.viewSun.target.position.set(0, 0, 0); }
    _m.extractRotation(wc.matrixWorld); _e.setFromRotationMatrix(_m, 'XYZ');
    eng.viewScene.environmentRotation.set(-_e.x, -_e.y, -_e.z, 'XYZ');
  }

  // Support hand target (rig space) for the current activity, then smooth toward it.
  _leftHand(dt, s, g, wst, rl, actQ) {
    const L = this.arms.L, it = this.items;
    let mode = 'support', pose = HAND_POSES[g.lh.pose] || HAND_POSES.support, rate = 24, show = null;
    // default: on the weapon
    this._anchor(g.anchors.handL, g.lh.pos, g.lhQ);
    if (this.act === 'melee') {
      mode = 'melee'; pose = HAND_POSES.knife; show = 'knife'; rate = 40;
      const q = Math.min(1, actQ), sw = sstep(0.18, 0.5, q), out = bell(0.05, 0.3, 0.6, 1.0, q);
      _tp.set(lerp(-0.2, 0.1, sw), -0.13 + 0.05 * out, -0.2 - 0.32 * out);
      _tq.setFromEuler(_e.set(-0.15, PI / 2 + lerp(0.5, -0.5, sw), -0.5 + sw * 0.5, 'YXZ'));
    } else if (this.act === 'throw') {
      mode = 'throw'; pose = HAND_POSES.relaxed; rate = 36;
      const q = Math.min(1, actQ), f = sstep(0.0, 0.35, q) * (1 - sstep(0.55, 1, q));
      _tp.set(lerp(-0.2, -0.06, f), lerp(-0.2, 0.02, f), lerp(-0.12, -0.5, f));
      _tq.setFromEuler(_e.set(lerp(0.9, -0.5, f), 0.3, 0.6, 'YXZ'));
    } else if (this.act === 'place' || this.act === 'scan' || this.act === 'launch') {
      mode = this.act; rate = 26;
      const q = Math.min(1, actQ), f = bell(0.0, 0.25, 0.7, 1.0, q);
      if (this.act === 'place') { pose = HAND_POSES.push; _tp.set(lerp(-0.2, -0.04, f), lerp(-0.3, -0.1, f), lerp(-0.15, -0.46, f)); _tq.setFromEuler(_e.set(1.2, 0.2, 0.3, 'YXZ')); }
      else if (this.act === 'scan') { pose = HAND_POSES.pinch; show = 'scanner'; _tp.set(lerp(-0.22, -0.1, f), lerp(-0.34, -0.12, f), lerp(-0.15, -0.36, f)); _tq.setFromEuler(_e.set(0.5, -0.3, PI / 2 - 0.2, 'YXZ')); }
      else { pose = HAND_POSES.vgrip; show = 'launcher'; _tp.set(lerp(-0.2, -0.11, f), lerp(-0.32, -0.15, f), lerp(-0.1, -0.3, f) + this.rz.x * 0.04); _tq.setFromEuler(_e.set(0.1 + this.rp.x * 0.5, -0.05, PI / 2, 'YXZ')); }
    } else if (s.useT > 0) {
      mode = 'use'; pose = HAND_POSES.relaxed; rate = 14;
      _tp.set(-0.07 + Math.sin(this.t * 7) * 0.02, -0.13 + Math.sin(this.t * 9.3) * 0.018, -0.42);
      _tq.setFromEuler(_e.set(0.9, 0.3, 0.4 + Math.sin(this.t * 7) * 0.1, 'YXZ'));
    } else if (wst.reloading) {
      rate = 22;
      if (g.shell) {
        mode = 'shell'; pose = HAND_POSES.pinch;
        const ins = sstep(0.3, 0.72, rl), wd = sstep(0.78, 1, rl);
        this._apos(g.anchors.port);
        _v.set(-0.03 - 0.03 * wd, -0.075 + 0.045 * ins - 0.04 * wd, 0.1 - 0.06 * ins + 0.05 * wd).applyQuaternion(_q2); _tp.add(_v);
        _tq.copy(_q2).multiply(g.lhQ);
        if (rl < 0.7) show = 'shell';
      } else if (g.revolver) {
        if (rl > 0.3 && rl < 0.8) {
          mode = 'loader'; pose = HAND_POSES.pinch; const f = bell(0.3, 0.5, 0.62, 0.8, rl);
          this._apos(g.anchors.mag);
          _v.set(-0.05 - 0.12 * (1 - f), -0.03 - 0.2 * (1 - f), 0.1).applyQuaternion(_q2); _tp.add(_v);
          _tq.copy(_q2).multiply(_q.setFromEuler(_e.set(0.2, -0.4, PI / 2 - 0.3, 'YXZ')));
          if (rl < 0.66) show = 'speedloader';
        } else if (rl <= 0.3) { mode = 'away'; pose = HAND_POSES.relaxed; _tp.set(-0.16, -0.36, -0.12); _tq.setFromEuler(_e.set(0.4, -0.3, 1.0, 'YXZ')); }
      } else if (rl > 0.07 && rl < 0.68) {
        // hold the magazine: follows the mag part through removal and insertion
        mode = 'mag'; pose = HAND_POSES.pinch;
        this._apos(g.anchors.mag);
        _v.set(-0.045, -0.035, 0.07).applyQuaternion(_q2); _tp.add(_v);
        _tq.copy(_q2).multiply(_q.setFromEuler(_e.set(0.35, -0.5, PI / 2 - 0.35, 'YXZ')));
      } else if (rl >= 0.72 && rl < 0.92 && this._wasEmpty) {
        mode = 'charge'; pose = HAND_POSES.pinch;
        const an = g.anchors.charge || g.parts.charge || g.parts.slide || g.anchors.eject;
        this._apos(an);
        _v.set(g.pistol ? -0.03 : -0.04, g.pistol ? 0.03 : 0.0, 0.07).applyQuaternion(_q2); _tp.add(_v);
        _tq.copy(_q2).multiply(_q.setFromEuler(_e.set(0.1, -0.7, PI / 2 - 0.9, 'YXZ')));
      }
    }
    for (const k in it) it[k].visible = k === show;
    if (mode !== this.lhMode) { this.lhMode = mode; this.lhStable = 0; } else this.lhStable += dt;
    const snap = mode === 'support' && this.lhStable > 0.28;
    const k = snap ? 1 : 1 - Math.exp(-dt * rate);
    this.lhPos.lerp(_tp, k); this.lhQuat.slerp(_tq, k);
    L.root.position.copy(this.lhPos); L.root.quaternion.copy(this.lhQuat);
    L.blendPose(pose, 1 - Math.exp(-dt * 18));
  }

  _anchor(anchor, off, quat) {
    this._apos(anchor);
    _tq.copy(_q2).multiply(quat);
    _v.set(off[0], off[1], off[2]).applyQuaternion(_q2); _tp.add(_v);
  }
  // anchor position in rig space -> _tp, holder orientation -> _q2
  _apos(anchor) { anchor.getWorldPosition(_tp); this.rig.worldToLocal(_tp); _q2.copy(this.holder.quaternion); }

  _forearm(arm, ex, ey, ez) {
    arm.root.getWorldPosition(_v); this.rig.worldToLocal(_v);
    arm.forearm.position.copy(_v);
    _v2.set(ex + _v.x * 0.35, ey + _v.y * 0.3, ez + _v.z * 0.25).sub(_v).normalize();
    arm.forearm.quaternion.setFromUnitVectors(ZAXIS, _v2);
  }

  // World-scene point that overlaps the given view-scene anchor on screen.
  _toWorld(obj, out) {
    const vc = this.engine.viewCamera, wc = this.engine.camera;
    obj.getWorldPosition(out); vc.worldToLocal(out);                    // view-camera space
    const depth = Math.max(0.05, -out.z);
    const tv = Math.tan(vc.fov * PI / 360), tw = Math.tan(wc.fov * PI / 360);
    const nx = out.x / (depth * tv * vc.aspect), ny = out.y / (depth * tv);
    out.set(nx * depth * tw * wc.aspect, ny * depth * tw, -depth);
    return out.applyMatrix4(wc.matrixWorld);
  }
  muzzleWorld(out) { const g = this.guns[this.slot]; if (!g) return out.setFromMatrixPosition(this.engine.camera.matrixWorld); return this._toWorld(g.anchors.muzzle, out); }
  ejectWorld(out) { const g = this.guns[this.slot]; if (!g) return out.setFromMatrixPosition(this.engine.camera.matrixWorld); return this._toWorld(g.anchors.eject, out); }
  laserWorld(out) { const g = this.guns[this.slot]; if (!g) return out.setFromMatrixPosition(this.engine.camera.matrixWorld); return this._toWorld(g.anchors.laser, out); }

  // Probe lighting for every viewmodel material; sunVis scales the direct sun.
  setLight(r, g, b, sky, sunVis = 1) {
    const a = 0.15 + 0.85 * sky;
    for (let i = 0; i < this.mats.length; i++) setBake(this.mats[i], r, g, b, a);
    this.engine.viewSun.intensity = this.engine.sun.intensity * sunVis;
  }

  get flashing() { return this.flashT > 0; }
  setVisible(v) { this.visible = v; if (!v) this.rig.visible = false; }

  dispose() {
    this._clear();
    this.flash.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    this.flashMat.dispose();
    if (this.rig.parent) this.rig.parent.remove(this.rig);
  }
}
