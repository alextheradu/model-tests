// Exterior backdrop scene: used behind the main menu and for the final
// extraction cinematic (pod launch and the loss of Meridian Station).

import * as THREE from 'three';
import { SpaceEnvironment, stationModel, SUN_DIR } from './world/space.js';
import { Kit } from './world/geokit.js';
import { makeSpriteTexture } from './world/textures.js';

export class Backdrop {
  constructor(game) {
    this.game = game; this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0x000000);
    this.camera = new THREE.PerspectiveCamera(46, 1, 1, 8000);
    this.space = new SpaceEnvironment(3, { ships: true }); this.scene.add(this.space.group);
    this.station = stationModel(this.space.M); this.station.rotation.set(0.5, 0, 0.35); this.scene.add(this.station);
    const sun = new THREE.DirectionalLight(0xfff0dc, 3.4); sun.position.copy(SUN_DIR).multiplyScalar(500); this.scene.add(sun);
    this.scene.add(new THREE.HemisphereLight(0x6a9ac0, 0x141824, 1.1));
    this.t = 0; this.mode = 'menu'; this.sprite = makeSpriteTexture('spark'); this.blasts = []; this.ending = null;
    const k = new Kit(); k.cyl(1.3, 3.2, 0, 0, 0, 'hull', { axis: 'z', seg: 14, color: 0xd9dde2 }); k.sph(1.3, 0, 0, 1.6, 'hull', { seg: 14, sz: 0.6, color: 0xd9dde2 }); k.cyl(0.9, 0.6, 0, 0, -1.8, 'dark', { axis: 'z', seg: 12 }); k.cyl(0.7, 0.2, 0, 0, -2.15, 'glow', { axis: 'z', seg: 12, color: 0x60c8ff }); k.box(0.2, 0.2, 0.2, 0, 1.36, 0, 'glow', { color: 0xff2010 });
    this.pod = k.toGroup(this.space.M, { castShadow: false }); this.pod.visible = false; this.scene.add(this.pod);
    this.trail = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.sprite, color: new THREE.Color(1.5, 3, 5), blending: THREE.AdditiveBlending, depthWrite: false })); this.trail.scale.setScalar(9); this.pod.add(this.trail); this.trail.position.z = -3.4;
  }
  resize(aspect) { this.camera.aspect = aspect; this.camera.updateProjectionMatrix(); }
  blast(pos, size, color, life) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.sprite, color: new THREE.Color(color).multiplyScalar(6), blending: THREE.AdditiveBlending, depthWrite: false }));
    s.position.copy(pos); this.scene.add(s); this.blasts.push({ s, size, life, max: life });
  }
  startEnding(onDone) {
    this.mode = 'ending'; this.ending = { t: 0, onDone, next: 2.6, blown: false, done: false }; this.pod.visible = true; this.station.visible = true; this.camera.fov = 52; this.camera.updateProjectionMatrix();
    this.dir = new THREE.Vector3(-0.55, 0.12, 0.83).normalize();
  }
  update(dt) {
    this.t += dt; const t = this.t, cam = this.camera;
    this.space.update(dt);
    for (const [i, r] of this.station.userData.rings.entries()) r.rotation.y += dt * (i ? -0.07 : 0.05);
    for (let i = this.blasts.length - 1; i >= 0; i--) { const b = this.blasts[i]; b.life -= dt; const k = 1 - b.life / b.max; b.s.scale.setScalar(b.size * (0.3 + k * 1.4)); b.s.material.opacity = 1 - k * k; if (b.life <= 0) { this.scene.remove(b.s); b.s.material.dispose(); this.blasts.splice(i, 1); } }
    if (this.mode === 'menu') {
      const a = t * 0.02 + 0.6, R = 330;
      cam.position.set(Math.cos(a) * R, 60 + Math.sin(t * 0.05) * 30, Math.sin(a) * R);
      const right = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
      cam.lookAt(right.multiplyScalar(115).add(new THREE.Vector3(0, 20, 0)));      // keep the station right of the menu
      return;
    }
    const e = this.ending; if (!e) return; e.t += dt;
    const d = 105 + e.t * 30 + e.t * e.t * 3;
    this.pod.position.copy(this.dir).multiplyScalar(d); this.pod.lookAt(this.dir.clone().multiplyScalar(d + 10)); this.pod.rotation.z += Math.sin(e.t * 0.7) * 0.004;
    this.trail.scale.setScalar(8 + Math.sin(t * 40) * 1.5);
    const side = new THREE.Vector3().crossVectors(this.dir, new THREE.Vector3(0, 1, 0)).normalize();
    cam.position.copy(this.dir).multiplyScalar(d + 13).addScaledVector(side, 5.5).add(new THREE.Vector3(0, 2.6, 0));
    const shake = e.blown ? Math.max(0, 1 - (e.t - 6.2) / 2.5) * 0.6 : 0;
    cam.lookAt(this.dir.clone().multiplyScalar(d * 0.5).addScaledVector(side, -3).add(new THREE.Vector3((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, 0)));
    if (!e.blown && e.t > e.next) {
      e.next = e.t + 0.12 + Math.random() * 0.4;
      const p = new THREE.Vector3((Math.random() - 0.5) * 90, (Math.random() - 0.5) * 150, (Math.random() - 0.5) * 90).applyEuler(this.station.rotation);
      this.blast(p, 18 + Math.random() * 30, Math.random() < 0.5 ? 0xff7a30 : 0xffd090, 0.7); this.game.audio.play('explosion', { vol: 0.25 + Math.random() * 0.2 });
    }
    if (!e.blown && e.t > 6.2) {
      e.blown = true; this.station.visible = false; this.game.audio.play('explosion', { vol: 1 }); this.game.audio.play('shock');
      this.blast(new THREE.Vector3(), 520, 0xffffff, 2.4); this.blast(new THREE.Vector3(), 300, 0xff9a40, 3.4);
      for (let i = 0; i < 40; i++) this.blast(new THREE.Vector3((Math.random() - 0.5) * 240, (Math.random() - 0.5) * 240, (Math.random() - 0.5) * 240), 20 + Math.random() * 50, Math.random() < 0.5 ? 0xff7a30 : 0xfff0c0, 1 + Math.random() * 2.4);
      this.game.ui.fade(0.85, '#fff', true); setTimeout(() => this.game.ui.fade(0, '#fff'), 260);
    }
    if (!e.done && e.t > 10.2) { e.done = true; e.onDone(); }
  }
  reset() { this.mode = 'menu'; this.ending = null; this.pod.visible = false; this.station.visible = true; this.camera.fov = 46; this.camera.updateProjectionMatrix(); for (const b of this.blasts) this.scene.remove(b.s); this.blasts.length = 0; }
}
