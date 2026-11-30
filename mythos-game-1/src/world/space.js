// Everything outside the hull: starfield, nebula, the ringed planet, the sun,
// derelict ships drifting in formation, and the station's own superstructure.

import * as THREE from 'three';
import { Kit } from './geokit.js';
import { RNG } from '../core/rng.js';
import { makeSpriteTexture } from './textures.js';

const NOISE = `
  float hash(vec3 p){ p = fract(p*0.3183099 + .1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float noise(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
    return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x), mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x), mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
  float fbm(vec3 p){ float a=0.5, s=0.0; for(int i=0;i<5;i++){ s+=a*noise(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=0.5; } return s; }
`;

export const SUN_DIR = new THREE.Vector3(0.62, 0.42, 0.66).normalize();       // direction TO the sun
export const PLANET_DIR = new THREE.Vector3(-0.72, -0.2, -0.56).normalize();

export function spaceMaterials() {
  const M = {
    hull: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, metalness: 0.6, roughness: 0.55, emissive: 0x0a0c10 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x2a2e35, vertexColors: true, metalness: 0.7, roughness: 0.6 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xbfc5cc, vertexColors: true, metalness: 1, roughness: 0.3 }),
    solar: new THREE.MeshStandardMaterial({ color: 0x1a2a5a, vertexColors: true, metalness: 0.9, roughness: 0.25, emissive: 0x04081a }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(2.5, 2.5, 2.5), fog: false }),
  };
  for (const k in M) { M[k].fog = false; M[k].userData = { noShadow: k === 'glow' }; }
  return M;
}

export function shipKit(rng) {
  const k = new Kit(), len = rng.range(40, 90), w = len * rng.range(0.12, 0.2), tint = rng.pick([0x8a919b, 0x9a8f80, 0x6f7f95, 0xa9aeb5]);
  k.box(w, w * 0.7, len, 0, 0, 0, 'hull', { color: tint });
  k.box(w * 0.7, w * 0.5, len * 0.3, 0, w * 0.1, len * 0.62, 'hull', { color: tint }); k.box(w * 0.4, w * 0.3, len * 0.16, 0, w * 0.12, len * 0.82, 'dark');
  k.box(w * 1.5, w * 0.24, len * 0.3, 0, -w * 0.1, -len * 0.25, 'dark');
  for (const s of [-1, 1]) {
    k.cyl(w * 0.3, len * 0.36, s * w * 0.95, 0, -len * 0.3, 'hull', { axis: 'z', seg: 10, color: tint });
    k.cyl(w * 0.24, w * 0.14, s * w * 0.95, 0, -len * 0.49, 'glow', { axis: 'z', seg: 10, color: 0x16303f });
    k.box(w * 0.1, w * 1.3, len * 0.14, s * w * 0.6, w * 0.5, -len * 0.1, 'dark');
  }
  k.box(w * 0.5, w * 0.5, w * 0.7, 0, w * 0.55, len * 0.22, 'hull', { color: 0xb9bfc7 });
  for (let i = 0; i < 26; i++) {
    const z = rng.range(-len * 0.45, len * 0.45), s = rng.sign();
    k.box(rng.range(0.6, 2.4), rng.range(0.5, 2), rng.range(1, 5), s * (w * 0.5 + 0.2), rng.range(-w * 0.25, w * 0.25), z, rng.chance(0.5) ? 'dark' : 'hull', { color: tint });
    if (rng.chance(0.55)) k.box(0.1, 0.5, 0.9, s * (w * 0.5 + 0.06), rng.range(-w * 0.2, w * 0.2), z + 2, 'glow', { color: rng.chance(0.8) ? 0x6a5a2a : 0x1a4a5a });
  }
  k.box(0.6, 0.6, 0.6, 0, w * 0.86, len * 0.22, 'glow', { color: 0xff2010 });
  return k;
}

// Large exterior model of Meridian Station (menu backdrop + ending cinematic).
export function stationModel(M, rng = new RNG(7)) {
  const g = new THREE.Group(), spine = new Kit();
  spine.cyl(9, 150, 0, 0, 0, 'hull', { seg: 16, color: 0x9aa2ad });
  for (let i = 0; i < 9; i++) spine.cyl(10.5, 3, 0, -64 + i * 16, 0, 'dark', { seg: 16 });
  spine.cyl(5, 34, 0, 92, 0, 'hull', { seg: 12, r2: 1.5, color: 0xb9bfc7 }); spine.sph(7.5, 0, 77, 0, 'hull', { seg: 14, color: 0xb9bfc7 }); spine.cyl(0.5, 30, 0, 124, 0, 'chrome', { seg: 6 });
  spine.box(1.2, 1.2, 1.2, 0, 139.5, 0, 'glow', { color: 0xff2010 });
  spine.cyl(14, 12, 0, -80, 0, 'dark', { seg: 16, r2: 8.5 }); spine.cyl(8, 3, 0, -87, 0, 'glow', { seg: 16, color: 0x12303c });
  for (let i = 0; i < 70; i++) { const a = rng.range(0, 6.28), y = rng.range(-70, 70); spine.box(rng.range(1, 4), rng.range(1, 5), rng.range(1, 3), Math.cos(a) * 9.4, y, Math.sin(a) * 9.4, rng.chance(0.5) ? 'dark' : 'hull', { ry: -a + 1.57, color: 0x8a919b }); if (rng.chance(0.7)) spine.box(0.5, 0.8, 0.14, Math.cos(a + 0.1) * 9.2, y + 3, Math.sin(a + 0.1) * 9.2, 'glow', { ry: -a - 0.1 + 1.57, color: rng.chance(0.75) ? 0x5a4a1a : 0x1a4a5a }); }
  for (const [y, len] of [[-30, 120], [-46, 90]]) for (const s of [-1, 1]) {
    spine.box(len, 1.2, 1.2, s * (len / 2 + 9), y, 0, 'dark');
    for (let p = 0; p < 5; p++) { const x = s * (22 + p * (len - 20) / 5); spine.box((len - 20) / 5 - 2, 0.3, 26, x, y, 15, 'solar'); spine.box((len - 20) / 5 - 2, 0.3, 26, x, y, -15, 'solar'); }
  }
  g.add(spine.toGroup(M));
  const rings = [];
  for (const [y, R, col] of [[18, 62, 0xa9aeb5], [48, 44, 0x9aa2ad]]) {
    const r = new Kit();
    r.tor(R, 5.5, 0, 0, 0, 'hull', { axis: 'y', seg: 56, color: col }); r.tor(R + 5.6, 0.6, 0, 0, 0, 'dark', { axis: 'y', seg: 56 }); r.tor(R - 5.6, 0.6, 0, 0, 0, 'dark', { axis: 'y', seg: 56 });
    for (let i = 0; i < 6; i++) { const a = i * 1.047; r.box(R - 8, 2.4, 2.4, Math.cos(a) * (R / 2 + 2), 0, Math.sin(a) * (R / 2 + 2), 'dark', { ry: -a }); }
    for (let i = 0; i < 90; i++) { const a = (i / 90) * 6.283; if (rng.chance(0.7)) r.box(0.3, 1.0, 2.2, Math.cos(a) * (R + 5.45), rng.range(-1.5, 1.5), Math.sin(a) * (R + 5.45), 'glow', { ry: -a, color: rng.chance(0.8) ? 0x6a5a22 : 0x1a4a5a }); }
    const grp = r.toGroup(M); grp.position.y = y; g.add(grp); rings.push(grp);
  }
  g.userData.rings = rings;
  return g;
}

export class SpaceEnvironment {
  constructor(seed = 1, opts = {}) {
    const rng = new RNG(seed * 31 + 5);
    this.group = new THREE.Group(); this.group.name = 'space'; this.t = 0;
    this.M = spaceMaterials();

    // --- stars ---------------------------------------------------------------
    const N = 5200, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const u = rng.range(-1, 1), a = rng.range(0, 6.2832), r = Math.sqrt(1 - u * u);
      // concentrate a band of stars along a galactic plane
      let x = r * Math.cos(a), y = u, z = r * Math.sin(a);
      if (i % 3 === 0) { y *= 0.22; const l = Math.hypot(x, y, z); x /= l; y /= l; z /= l; }
      pos.set([x * 2400, y * 2400, z * 2400], i * 3);
      const tcol = rng.next(), b = Math.pow(rng.next(), 5) * 3.2 + 0.25;
      const c = tcol < 0.6 ? [1, 1, 1] : tcol < 0.8 ? [0.7, 0.82, 1] : tcol < 0.93 ? [1, 0.86, 0.66] : [1, 0.6, 0.5];
      col.set([c[0] * b, c[1] * b, c[2] * b], i * 3); size[i] = 1.2 + Math.pow(rng.next(), 6) * 3.4;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setAttribute('color', new THREE.BufferAttribute(col, 3)); sg.setAttribute('size', new THREE.BufferAttribute(size, 1));
    this.starUniforms = { uTime: { value: 0 }, uScale: { value: 1 } };
    this.stars = new THREE.Points(sg, new THREE.ShaderMaterial({
      uniforms: this.starUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float size; attribute vec3 color; varying vec3 vC; uniform float uTime, uScale; void main(){ vC=color*(0.8+0.2*sin(uTime*2.0+position.x*0.37)); vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=size*uScale; gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'varying vec3 vC; void main(){ float d=length(gl_PointCoord-0.5); float a=smoothstep(0.5,0.05,d); gl_FragColor=vec4(vC*a,1.0); }',
    }));
    this.stars.frustumCulled = false; this.group.add(this.stars);

    // --- nebula dome ------------------------------------------------------------
    this.nebula = new THREE.Mesh(new THREE.SphereGeometry(2600, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vD; void main(){ vD=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `varying vec3 vD; ${NOISE}
        void main(){ vec3 d=normalize(vD); float n=fbm(d*2.6+vec3(3.0,1.0,7.0)); float m=fbm(d*5.0-vec3(2.0,5.0,1.0));
          float band=exp(-abs(d.y+0.12*sin(d.x*3.0))*4.5);
          vec3 c=vec3(0.10,0.05,0.2)*smoothstep(0.42,0.85,n)*1.1 + vec3(0.02,0.16,0.2)*smoothstep(0.5,0.9,m)*band*1.6 + vec3(0.28,0.1,0.05)*pow(smoothstep(0.55,0.95,n*m*2.2),2.0)*0.9;
          gl_FragColor=vec4(c*0.55+vec3(0.004,0.005,0.009),1.0); }`,
    }));
    this.nebula.renderOrder = -10; this.group.add(this.nebula);

    // --- planet -------------------------------------------------------------------
    const PR = 880;
    this.planetUniforms = { uSun: { value: SUN_DIR.clone() }, uTime: { value: 0 } };
    this.planet = new THREE.Mesh(new THREE.SphereGeometry(PR, 96, 64), new THREE.ShaderMaterial({
      uniforms: this.planetUniforms, fog: false,
      vertexShader: 'varying vec3 vP; varying vec3 vN; varying vec3 vW; void main(){ vP=normalize(position); vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `uniform vec3 uSun; uniform float uTime; varying vec3 vP; varying vec3 vN; varying vec3 vW; ${NOISE}
        void main(){
          vec3 p=vP; float t=uTime*0.004;
          float turb=fbm(p*vec3(2.0,5.0,2.0)+vec3(t,0.0,t*0.5));
          float lat=p.y+0.09*(turb-0.5);
          float bands=sin(lat*21.0+turb*4.5)*0.5+0.5; float fine=fbm(vec3(p.x*3.0+t*3.0,lat*34.0,p.z*3.0));
          vec3 c=mix(vec3(0.05,0.25,0.36), vec3(0.42,0.72,0.74), bands); c=mix(c, vec3(0.82,0.9,0.86), smoothstep(0.52,0.85,fine)*0.6);
          c=mix(c, vec3(0.1,0.12,0.3), smoothstep(0.6,0.95,abs(p.y))*0.8);
          float storm=smoothstep(0.26,0.0,length(vec2(atan(p.z,p.x)*0.6-0.4, (p.y+0.28)*2.6))); c=mix(c, vec3(0.95,0.7,0.45), storm*0.75);
          vec3 n=normalize(vN); float l=dot(n,uSun); float day=smoothstep(-0.12,0.35,l);
          vec3 v=normalize(cameraPosition-vW); float rim=pow(1.0-max(dot(n,v),0.0),2.6);
          vec3 col=c*day*1.25 + c*0.012 + vec3(0.25,0.6,0.9)*rim*(0.12+day*1.1) + vec3(1.0,0.45,0.2)*pow(max(0.0,1.0-abs(l)*5.0),3.0)*rim*0.9;
          gl_FragColor=vec4(col,1.0); }`,
    }));
    this.planet.position.copy(PLANET_DIR).multiplyScalar(1650); this.planet.rotation.set(0.4, 0, 0.32); this.group.add(this.planet);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(PR * 1.32, PR * 2.3, 160, 1), new THREE.ShaderMaterial({
      uniforms: this.planetUniforms, transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vL; varying vec3 vW; void main(){ vL=position; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `uniform vec3 uSun; varying vec3 vL; varying vec3 vW; ${NOISE}
        void main(){ float r=length(vL.xy)/${PR.toFixed(1)}; float b=noise(vec3(r*38.0,0.0,0.0))*0.6+noise(vec3(r*140.0,2.0,0.0))*0.4;
          float gap=smoothstep(0.02,0.0,abs(r-1.78))+smoothstep(0.012,0.0,abs(r-2.02));
          float a=smoothstep(1.32,1.4,r)*smoothstep(2.3,2.18,r)*(0.25+0.75*b)*(1.0-gap);
          vec3 toC=normalize(vW-${'vec3(' + PLANET_DIR.clone().multiplyScalar(1650).toArray().map((v) => v.toFixed(1)).join(',') + ')'});
          float sh=smoothstep(-0.2,0.25,dot(toC,uSun)+ (1.0-smoothstep(0.0,0.5,length(cross(toC,uSun))))*-1.0 + 0.6);
          gl_FragColor=vec4(mix(vec3(0.72,0.66,0.55),vec3(0.5,0.62,0.7),b)*(0.25+0.95*sh), a*0.85); }`,
    }));
    this.ring.position.copy(this.planet.position); this.ring.rotation.set(Math.PI / 2 + 0.36, 0.22, 0); this.ring.renderOrder = -5; this.group.add(this.ring);
    const moon = new THREE.Mesh(new THREE.SphereGeometry(46, 32, 20), new THREE.MeshStandardMaterial({ color: 0x8a8f96, roughness: 1, fog: false }));
    moon.position.set(-520, 260, 900); this.group.add(moon);

    // --- sun --------------------------------------------------------------------
    const sunTex = makeSpriteTexture('spark');
    this.sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTex, color: new THREE.Color(9, 7.4, 5.2), blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.sun.position.copy(SUN_DIR).multiplyScalar(2300); this.sun.scale.setScalar(560); this.group.add(this.sun);

    // --- derelict fleet ---------------------------------------------------------
    this.ships = [];
    if (opts.ships !== false) {
      for (let i = 0; i < 6; i++) {
        const g = shipKit(rng).toGroup(this.M, { castShadow: false });
        const a = rng.range(0, 6.28), d = rng.range(260, 720);
        g.position.set(Math.cos(a) * d + (opts.cx || 0), rng.range(-90, 110), Math.sin(a) * d + (opts.cz || 0));
        g.rotation.set(rng.range(-0.5, 0.5), rng.range(0, 6.28), rng.range(-0.6, 0.6));
        g.userData = { vel: new THREE.Vector3(rng.range(-1, 1), rng.range(-0.2, 0.2), rng.range(-1, 1)).multiplyScalar(1.4), spin: new THREE.Vector3(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).multiplyScalar(0.012) };
        this.group.add(g); this.ships.push(g);
      }
    }

    // --- station superstructure visible from the windows -------------------------
    if (opts.deckSize) {
      const S = opts.deckSize, k = new Kit(), c = S / 2;
      for (const [x, z, ry] of [[-34, c, 0], [S + 34, c, 0], [c, -34, Math.PI / 2], [c, S + 34, Math.PI / 2]]) {
        k.push(x, 0, z, 0, ry, 0);
        k.box(2.2, 2.2, S * 1.1, 0, 14, 0, 'dark'); k.box(1.2, 30, 1.2, 0, 0, -S * 0.3, 'dark'); k.box(1.2, 30, 1.2, 0, 0, S * 0.3, 'dark');
        for (let p = -2; p <= 2; p++) { k.box(0.4, 17, S * 0.17, 0, 25, p * S * 0.2, 'solar', { rz: 0.25 }); k.box(0.5, 0.5, S * 0.18, 0, 16, p * S * 0.2, 'hull', { color: 0x8a919b }); }
        k.box(1.4, 1.4, 1.4, 0, 16, S * 0.56, 'glow', { color: 0xff2010 }); k.cyl(4, 1.2, 0, -14, 0, 'hull', { seg: 12, color: 0x9aa2ad }); k.cyl(0.3, 12, 0, -8, 0, 'chrome', { seg: 6 });
        k.pop();
      }
      // hull skirt below and above the deck so the station has visible mass
      k.box(S + 14, 6, S + 14, c, -4.6, c, 'hull', { color: 0x70777f });
      for (let i = 0; i < 40; i++) { const side = i % 4, u = rng.range(0, S); const [x, z] = side === 0 ? [-7.5, u] : side === 1 ? [S + 7.5, u] : side === 2 ? [u, -7.5] : [u, S + 7.5]; k.box(rng.range(1, 4), rng.range(1, 4), rng.range(1, 4), x, rng.range(-6, -2), z, 'dark'); }
      this.exterior = k.toGroup(this.M, { castShadow: false }); this.group.add(this.exterior);
    }
  }

  update(dt) {
    this.t += dt; this.starUniforms.uTime.value = this.t; this.planetUniforms.uTime.value = this.t;
    this.planet.rotation.y += dt * 0.004;
    for (const s of this.ships) { s.position.addScaledVector(s.userData.vel, dt); s.rotation.x += s.userData.spin.x * dt; s.rotation.y += s.userData.spin.y * dt; s.rotation.z += s.userData.spin.z * dt; }
  }
  dispose() { this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.dispose) o.material.dispose(); }); }
}
