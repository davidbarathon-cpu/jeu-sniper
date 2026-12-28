// Constructeur de decors : fusionne la geometrie par matiere et par zone, et enregistre les collisions.
import * as THREE from 'three';
import { tex, facade, EXTRA } from '../core/textures.js';
import { V, rng, clamp } from '../core/util.js';
const boxG = new THREE.BoxGeometry(1, 1, 1), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), N3 = new THREE.Matrix3();
const cylCache = {}; const cylG = (n, k, open) => cylCache[n + '_' + k + open] ||= new THREE.CylinderGeometry(k, 1, 1, n, 1, open);
const sphG = {}; const sph = (n) => sphG[n] ||= new THREE.IcosahedronGeometry(1, n);
export const col = c => c instanceof THREE.Color ? c : new THREE.Color(c);
let levelId = 0;
// Brouillard atmospherique : densite selon l'altitude, teinte par le soleil
function patchFog(o) {
  const f3 = c => { c = col(c); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`; }, s = o.sunDir;
  THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying float vFogDepth; varying vec3 vFogW;\n#endif';
  THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG\nvFogDepth=-mvPosition.z; vec4 fw=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nfw=instanceMatrix*fw;\n#endif\nvFogW=(modelMatrix*fw).xyz;\n#endif`;
  THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\nuniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogW; uniform float fogDensity;\n#endif';
  THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
    vec3 fr=vFogW-cameraPosition; float fl=length(fr); vec3 fd=fr/max(fl,.001);
    float hy=(vFogW.y+cameraPosition.y)*.5; float fdn=fogDensity*(${(o.fogBase ?? 1).toFixed(3)}+${(o.fogLow ?? 1).toFixed(3)}*exp(-max(hy,0.)*${(o.fogFall ?? .04).toFixed(4)}));
    float ff=1.-exp(-fl*fdn); float sg=pow(max(dot(fd,normalize(vec3(${s.x.toFixed(4)},${s.y.toFixed(4)},${s.z.toFixed(4)}))),0.),${(o.fogSunPow ?? 6).toFixed(1)});
    gl_FragColor.rgb=mix(gl_FragColor.rgb,mix(fogColor,${f3(o.fogSun || o.fog)},sg),ff);\n#endif`;
}
export class World {
  constructor(renderer, o) {
    this.o = Object.assign({ sunDir: V(-.6, .5, -.6) }, o); this.o.sunDir.normalize(); this.R = renderer; this.q = renderer.q; this.id = ++levelId;
    this.scene = new THREE.Scene(); this.rnd = rng(o.seed || 7); this.buckets = new Map(); this.mats = {}; this.colliders = []; this.inter = []; this.tick = []; this.own = []; this.cell = 170;
    patchFog(this.o); this.scene.fog = new THREE.FogExp2(col(this.o.fog), this.o.fogDensity); this.fogDensity = this.o.fogDensity;
    this.time = { value: 0 }; this.setupLight();
  }
  setupLight() {
    const o = this.o; const s = this.sun = new THREE.DirectionalLight(col(o.sunColor), o.sunInt ?? 3); const f = o.focus || V(0, 10, -120), e = o.extent || 90;
    s.position.copy(f).addScaledVector(o.sunDir, 260); s.target.position.copy(f); s.castShadow = true; s.shadow.mapSize.set(this.q.shadow, this.q.shadow); const c = s.shadow.camera; c.left = -e; c.right = e; c.top = e; c.bottom = -e; c.near = 10; c.far = 560; s.shadow.bias = -.0004; s.shadow.normalBias = .06;
    this.scene.add(s, s.target); this.scene.add(new THREE.HemisphereLight(col(o.hemiSky), col(o.hemiGround), o.hemi ?? 1)); this.sky = makeSky(o, this.time, this.q.oct); this.scene.add(this.sky);
    const es = new THREE.Scene(); const sk = this.sky.clone(); sk.material = this.sky.material; es.add(sk); const pm = new THREE.PMREMGenerator(this.R.r); this.env = pm.fromScene(es, .02, .1, 1000); this.scene.environment = this.env.texture; this.scene.environmentIntensity = o.env ?? .7; pm.dispose();
  }
  light(x, y, z, color, int, dist) { const l = new THREE.PointLight(col(color), int, dist, 1.6); l.position.set(x, y, z); this.scene.add(l); return l; }
  // Matieres nommees ; "nom:option"
  mat(key) {
    if (this.mats[key]) return this.mats[key]; const [k, a] = key.split(':'); let m; if (k === 'rock') return this.mats[key] = this.terrainMat('rock', 'rock', 4); const L = this.q.lambert, wet = this.o.wet;
    const std = p => { if (L) { const { roughness, metalness, roughnessMap, normalMap, normalScale, envMapIntensity, ...q } = p; return roughness < .3 ? new THREE.MeshPhongMaterial({ ...q, shininess: 60, specular: 0x666666 }) : new THREE.MeshLambertMaterial(q); } return new THREE.MeshStandardMaterial(p); };
    if (k === 'flat') m = std({ vertexColors: true, roughness: a ? +a : .75 });
    else if (k === 'gloss') m = std({ vertexColors: true, roughness: .22, metalness: a ? +a : .1 });
    else if (k === 'chrome') m = std({ vertexColors: true, roughness: .3, metalness: .85 });
    else if (k === 'glass') m = std({ vertexColors: true, roughness: .06, metalness: .55, envMapIntensity: 1.6 });
    else if (k === 'pane') { m = std({ vertexColors: true, roughness: .05, metalness: .3, transparent: true, opacity: .22, depthWrite: false }); }
    else if (k === 'glow') m = new THREE.MeshBasicMaterial({ vertexColors: true });
    else if (k === 'fac') { const t = facade(a, this.o.facades[a]); m = std({ map: t.map, emissiveMap: t.emissiveMap, emissive: 0xffffff, emissiveIntensity: this.o.facInt ?? 1.5, vertexColors: true, roughness: .35, metalness: .2 }); m.userData.meters = t.meters; }
    else if (k === 'room') m = new THREE.MeshBasicMaterial({ vertexColors: true, map: EXTRA.rooms });
    else if (k === 'dim') m = std({ vertexColors: true, map: EXTRA.rooms, roughness: .07, metalness: .25, envMapIntensity: 1.5 });
    else if (k === 'leaf') { m = std({ vertexColors: true, map: EXTRA.leaf, alphaTest: .4, roughness: .8, side: THREE.DoubleSide }); m.userData.sway = 1; }
    else { const t = tex(k); const p = { map: t.map, normalMap: t.normalMap, vertexColors: true, roughness: { zinc: .5, metal: .4, corrug: .5, slab: .6, snow: .75 }[k] ?? .9, metalness: { zinc: .35, metal: .8, corrug: .25 }[k] ?? 0 }; if (wet && k !== 'asphalt') p.roughness *= .55; if (k === 'asphalt') { p.roughnessMap = wet ? t.roughnessMap : undefined; p.roughness = wet ? 1 : .92; if (!wet) delete p.roughnessMap; } m = std(p); m.userData.meters = t.meters; }
    const id = this.id, time = this.time, sway = m.userData.sway; m.customProgramCacheKey = () => id + (sway ? 's' : '');
    // variation a grande echelle : casse la repetition des photos
    if (m.userData.meters && k !== 'fac') m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb*=.66+.72*texture2D(map,vMapUv*.117+.37).g;'); };
    if (sway) m.onBeforeCompile = s => { s.uniforms.uT = time; s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.xz += (sin(uT*1.6+position.x*.35+position.z*.2)*.05+sin(uT*3.7+position.x*1.7+position.y)*.02)*min(1.,max(position.y*.02,.4));'); };
    return this.mats[key] = m;
  }
  add(key, geo, m, color, o = {}) {
    const p = geo.attributes.position, n = geo.attributes.normal, vc = geo.attributes.color, ix = geo.index; m = m || M4.identity(); const e = m.elements;
    const ck = key + '|' + (o.far ? 'f' : Math.floor(e[12] / this.cell) + ',' + Math.floor(e[14] / this.cell)) + (o.noShadow ? 'n' : '');
    let b = this.buckets.get(ck); if (!b) this.buckets.set(ck, b = { key, p: [], n: [], c: [], uv: [], i: [], cast: !o.noShadow });
    const c = col(color ?? '#fff'), mm = this.mat(key).userData.meters || 1, base = b.p.length / 3; N3.getNormalMatrix(m); const j = 1 + (this.rnd() - .5) * (o.jitter ?? .06), ao = o.ao ?? 1;
    const sx = Math.hypot(e[0], e[1], e[2]), sy = Math.hypot(e[4], e[5], e[6]), sz = Math.hypot(e[8], e[9], e[10]), a = V(), q = V(), uo = o.uo || 0; let y0 = 1e9, y1 = -1e9; if (ao !== 1) for (let i = 0; i < p.count; i++) { y0 = Math.min(y0, p.getY(i)); y1 = Math.max(y1, p.getY(i)); }
    for (let i = 0; i < p.count; i++) {
      a.fromBufferAttribute(p, i); const lx = a.x * sx, ly = a.y * sy, lz = a.z * sz; const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i)); let k = j; if (ao !== 1) k *= ao + (1 - ao) * (p.getY(i) - y0) / (y1 - y0 || 1);
      if (o.guv) b.uv.push(o.guv[0] + geo.attributes.uv.getX(i) * o.guv[2], o.guv[1] + geo.attributes.uv.getY(i) * o.guv[3]);
      else if (o.world) { const w = a.clone().applyMatrix4(m); if (ny > .6) b.uv.push(w.x / mm, w.z / mm); else if (nx > nz) b.uv.push(w.z / mm, w.y / mm); else b.uv.push(w.x / mm, w.y / mm); }
      else if (ny > nx && ny >= nz) b.uv.push(lx / mm + uo, lz / mm); else if (nx > nz) b.uv.push(lz / mm + uo, ly / mm); else b.uv.push(lx / mm + uo, ly / mm);
      a.applyMatrix4(m); b.p.push(a.x, a.y, a.z); q.fromBufferAttribute(n, i).applyMatrix3(N3).normalize(); b.n.push(q.x, q.y, q.z);
      if (key === 'leaf') k *= 1.55; if (vc) b.c.push(c.r * k * vc.getX(i), c.g * k * vc.getY(i), c.b * k * vc.getZ(i)); else b.c.push(c.r * k, c.g * k, c.b * k);
    }
    if (ix) for (let i = 0; i < ix.count; i++) b.i.push(base + ix.getX(i)); else for (let i = 0; i < p.count; i++) b.i.push(base + i);
  }
  tf(x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0) { return new THREE.Matrix4().compose(V(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')).clone(), V(sx, sy, sz)); }
  // y = base de l'objet
  box(key, x, y, z, w, h, d, color, o = {}) { this.add(key, boxG, this.tf(x, y + h / 2, z, w, h, d, o.ry, o.rx, o.rz), color, o); if (o.solid !== false && !o.rx && !o.rz) return this.collide(x, y + h / 2, z, w / 2, h / 2, d / 2, o.ry || 0, key.split(':')[0]); }
  cyl(key, x, y, z, r, h, color, o = {}) { const g = cylG(o.n || 10, o.k ?? 1, !!o.open); this.add(key, g, this.tf(x, y + (o.rx || o.rz ? 0 : h / 2), z, r, h, r, o.ry, o.rx, o.rz), color, o); if (o.solid) return this.collide(x, y + h / 2, z, r * .85, h / 2, r * .85, 0, key.split(':')[0]); }
  ball(key, x, y, z, rx, ry, rz, color, o = {}) { this.add(key, sph(o.n ?? 1), this.tf(x, y, z, rx, ry, rz, o.ry), color, o); }
  beam(key, a, b, t, color, o = {}) { const d = b.clone().sub(a), l = d.length(); const m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(t, l, t)); this.add(key, o.round ? cylG(6, 1, false) : boxG, m, color, o); }
  prism(key, x, y, z, w1, d1, w2, d2, h, color, o = {}) { // tronc de pyramide (toits, talus)
    const a = [[-w1, 0, -d1], [w1, 0, -d1], [w1, 0, d1], [-w1, 0, d1], [-w2, h, -d2], [w2, h, -d2], [w2, h, d2], [-w2, h, d2]].map(v => [v[0] / 2, v[1], v[2] / 2]); const F = [[3, 2, 6, 7], [1, 0, 4, 5], [2, 1, 5, 6], [0, 3, 7, 4], [7, 6, 5, 4]]; const p = []; F.forEach(f => [0, 1, 2, 0, 2, 3].forEach(i => p.push(...a[f[i]])));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); this.add(key, g, this.tf(x, y, z, 1, 1, 1, o.ry), color, o); if (o.solid !== false) this.collide(x, y + h / 2, z, (w1 + w2) / 4, h / 2, (d1 + d2) / 4, o.ry || 0, key); }
  collide(x, y, z, hx, hy, hz, ry = 0, mat = 'concrete') { const c = { x, y, z, hx, hy, hz, ry, cs: Math.cos(ry), sn: Math.sin(ry), mat, on: true }; this.colliders.push(c); return c; }
  // Terrain par fonction d'altitude
  terrainMat(key, side, rm, rc) {
    const g = tex(key), r = tex(side), L = this.q.lambert, id = this.id, mg = g.meters.toFixed(2), mr = (rm || r.meters).toFixed(2); const m = L ? new THREE.MeshLambertMaterial({ vertexColors: true, map: g.map }) : new THREE.MeshStandardMaterial({ vertexColors: true, map: g.map, normalMap: g.normalMap, roughness: key === 'snow' ? .7 : .92 });
    m.customProgramCacheKey = () => id + 'ter' + key; m.onBeforeCompile = s => { s.uniforms.tR = { value: r.map }; s.uniforms.tRn = { value: r.normalMap };
      s.fragmentShader = 'uniform sampler2D tR,tRn;\n' + s.fragmentShader.replace('#include <map_fragment>', `vec3 wn=normalize((vec4(normalize(vNormal),0.)*viewMatrix).xyz), wp=vFogW; float far=smoothstep(25.,220.,vFogDepth);
        vec3 aw=pow(abs(wn),vec3(4.)); aw/=aw.x+aw.y+aw.z; float mv=texture2D(tR,wp.xz*.011+wp.y*.006).g;
        vec2 ug=wp.xz/${mg}; vec3 top=mix(texture2D(map,ug).rgb,texture2D(map,ug*.173).rgb,.35+.45*far);
        vec2 ux=vec2(wp.z,wp.y)/${mr}, uz=vec2(wp.x,wp.y)/${mr}; vec2 sw=aw.xz/max(aw.x+aw.z,.001);
        vec3 sd=sw.x*mix(texture2D(tR,ux).rgb,texture2D(tR,ux*.19).rgb,.35+.45*far)+sw.y*mix(texture2D(tR,uz).rgb,texture2D(tR,uz*.19).rgb,.35+.45*far);
        float rl=sd.g*.6+mv*.4; float cl=smoothstep(.0,.13,.80-wn.y+(.46-rl)*.55); float ed=cl*(1.-cl)*4.; vec3 tc=top*(.72+.56*mv), rk=sd*(.68+.72*mv)*(1.-.25*ed);`).replace('#include <color_fragment>', `diffuseColor.rgb*=${rc ? `mix(vColor.rgb*tc,vec3(${col(rc).toArray().map(v => v.toFixed(4))})*rk,cl)` : 'vColor.rgb*mix(tc,rk,cl)'};`); if (!L) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `vec3 nt=mix(texture2D(normalMap,ug).xyz,texture2D(normalMap,ug*.173).xyz,.3+.5*far)*2.-1.; vec3 nx=mix(texture2D(tRn,ux).xyz,texture2D(tRn,ux*.19).xyz,.4+.4*far)*2.-1., nz=mix(texture2D(tRn,uz).xyz,texture2D(tRn,uz*.19).xyz,.4+.4*far)*2.-1.;
        vec3 wt=wn+vec3(nt.x,0.,-nt.y)*.9, ws=wn+(sw.x*vec3(0.,nx.y,nx.x)+sw.y*vec3(nz.x,nz.y,0.))*1.5; normal=normalize((viewMatrix*vec4(normalize(mix(wt,ws,cl)),0.)).xyz);`); }; return m;
  }
  terrain(key, x0, z0, x1, z1, nx, nz, h, color, { side = 'rock', rm = 0, rc = null } = {}) {
    this.height = h; const p = [], c = [], uv = [], ix = [], mm = this.mat(key).userData.meters || 1;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = x0 + (x1 - x0) * i / nx, z = z0 + (z1 - z0) * j / nz, y = h(x, z); p.push(x, y, z); uv.push(x / mm, z / mm); const s = Math.hypot(h(x + 1, z) - h(x - 1, z), h(x, z + 1) - h(x, z - 1)) / 2; const q = col(color(x, y, z, s)); c.push(q.r, q.g, q.b); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; z1 < z0 ? ix.push(a, a + 1, b, a + 1, b + 1, b) : ix.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); g.computeVertexNormals();
    const tm = this.terrainMat(key, side, rm, rc); const m = new THREE.Mesh(g, tm); m.receiveShadow = true; m.castShadow = true; this.own.push(tm); this.scene.add(m); this.own.push(g); return m;
  }
  water(x, y, z, w, d, color, rough = .12) {
    const t = tex('water'), time = this.time, id = this.id; const m = new THREE.MeshStandardMaterial({ color: col(color), roughness: rough, metalness: .15, normalMap: t.normalMap, normalScale: new THREE.Vector2(.55, .55), envMapIntensity: 1.3 });
    m.customProgramCacheKey = () => id + 'w'; m.onBeforeCompile = s => { s.uniforms.uT = time; s.fragmentShader = 'uniform float uT;\n' + s.fragmentShader.replace('#include <normal_fragment_maps>', 'vec3 mapN=texture2D(normalMap,vNormalMapUv+uT*vec2(.012,.02)).xyz+texture2D(normalMap,vNormalMapUv*.31-uT*vec2(.008,.006)).xyz+texture2D(normalMap,vNormalMapUv*2.7+uT*vec2(-.03,.02)).xyz*.5-1.25; mapN.xy*=normalScale*(1.-.75*smoothstep(80.,700.,length(vViewPosition))); normal=normalize(tbn*normalize(mapN));'); };
    const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / t.meters, uv.getY(i) * d / t.meters); const me = new THREE.Mesh(g, m); me.position.set(x, y, z); me.receiveShadow = true; this.scene.add(me); this.own.push(g, m); this.waterY = y; this.waterBox = [x - w / 2, x + w / 2, z - d / 2, z + d / 2]; return me;
  }
  // Groupe mobile construit avec les memes primitives
  group(fn) {
    const sv = [this.buckets, this.colliders, this.cell]; this.buckets = new Map(); this.colliders = []; this.cell = 1e6; fn(this); const g = new THREE.Group(); this.flush(g); const cs = this.colliders; [this.buckets, this.colliders, this.cell] = sv; g.userData.col = cs; this.scene.add(g); return g;
  }
  flush(parent) {
    for (const b of this.buckets.values()) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); g.setIndex(b.i); const m = new THREE.Mesh(g, this.mat(b.key)); const nb = b.key === 'glow' || b.key === 'pane' || b.key === 'room'; m.castShadow = b.cast && !nb; m.receiveShadow = !nb; parent.add(m); this.own.push(g); }
    this.buckets.clear();
  }
  build() { this.flush(this.scene); this.grid(); }
  grid() { this.colliders.forEach(c => c.r = Math.hypot(c.hx, c.hy, c.hz)); }
  // Rayon contre boites orientees ; renvoie {t, n, c}
  ray(o, d, max, skip) {
    let best = null, bt = max; for (const c of this.colliders) {
      if (!c.on || c === skip) continue; const rx = c.x - o.x, ry = c.y - o.y, rz = c.z - o.z, k = rx * d.x + ry * d.y + rz * d.z; if (c.r) { if (k < -c.r || k > bt + c.r) continue; if (rx * rx + ry * ry + rz * rz - k * k > c.r * c.r) continue; }
      const ox = -rx * c.cs + rz * c.sn, oz = -rx * c.sn - rz * c.cs, dx = d.x * c.cs - d.z * c.sn, dz = d.x * c.sn + d.z * c.cs; let t0 = 0, t1 = bt, ax = -1, sg = 0; const O = [ox, -ry, oz], D = [dx, d.y, dz], H = [c.hx, c.hy, c.hz]; let ok = true;
      for (let i = 0; i < 3; i++) { if (Math.abs(D[i]) < 1e-9) { if (Math.abs(O[i]) > H[i]) { ok = false; break; } continue; } let a = (-H[i] - O[i]) / D[i], b = (H[i] - O[i]) / D[i], s = -1; if (a > b) { [a, b] = [b, a]; s = 1; } if (a > t0) { t0 = a; ax = i; sg = s; } if (b < t1) t1 = b; if (t0 > t1) { ok = false; break; } }
      if (ok && ax >= 0 && t0 < bt) { bt = t0; const nx = ax === 0 ? sg : 0, nz = ax === 2 ? sg : 0; best = { t: t0, c, n: V(nx * c.cs + nz * c.sn, ax === 1 ? sg : 0, -nx * c.sn + nz * c.cs) }; }
    }
    if (this.height) { const n = Math.min(260, Math.ceil(max / 1.5)); for (let i = 1; i <= n; i++) { const t = max * i / n; if (t > bt) break; const y = o.y + d.y * t; if (y < 90 && y < this.height(o.x + d.x * t, o.z + d.z * t)) { bt = t; const x = o.x + d.x * t, z = o.z + d.z * t; best = { t, c: { mat: this.o.ground || 'sand', terrain: true }, n: V(this.height(x - 1, z) - this.height(x + 1, z), 2, this.height(x, z - 1) - this.height(x, z + 1)).normalize() }; break; } } }
    else if (d.y < 0) { const gy = this.o.groundY ?? 0, t = (gy - o.y) / d.y; if (t > 0 && t < bt) best = { t, c: { mat: this.waterY !== undefined && this.inWater(o.x + d.x * t, o.z + d.z * t) ? 'water' : (this.o.ground || 'asphalt'), terrain: true }, n: V(0, 1, 0) }; }
    return best;
  }
  inWater(x, z) { const b = this.waterBox; return b && x > b[0] && x < b[1] && z > b[2] && z < b[3]; }
  floor(x, y, z) { const h = this.ray(V(x, y + .4, z), V(0, -1, 0), 200); return h ? y + .4 - h.t : 0; }
  clear(a, b) { const d = b.clone().sub(a), l = d.length(); return !this.ray(a, d.divideScalar(l), l - .3); }
  update(dt) { this.time.value += dt; for (const f of this.tick) f(dt, this.time.value); this.sky.position.copy(this.eye || V()); }
  dispose() { this.own.forEach(g => g.dispose()); Object.values(this.mats).forEach(m => m.dispose()); this.env.dispose(); this.sun.shadow.map?.dispose(); this.scene.traverse(o => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); if (o.isSkinnedMesh) o.skeleton.dispose(); }); this.sky.material.dispose(); }
}
function makeSky(o, time, oct) {
  const c = k => { const q = col(o[k] || '#000'); return new THREE.Vector3(q.r, q.g, q.b); };
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { T: time, top: { value: c('skyTop') }, mid: { value: c('skyMid') }, hor: { value: c('skyHor') }, sunc: { value: c('sunDisc') }, cl: { value: c('cloudLit') }, cd: { value: c('cloudDark') }, sd: { value: o.sunDir }, cov: { value: o.cover ?? .5 }, stars: { value: o.stars ?? 0 }, gl: { value: o.skyGlow ?? 1 }, moon: { value: o.moon ? 1 : 0 } },
    vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `varying vec3 d; uniform float T,cov,stars,gl,moon; uniform vec3 top,mid,hor,sunc,cl,cd,sd;
    float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
    float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
    float fb(vec2 p){ float s=0.,a=.5; for(int i=0;i<${oct};i++){ s+=a*n(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
    void main(){ vec3 v=normalize(d); float y=max(v.y,0.); vec3 c=mix(hor,mid,smoothstep(0.,.18,y)); c=mix(c,top,smoothstep(.12,.7,y)); float s=max(dot(v,sd),0.);
      c+=sunc*gl*(pow(s,6.)*.12+pow(s,40.)*.35+pow(s,350.)*1.2);
      if(stars>0.){ vec2 q=vec2(atan(v.x,v.z)*90.,v.y*110.); vec2 id=floor(q); float r=h(id); if(r>.965){ float t=length(fract(q)-.5); c+=stars*(r-.965)*28.*smoothstep(.16,.0,t)*(.7+.3*sin(T*2.+r*900.))*smoothstep(.02,.25,v.y); } }
      float disc=smoothstep(moon>.5?.99965:.99985,moon>.5?.99972:.9999,s);
      if(moon>.5){ c+=disc*sunc*(.55+.45*n(v.xy*160.)); } else c+=disc*sunc*26.;
      if(v.y>0.005&&cov>0.){ vec2 q=v.xz/(v.y+.12)*1.15+vec2(T*.0025,0.); float f=fb(q*1.4+fb(q)*.7); float a=smoothstep(1.-cov,1.35-cov,f+.12)*smoothstep(0.005,.12,v.y); float e=fb(q*1.4+sd.xz*.22); vec3 k=mix(cl,cd,clamp((f-.25)*1.3+(e-f)*1.2,0.,1.)); k+=sunc*pow(s,8.)*(1.-smoothstep(.2,.75,f))*.9; c=mix(c,k,a*.93); }
      if(v.y<0.) c=mix(c,hor*.85,smoothstep(0.,-.05,v.y)); gl_FragColor=vec4(c,1.); }` });
  const s = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 32), m); s.frustumCulled = false; s.renderOrder = 5; return s;
}
