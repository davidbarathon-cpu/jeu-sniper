import * as THREE from 'three';
import { V, rand } from '../core/util.js';
import { soft } from '../core/textures.js';
// Particules : deux nuages (transparence / additif) a taille metrique
class Cloud {
  constructor(scene, N, add) {
    this.N = N; this.i = 0; const g = this.g = new THREE.BufferGeometry(); this.p = new Float32Array(N * 3).fill(-9999); this.c = new Float32Array(N * 4); this.s = new Float32Array(N); this.v = new Float32Array(N * 3); this.l = new Float32Array(N); this.m = new Float32Array(N); this.gr = new Float32Array(N); this.gw = new Float32Array(N); this.a = new Float32Array(N); this.dr = new Float32Array(N);
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('col', new THREE.BufferAttribute(this.c, 4)); g.setAttribute('size', new THREE.BufferAttribute(this.s, 1));
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { k: { value: 1 }, t: { value: soft() } }, vertexShader: 'attribute vec4 col; attribute float size; varying vec4 vC; uniform float k; void main(){ vC=col; vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=clamp(size*k/max(-p.z,.1),1.,500.); }', fragmentShader: 'varying vec4 vC; uniform sampler2D t; void main(){ float a=texture2D(t,gl_PointCoord).a*vC.a; if(a<.004) discard; gl_FragColor=vec4(vC.rgb,a); }' });
    this.mesh = new THREE.Points(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 10; scene.add(this.mesh);
  }
  emit(x, y, z, vx, vy, vz, s, life, r, g, b, a, grav = 0, grow = 0, drag = 0) { const i = this.i = (this.i + 1) % this.N; this.p.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3); this.c.set([r, g, b, a], i * 4); this.s[i] = s; this.l[i] = this.m[i] = life; this.gr[i] = grav; this.gw[i] = grow; this.a[i] = a; this.dr[i] = drag; }
  update(dt, k) { this.mat.uniforms.k.value = k; for (let i = 0; i < this.N; i++) { if (this.l[i] <= 0) continue; this.l[i] -= dt; if (this.l[i] <= 0) { this.p[i * 3 + 1] = -9999; this.c[i * 4 + 3] = 0; continue; } const d = Math.exp(-this.dr[i] * dt), j = i * 3; this.v[j] *= d; this.v[j + 1] = this.v[j + 1] * d - this.gr[i] * dt; this.v[j + 2] *= d; this.p[j] += this.v[j] * dt; this.p[j + 1] += this.v[j + 1] * dt; this.p[j + 2] += this.v[j + 2] * dt; this.s[i] += this.gw[i] * dt; const f = this.l[i] / this.m[i]; this.c[i * 4 + 3] = this.a[i] * Math.min(1, f * 1.6); } for (const n of ['position', 'col', 'size']) this.g.attributes[n].needsUpdate = true; }
}
const TINT = { sand: [.75, .58, .38], adobe: [.7, .5, .33], snow: [.95, .97, 1], brick: [.5, .28, .2], wood: [.42, .28, .16], grass: [.25, .3, .12], water: [.8, .9, 1], rock: [.5, .46, .42], leaf: [.2, .3, .1] };
export class FX {
  constructor(world) {
    this.w = world; this.a = new Cloud(world.scene, 900, false); this.b = new Cloud(world.scene, 500, true); this.emitters = []; this.lines = []; this.shards = [];
    this.flash = new THREE.PointLight(0xffa040, 0, 60, 1.6); world.scene.add(this.flash);
    this.lm = new THREE.LineBasicMaterial({ color: new THREE.Color(8, 5, 2), transparent: true, blending: THREE.AdditiveBlending, fog: false }); this.sg = new THREE.TetrahedronGeometry(.1); this.sm = new THREE.MeshStandardMaterial({ color: 0xbfd8e0, roughness: .1, metalness: .6 });
    this.dm = new THREE.MeshBasicMaterial({ color: 0x0a0806, polygonOffset: true, polygonOffsetFactor: -2, transparent: true, opacity: .8 }); this.dg = new THREE.CircleGeometry(.045, 8); this.decals = [];
  }
  impact(p, n, mat) {
    const metal = ['metal', 'corrug', 'chrome', 'gloss', 'zinc', 'flat'].includes(mat), c = TINT[mat] || [.6, .57, .53];
    if (mat === 'water') { for (let i = 0; i < 22; i++) this.a.emit(p.x, p.y, p.z, rand(-.5, .5), rand(2, 7), rand(-.5, .5), rand(.15, .4), rand(.4, .9), ...c, .6, 9.8, .3); return; }
    for (let i = 0; i < 14; i++) this.a.emit(p.x, p.y, p.z, n.x * rand(.5, 3) + rand(-.7, .7), n.y * rand(.5, 3) + rand(-.2, 1), n.z * rand(.5, 3) + rand(-.7, .7), rand(.1, .3), rand(.4, 1.3), ...c, metal ? .2 : .5, .8, rand(.4, 1.1), 2.5);
    for (let i = 0; i < (metal ? 18 : 6); i++) this.b.emit(p.x, p.y, p.z, n.x * rand(1, 6) + rand(-3, 3), n.y * rand(1, 6) + rand(-1, 4), n.z * rand(1, 6) + rand(-3, 3), rand(.03, .06), rand(.15, .5), 6, 3, .9, 1, 9.8);
    if (!['glass', 'pane', 'snow', 'sand'].includes(mat)) { const d = new THREE.Mesh(this.dg, this.dm); d.position.copy(p).addScaledVector(n, .01); d.lookAt(p.clone().add(n)); this.w.scene.add(d); this.decals.push(d); if (this.decals.length > 40) this.w.scene.remove(this.decals.shift()); }
  }
  blood(p, d) { for (let i = 0; i < 16; i++) this.a.emit(p.x + rand(-.05, .05), p.y + rand(-.05, .05), p.z + rand(-.05, .05), d.x * rand(0, 3) + rand(-1.1, 1.1), rand(-1, 1.5), d.z * rand(0, 3) + rand(-1.1, 1.1), rand(.03, .09), rand(.2, .55), .2, .012, .012, .4, 5, .5, 2); }
  shatter(c, dir) { for (let i = 0; i < 46; i++) { const m = new THREE.Mesh(this.sg, this.sm); const u = rand(-c.hx, c.hx), v = rand(-c.hz, c.hz); m.position.set(c.x + u * c.cs + v * c.sn, c.y + rand(-c.hy, c.hy), c.z - u * c.sn + v * c.cs); m.scale.set(rand(.3, 1.8), rand(.3, 1.8), .1); this.w.scene.add(m); this.shards.push({ m, v: V(dir.x * rand(0, 3) + rand(-.6, .6), rand(-.5, 1.5), dir.z * rand(0, 3) + rand(-.6, .6)), l: 2.2, y: this.w.floor(m.position.x, m.position.y, m.position.z) }); } }
  explosion(p, k = 1) {
    this.flash.position.copy(p).y += 1.5; this.flashI = 900 * k; for (let i = 0; i < 60; i++) { const a = rand(0, 6.3), e = rand(0, 1.4), s = rand(2, 11) * k; this.b.emit(p.x, p.y + .5, p.z, Math.cos(a) * Math.cos(e) * s, Math.sin(e) * s, Math.sin(a) * Math.cos(e) * s, rand(.8, 2) * k, rand(.25, .7), 5, 1.7, .35, .8, -2, 2.5, 3); }
    for (let i = 0; i < 50; i++) { const a = rand(0, 6.3), s = rand(.5, 5) * k; this.a.emit(p.x, p.y + rand(0, 2), p.z, Math.cos(a) * s, rand(1, 6) * k, Math.sin(a) * s, rand(1, 2.4) * k, rand(1.5, 4), .05, .045, .04, .55, -.6, 1.3, 1.2); }
    for (let i = 0; i < 40; i++) this.b.emit(p.x, p.y + .5, p.z, rand(-9, 9), rand(2, 14), rand(-9, 9), rand(.05, .12), rand(.6, 1.6), 7, 3, .8, 1, 9.8);
  }
  smoke(pos, o = {}) { const e = Object.assign({ pos, rate: 6, s: .4, life: 3, c: [.5, .5, .5], a: .18, vy: .8, grow: .5, vx: 0, fire: false, t: 0, on: true }, o); this.emitters.push(e); return e; }
  tracer(a, b, color) { const g = new THREE.BufferGeometry().setFromPoints([a, b]); const l = new THREE.Line(g, this.lm); this.w.scene.add(l); this.lines.push({ l, t: .06 }); this.b.emit(a.x, a.y, a.z, 0, 0, 0, .5, .07, 8, 5, 2, 1); }
  update(dt, k) {
    for (const e of this.emitters) { if (!e.on) continue; e.t += dt * e.rate; while (e.t > 1) { e.t--; const p = e.pos; if (e.fire) this.b.emit(p.x + rand(-.2, .2) * e.s, p.y, p.z + rand(-.2, .2) * e.s, rand(-.2, .2), e.vy * rand(.7, 1.6), rand(-.2, .2), e.s, e.life * rand(.5, 1), 3.4, 1.1, .2, .5, -.5, -e.s * .4); else this.a.emit(p.x, p.y, p.z, e.vx + rand(-.15, .15), e.vy * rand(.7, 1.3), rand(-.15, .15), e.s, e.life * rand(.7, 1.2), ...e.c, e.a, 0, e.grow, .1); } }
    this.a.update(dt, k); this.b.update(dt, k); this.flashI = (this.flashI || 0) * Math.exp(-7 * dt); this.flash.intensity = this.flashI;
    this.lines = this.lines.filter(q => { q.t -= dt; if (q.t > 0) return true; this.w.scene.remove(q.l); q.l.geometry.dispose(); return false; });
    this.shards = this.shards.filter(s => { s.l -= dt; if (s.l < 0) { this.w.scene.remove(s.m); return false; } if (s.m.position.y > s.y + .02) { s.v.y -= 9.8 * dt; s.m.position.addScaledVector(s.v, dt); s.m.rotation.x += 8 * dt; s.m.rotation.y += 6 * dt; } return true; });
  }
}
// Pluie, neige, poussiere : boite de particules bouclee autour du joueur, animee par la carte graphique
export function weather(world, kind, o = {}) {
  const N = Math.floor(({ rain: 5200, snow: 6000, dust: 700 }[kind]) * (o.k || 1) * world.q.density), box = o.box || (kind === 'rain' ? [90, 40, 110] : [80, 44, 90]), rn = Math.random, rain = kind === 'rain';
  const p = [], a = []; for (let i = 0; i < N; i++) { const x = rn() * box[0], y = rn() * box[1], z = rn() * box[2], s = rn(); p.push(x, y, z); a.push(0, s); if (rain) { p.push(x, y, z); a.push(1, s); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('a', new THREE.Float32BufferAttribute(a, 2));
  const u = { T: world.time, B: { value: V(...box) }, W: { value: V(...(o.wind || [0, 0, 0])) }, fall: { value: rain ? 24 : kind === 'snow' ? 2.2 : .15 }, C: { value: new THREE.Color(o.color || '#fff') }, O: { value: o.opacity ?? (rain ? .085 : .8) }, k: { value: 1 } };
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, vertexShader: `attribute vec2 a; uniform float T,fall,k; uniform vec3 B,W; varying float f; void main(){ vec3 q=position; q.y-=T*fall*(.8+a.y*.4); q.xz+=W.xz*T; ${rain ? '' : 'q.x+=sin(T*1.3+a.y*40.)*.7; q.z+=cos(T*1.1+a.y*60.)*.6;'} q=mod(q-cameraPosition+B*vec3(.5,.5,.5),B)-B*.5; q+=cameraPosition; ${rain ? 'q+=a.x*vec3(W.x*.03,-.9,W.z*.03);' : ''} vec4 v=viewMatrix*vec4(q,1.); f=smoothstep(3.,9.,-v.z); gl_Position=projectionMatrix*v; gl_PointSize=clamp((${kind === 'snow' ? '.05+a.y*.05' : '.03'})*k/max(-v.z,.1),1.,26.); }`, fragmentShader: `uniform vec3 C; uniform float O; varying float f; void main(){ float al=O*f; ${rain ? '' : 'al*=smoothstep(.5,.15,length(gl_PointCoord-.5));'} gl_FragColor=vec4(C,al); }` });
  const mesh = rain ? new THREE.LineSegments(g, m) : new THREE.Points(g, m); mesh.frustumCulled = false; mesh.renderOrder = 12; world.scene.add(mesh); world.weather = { mesh, u }; return world.weather;
}
