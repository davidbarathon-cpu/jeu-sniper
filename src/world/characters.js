// Personnages : corps modele par sections, squelette 16 os, animations procedurales.
import * as THREE from 'three';
import { V, damp, clamp, rand, angDiff } from '../core/util.js';
import { person, TEX, SKEL } from './people.js';
const B = { hips: 0, spine: 1, chest: 2, neck: 3, head: 4, lUp: 5, lFo: 6, lHa: 7, rUp: 8, rFo: 9, rHa: 10, lTh: 11, lSh: 12, lFt: 13, rTh: 14, rSh: 15, rFt: 16 };
export { B };
// position relative au parent, repos
const SK = [['hips', -1, 0, .96, 0], ['spine', 0, 0, .13, 0], ['chest', 1, 0, .2, 0], ['neck', 2, 0, .25, -.01], ['head', 3, 0, .09, .015], ['lUp', 2, .185, .185, -.01], ['lFo', 5, 0, -.29, 0], ['lHa', 6, 0, -.26, 0], ['rUp', 2, -.185, .185, -.01], ['rFo', 8, 0, -.29, 0], ['rHa', 9, 0, -.26, 0], ['lTh', 0, .095, -.03, 0], ['lSh', 11, 0, -.44, 0], ['lFt', 12, 0, -.42, 0], ['rTh', 0, -.095, -.03, 0], ['rSh', 14, 0, -.44, 0], ['rFt', 15, 0, -.42, 0]];
const REST = []; SK.forEach(([n, p, x, y, z], i) => { const q = V(x, y, z); if (p >= 0) q.add(REST[p]); REST[i] = q; });
export const SKINS = ['#e8b796', '#d9a07c', '#c58a63', '#8d5a3b', '#5e3a26', '#f0c7a8']; export const HAIRS = ['#1b1410', '#3a2618', '#6b4526', '#a67c45', '#55504c', '#c9c5bf'];
const C = c => new THREE.Color(c);
class Builder {
  constructor() { this.p = []; this.c = []; this.i = []; this.si = []; this.sw = []; }
  vert(x, y, z, c, w) { this.p.push(x, y, z); this.c.push(c.r, c.g, c.b); const s = w.length === 1 ? [w[0][0], 0, 0, 0, 1, 0, 0, 0] : [w[0][0], w[1][0], 0, 0, w[0][1], w[1][1], 0, 0]; this.si.push(...s.slice(0, 4)); this.sw.push(...s.slice(4)); return this.p.length / 3 - 1; }
  // rings: [y, rx, rz, cx, cz, poids, couleur|fn(angle)] ; angle 0 = avant (+z)
  loft(rings, N = 12, pw = 2) {
    const base = this.p.length / 3; rings.forEach(r => { for (let k = 0; k < N; k++) { const a = k / N * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), e = 2 / pw; const x = Math.sign(s) * Math.abs(s) ** e * r[1], z = Math.sign(c) * Math.abs(c) ** e * r[2]; const col = typeof r[6] === 'function' ? r[6](a > Math.PI ? a - 2 * Math.PI : a, k) : r[6]; this.vert(r[3] + x, r[0], r[4] + z, col, r[5]); } });
    const up = rings[1][0] > rings[0][0]; for (let j = 0; j < rings.length - 1; j++) for (let k = 0; k < N; k++) { const a = base + j * N + k, b = base + j * N + (k + 1) % N, c = a + N, d = b + N; if (up) this.i.push(a, b, c, b, d, c); else this.i.push(a, c, b, b, c, d); }
    const cap = (j, flip) => { const r = rings[j], m = this.vert(r[3], r[0], r[4], typeof r[6] === 'function' ? r[6](3, 0) : r[6], r[5]), s = base + j * N; for (let k = 0; k < N; k++) flip ? this.i.push(m, s + k, s + (k + 1) % N) : this.i.push(m, s + (k + 1) % N, s + k); }; cap(0, !up); cap(rings.length - 1, up);
  }
  geo(g, bone, color, m) { g = g.index ? g : g; const p = g.attributes.position, b = this.p.length / 3, v = V(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (m) v.applyMatrix4(m); this.vert(v.x, v.y, v.z, color, [[bone, 1]]); } if (g.index) for (let i = 0; i < g.index.count; i++) this.i.push(b + g.index.getX(i)); else for (let i = 0; i < p.count; i++) this.i.push(b + i); }
  box(x, y, z, w, h, d, bone, color, rx = 0, ry = 0, rz = 0) { this.geo(new THREE.BoxGeometry(w, h, d), bone, color, new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1))); }
  sph(x, y, z, rx, ry, rz, bone, color, a = 10, b = 7) { this.geo(new THREE.SphereGeometry(1, a, b), bone, color, new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion(), V(rx, ry, rz))); }
  cyl(x, y, z, r0, r1, h, bone, color, n = 14, rx = 0, rz = 0) { this.geo(new THREE.CylinderGeometry(r0, r1, h, n), bone, color, new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), V(1, 1, 1))); }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4)); g.setIndex(this.i); g.computeVertexNormals(); return g; }
}
/* look : { outfit, top, bottom, shirt, tie, skin, hair, hairStyle, hat, hatColor, glasses, beard, scarf, vest, bag, gun, fem, pack } */
export function buildGear(L) {
  const b = new Builder(), belt = C('#15110d'), dk = c => c.clone().multiplyScalar(.7), fat = L.fat || 1, H = B.head, W = (a, x, c) => c === undefined ? [[a, 1]] : [[a, x], [c, 1 - x]];
  const hc = C(L.hatColor || '#20242a');
  // calotte : arc d'ellipse, dn = plis eventuels
  const dome = (y0, h, rx, rz, c, z = 0, n = 8, e = .5) => { const q = []; for (let i = 0; i <= n; i++) { const t = i / n * 1.5, k = Math.max(.06, Math.cos(t)) ** e; q.push([y0 + h * Math.sin(t), rx * k, rz * k, 0, z, W(H, 1), c]); } b.loft(q, 24); };
  if (L.hat === 'cap') { b.loft([[1.756, .081, .101, 0, 0, W(H, 1), dk(hc)], [1.772, .081, .101, 0, 0, W(H, 1), dk(hc)]], 24); dome(1.77, .092, .08, .1, hc, -.002, 9, .75); for (let i = -4; i <= 4; i++) { const a = i * .13; b.box(Math.sin(a) * .1, 1.768 - Math.abs(i) * .0022, .062 + Math.cos(a) * .072, .017, .007, .085, H, dk(hc), .16, a * .6); } b.sph(0, 1.862, -.002, .008, .005, .008, H, hc); }
  if (L.hat === 'helmet') { dome(1.735, .145, .098, .12, hc, -.004, 9, .7); b.loft([[1.722, .1, .121, 0, -.006, W(H, 1), dk(hc)], [1.738, .099, .121, 0, -.004, W(H, 1), dk(hc)]], 24); b.box(0, 1.79, .112, .04, .035, .02, H, belt, -.25); for (const q of [-1, 1]) b.box(q * .098, 1.76, 0, .012, .03, .08, H, belt); }
  if (L.hat === 'hard') { b.loft([[1.764, .1, .128, 0, .012, W(H, 1), hc], [1.772, .102, .13, 0, .012, W(H, 1), hc], [1.778, .088, .108, 0, 0, W(H, 1), hc]], 26); dome(1.776, .108, .087, .107, hc, 0, 10, .62); for (const q of [-.026, 0, .026]) for (let i = 0; i < 7; i++) { const t = -.95 + i * .317; b.box(q, 1.776 + Math.cos(t) * .108, Math.sin(t) * .092, .009, .012, .034, H, hc, t * .9); } }
  if (L.hat === 'beanie') { b.loft([[1.742, .083, .1, 0, -.004, W(H, 1), dk(hc)], [1.75, .087, .104, 0, -.004, W(H, 1), dk(hc)], [1.782, .087, .104, 0, -.004, W(H, 1), dk(hc)], [1.788, .082, .098, 0, -.004, W(H, 1), dk(hc)]], 24); dome(1.784, .102, .081, .097, hc, -.004, 9, .7); }
  if (L.hat === 'fedora') { b.loft([[1.772, .15, .165, 0, 0, W(H, 1), dk(hc)], [1.78, .145, .16, 0, 0, W(H, 1), hc], [1.784, .083, .1, 0, 0, W(H, 1), belt], [1.805, .082, .099, 0, 0, W(H, 1), belt], [1.807, .083, .1, 0, 0, W(H, 1), hc], [1.88, .06, .08, 0, 0, W(H, 1), hc], [1.875, .02, .05, 0, 0, W(H, 1), dk(hc)]], 16); }
  if (L.hat === 'shemagh') { const c = C(L.hatColor || '#c9b48c'), d2 = c.clone().multiplyScalar(.82); b.loft([[1.748, .084, .103, 0, -.004, W(H, 1), d2], [1.762, .091, .11, 0, -.004, W(H, 1), c], [1.776, .087, .106, 0, -.004, W(H, 1), d2], [1.79, .092, .11, 0, -.006, W(H, 1), c], [1.804, .087, .105, 0, -.008, W(H, 1), d2]], 24); dome(1.8, .08, .086, .104, c, -.008, 7, .7); b.loft([[1.8, .083, .05, 0, -.052, W(H, 1), c], [1.72, .094, .052, 0, -.052, W(H, 1), d2], [1.62, .102, .05, 0, -.05, W(H, .5, B.chest), c], [1.54, .125, .055, 0, -.06, W(B.chest, 1), d2], [1.46, .14, .05, 0, -.075, W(B.chest, 1), c]], 18); b.loft([[1.62, .078, .07, 0, .012, W(H, .4, B.chest), c], [1.58, .1, .092, 0, .016, W(B.chest, 1), d2], [1.545, .118, .098, 0, .02, W(B.chest, 1), c], [1.5, .1, .08, 0, .02, W(B.chest, 1), d2]], 18); }
  if (L.mask) b.loft([[1.605, .05, .06, 0, .03, W(H, 1), hc], [1.66, .069, .087, 0, .02, W(H, 1), hc], [1.71, .076, .098, 0, .012, W(H, 1), hc]], 14);
  if (L.glasses) { const g = C(L.glasses === true ? '#0a0a0c' : L.glasses); for (const s of [1, -1]) { b.box(s * .032, 1.733, .1, .046, .028, .008, H, g, 0, s * .18); b.box(s * .068, 1.738, .05, .005, .006, .1, H, g); } b.box(0, 1.738, .103, .02, .006, .006, H, g); }
  if (L.goggles) b.loft([[1.715, .075, .1, 0, .006, W(H, 1), belt], [1.73, .079, .104, 0, .006, W(H, 1), C('#d9772a')], [1.755, .079, .104, 0, .006, W(H, 1), C('#3a1a08')], [1.765, .076, .099, 0, .004, W(H, 1), belt]], 14);
  if (L.scarf) { const c = C(L.scarf); b.loft([[1.5, .09, .09, 0, .005, W(B.chest, 1), dk(c)], [1.53, .1, .102, 0, .008, W(B.neck, .5, B.chest), c], [1.57, .088, .09, 0, .008, W(B.neck, 1), c], [1.59, .06, .06, 0, .004, W(B.neck, 1), dk(c)]], 14); b.box(.05, 1.38, .137, .07, .28, .022, B.chest, c, -.08, .1); }
  if (L.vest && !L.hiviz) { const c = C(L.vest), hv = L.hiviz; b.loft([[1.06, .172 * fat, .138 * fat, 0, .004, W(B.spine, 1), c], [1.2, .18 * fat, .145 * fat, 0, .006, W(B.spine, .5, B.chest), hv ? C('#e8ebe8') : c], [1.24, .185, .147, 0, .006, W(B.chest, 1), c], [1.42, .18, .138, 0, .002, W(B.chest, 1), c], [1.47, .13, .11, 0, -.004, W(B.chest, 1), dk(c)]], 14, 2.6); if (!hv) for (let i = -1; i < 2; i++) b.box(i * .085, 1.15, .155, .07, .12, .045, B.spine, dk(c)); }
  if (L.pack) b.box(0, 1.27, -.2, .27, .38, .16, B.chest, C(L.pack));
  if (L.bag) { const c = C(L.bag); b.box(-.197, .66, .01, .09, .29, .4, B.rHa, c); b.box(-.197, .815, .01, .02, .025, .12, B.rHa, dk(c)); b.box(-.197, .73, .212, .05, .03, .01, B.rHa, C('#c9a24a')); }
  if (L.gun) { const g = C('#1b1d20'), k = C('#101113'), sn = L.gun === 'sniper', m = C(sn ? '#4a4a3c' : '#2a2c2f'), h = B.rHa, x = -.19, y = .82, q = sn ? 1.35 : 1; /* canon vers -y, dessus vers -z */
    const bx = (dy, dz, w, l, t, c, rx = 0) => b.box(x, y + dy, .05 + dz, w, l, t, h, c, rx), cy = (dy, dz, r, l, c, n = 9) => b.cyl(x, y + dy, .05 + dz, r, r, l, h, c, n);
    bx(-.02, 0, .034, .26, .05, g); bx(-.04, -.028, .026, .3, .014, k); bx(-.28 * q, .004, .036, .26 * q, .042, m); for (let i = 0; i < 4; i++) bx((-.2 - i * .05) * q, .004, .039, .018, .026, k); cy(-.52 * q, -.004, .009, .3 * q, k); cy(-.68 * q, -.004, .014, .07, k); bx(-.4 * q, -.026, .006, .012, .03, k);
    bx(.14, .008, .024, .12, .03, k); bx(.25, .016, .03, .13, .085, m); bx(.318, .016, .032, .014, .096, k); bx(.05, .065, .026, .042, .1, k, -.35); bx(-.07, sn ? .05 : .1, .022, .055, sn ? .07 : .15, k, .16); bx(-.0, .045, .008, .06, .008, g);
    if (sn) { cy(-.03, -.062, .017, .24, k, 12); cy(-.16, -.062, .025, .06, k, 12); cy(.1, -.062, .021, .05, k, 12); } else { bx(-.04, -.05, .026, .06, .034, k); } }
  if (L.radio) b.box(.15, 1.0, -.08, .04, .1, .04, B.hips, belt);
  if (L.holster) b.box(-.18, .9, .0, .035, .13, .08, B.rTh, belt);
  if (!b.p.length) return null; const g = b.build(); return { p: b.p, c: b.c, si: b.si, sw: b.sw, i: b.i, n: g.attributes.normal.array, rest: REST };
}
// ---------- poses : 17 os x 3 angles ----------
const NB = 17, set = (p, b, x = 0, y = 0, z = 0) => { p[b * 3] = x; p[b * 3 + 1] = y; p[b * 3 + 2] = z; };
const S = Math.sin, K = Math.cos;
export const POSES = {
  idle(p, t, n) { const b = S(t * 1.4 + n) * .02; set(p, B.spine, b, S(t * .3 + n) * .06); set(p, B.head, S(t * .5 + n) * .06, S(t * .37 + n * 2) * .35); set(p, B.lUp, .04 + b, 0, .1); set(p, B.rUp, .02, 0, -.1); set(p, B.lFo, -.22); set(p, B.rFo, -.25); set(p, B.lTh, -.03, .1, .03); set(p, B.rTh, .03, -.1, -.03); set(p, B.hips, 0, S(t * .25 + n) * .05); },
  talk(p, t, n) { POSES.idle(p, t, n); const g = Math.max(0, S(t * .8 + n)); set(p, B.rUp, -.5 - g * .35 + S(t * 3.1) * .1, 0, -.2 - g * .15); set(p, B.rFo, -1.2 - S(t * 2.3 + n) * .35); set(p, B.lUp, -.25 - S(t * 1.7) * .12 * g, 0, .14); set(p, B.lFo, -.8 - S(t * 2.7) * .25 * g); set(p, B.head, S(t * 2.2) * .06, S(t * .9 + n) * .15); },
  listen(p, t, n) { POSES.idle(p, t, n); set(p, B.lUp, -.35, 0, -.05); set(p, B.rUp, -.35, 0, .05); set(p, B.lFo, -1.65, 0, -.9); set(p, B.rFo, -1.6, 0, .9); set(p, B.head, .05 + Math.max(0, S(t * 1.7)) * .08, S(t * .4) * .1); },
  phone(p, t, n) { POSES.idle(p, t, n); set(p, B.rUp, -.75, 0, -.55); set(p, B.rFo, -2.35, 0, .35); set(p, B.head, .05, -.12, -.12); set(p, B.lUp, -.15, 0, .12); set(p, B.lFo, -.5 - S(t * 1.8) * .3); },
  smoke(p, t, n) { POSES.idle(p, t, n); const k = Math.max(0, S(t * .55 + n)) ** 2; set(p, B.rUp, -.35 - k * .6, 0, -.15 - k * .1); set(p, B.rFo, -1.1 - k * 1.25, 0, .2 * k); set(p, B.lUp, -.05, 0, .12); },
  drink(p, t, n) { POSES.idle(p, t, n); const k = Math.max(0, S(t * .45 + n)) ** 3; set(p, B.rUp, -.4 - k * .65, 0, -.12); set(p, B.rFo, -1.35 - k * .9, 0, .2 * k); set(p, B.head, -.18 * k, S(t * .5 + n) * .3); },
  lean(p, t, n) { set(p, B.spine, .28, S(t * .3) * .08); set(p, B.chest, .12); set(p, B.head, -.2, S(t * .33 + n) * .45); set(p, B.lUp, -.75, 0, .22); set(p, B.rUp, -.75, 0, -.22); set(p, B.lFo, -.45); set(p, B.rFo, -.45); set(p, B.lTh, -.08, 0, .04); set(p, B.rTh, .14, 0, -.04); set(p, B.rSh, .2); },
  sit(p, t, n) { set(p, B.spine, .06 + S(t * 1.3) * .015); set(p, B.head, S(t * .5) * .06, S(t * .4 + n) * .4); set(p, B.lTh, -1.5, .12, 0); set(p, B.rTh, -1.5, -.12, 0); set(p, B.lSh, 1.45); set(p, B.rSh, 1.45); set(p, B.lUp, -.45, 0, .08); set(p, B.rUp, -.5, 0, -.08); set(p, B.lFo, -.85); set(p, B.rFo, -.85 - Math.max(0, S(t * .7 + n)) * .8); },
  type(p, t, n) { POSES.idle(p, t, n); set(p, B.lUp, -.65, 0, .05); set(p, B.rUp, -.65, 0, -.05); set(p, B.lFo, -.95 + S(t * 9) * .05); set(p, B.rFo, -.95 + S(t * 8 + 1) * .05); set(p, B.head, .3, S(t * .3) * .1); },
  guard(p, t, n) { POSES.idle(p, t, n); set(p, B.rUp, -.28, 0, -.2); set(p, B.rFo, -1.05, 0, .75); set(p, B.rHa, -.2, 0, .1); set(p, B.lUp, -.62, 0, .02); set(p, B.lFo, -.95, 0, -.65); },
  look(p, t, n) { POSES.idle(p, t, n); set(p, B.lUp, -1.25, 0, .35); set(p, B.rUp, -1.25, 0, -.35); set(p, B.lFo, -1.75, 0, -.35); set(p, B.rFo, -1.75, 0, .35); set(p, B.spine, 0, S(t * .4 + n) * .5); set(p, B.head, 0, 0); },
  aim(p, t, n) { set(p, B.hips, 0, -.45); set(p, B.spine, .1, .1); set(p, B.chest, .06, .1); set(p, B.head, .08, .25, .12); set(p, B.rUp, -1.12, .1, -.5); set(p, B.rFo, -.75, 0, .35); set(p, B.rHa, .3, 0, .1); set(p, B.lUp, -1.42, 0, -.3); set(p, B.lFo, -.35, 0, -.2); set(p, B.lTh, -.32, .1); set(p, B.lSh, .3); set(p, B.rTh, .22, -.2); set(p, B.rSh, .18); p.y = -.03; },
  crouch(p, t, n) { set(p, B.spine, .35); set(p, B.chest, .2); set(p, B.head, -.25, S(t * 1.1 + n) * .4); set(p, B.lTh, -1.75, .15); set(p, B.lSh, 1.9); set(p, B.rTh, -.75, -.1); set(p, B.rSh, 2.05); set(p, B.lUp, -.7, 0, .1); set(p, B.rUp, -.6, 0, -.15); set(p, B.lFo, -1.1); set(p, B.rFo, -1.1); set(p, B.rFt, .3); p.y = -.44; },
  cower(p, t, n) { POSES.crouch(p, t, n); set(p, B.spine, .7); set(p, B.head, .35); set(p, B.lUp, -1.9, 0, .3); set(p, B.rUp, -1.9, 0, -.3); set(p, B.lFo, -2); set(p, B.rFo, -2); },
  hands(p, t, n) { POSES.idle(p, t, n); set(p, B.lUp, -2.5, 0, .55 + S(t * 6) * .02); set(p, B.rUp, -2.5, 0, -.55); set(p, B.lFo, -.9); set(p, B.rFo, -.9); },
  kneel(p, t, n) { set(p, B.spine, .15 + S(t * 2) * .03); set(p, B.head, .35, S(t * .7 + n) * .2); set(p, B.lTh, -.15); set(p, B.rTh, -.15); set(p, B.lSh, 1.7); set(p, B.rSh, 1.7); set(p, B.lFt, .6); set(p, B.rFt, .6); set(p, B.lUp, .55, 0, .1); set(p, B.rUp, .55, 0, -.1); set(p, B.lFo, -.6, 0, -.5); set(p, B.rFo, -.6, 0, .5); p.y = -.44; },
  threat(p, t, n) { POSES.idle(p, t, n); set(p, B.rUp, -1.15, 0, -.08); set(p, B.rFo, -.12); set(p, B.rHa, -.1); set(p, B.head, .15, 0); },
  hurt(p, t, n) { POSES.idle(p, t, n); set(p, B.spine, .4); set(p, B.lUp, -.5, 0, -.2); set(p, B.lFo, -1.7, 0, -.4); set(p, B.rUp, -.1, 0, -.1); set(p, B.head, .2); set(p, B.lTh, -.3); set(p, B.lSh, .5); p.y = -.04; },
  dance(p, t, n) { const w = t * 3.4 + n; POSES.idle(p, t, n); set(p, B.hips, 0, S(w) * .2, S(w) * .06); set(p, B.lUp, -.7 + S(w) * .3, 0, .3); set(p, B.rUp, -.7 - S(w) * .3, 0, -.3); set(p, B.lFo, -1.4 + K(w) * .3); set(p, B.rFo, -1.4 - K(w) * .3); set(p, B.lTh, -.12 + S(w) * .12); set(p, B.lSh, .25); set(p, B.rTh, -.12 - S(w) * .12); set(p, B.rSh, .25); p.y = -.03 + Math.abs(S(w)) * .015; },
  walk(p, t, n, sp, o) { const run = sp > 2.2, f = run ? 2.9 : 1.75 + sp * .1, w = o.phase, a = run ? .85 : .48, s = S(w), c = K(w); set(p, B.hips, run ? .12 : .02, s * .09, 0); set(p, B.spine, run ? .12 : .02, -s * .12); set(p, B.head, run ? -.15 : 0, S(t * .4 + n) * .12);
    set(p, B.lTh, -s * a - (run ? .2 : .04)); set(p, B.lSh, Math.max(0, c) * (run ? 1.7 : .95) + .08); set(p, B.lFt, -s * .15); set(p, B.rTh, s * a - (run ? .2 : .04)); set(p, B.rSh, Math.max(0, -c) * (run ? 1.7 : .95) + .08); set(p, B.rFt, s * .15);
    if (o.gun) { set(p, B.rUp, -.3 + s * .08, 0, -.2); set(p, B.rFo, -1.05, 0, .75); set(p, B.lUp, -.65 + s * .08, 0, .02); set(p, B.lFo, -.95, 0, -.65); } else { set(p, B.lUp, s * a * .8, 0, .08); set(p, B.rUp, -s * a * .8, 0, -.08); set(p, B.lFo, run ? -1.4 : -.28 - Math.max(0, -s) * .25); set(p, B.rFo, o.bag ? -.08 : run ? -1.4 : -.28 - Math.max(0, s) * .25); if (o.bag) set(p, B.rUp, -s * .12, 0, -.1); } p.y = Math.abs(c) * (run ? .05 : .022) - .02; },
  dead0(p) { set(p, B.hips, -1.5, .1, 0); set(p, B.spine, -.05); set(p, B.head, -.15, .7); set(p, B.lUp, -.2, 0, 1.2); set(p, B.rUp, -.3, 0, -.7); set(p, B.lFo, -.4); set(p, B.rFo, -.9); set(p, B.lTh, -.1, .2, .2); set(p, B.lSh, .12); set(p, B.rTh, -.55, -.3, -.25); set(p, B.rSh, .95); p.y = -.83; },
  dead1(p) { set(p, B.hips, 1.5, -.1, 0); set(p, B.spine, .05); set(p, B.head, .1, -1); set(p, B.lUp, -2.3, 0, .5); set(p, B.rUp, .15, 0, -.35); set(p, B.lFo, -.6); set(p, B.rFo, -.3); set(p, B.lTh, .05, 0, .2); set(p, B.lSh, .5); set(p, B.rTh, .03, 0, -.12); set(p, B.rSh, .15); set(p, B.lFt, .8); set(p, B.rFt, .8); p.y = -.84; },
  dead2(p) { set(p, B.hips, -.2, 0, 1.45); set(p, B.spine, .3); set(p, B.chest, .15); set(p, B.head, .3, .2, .3); set(p, B.lUp, -.9, 0, .2); set(p, B.rUp, -1.2, 0, -.2); set(p, B.lFo, -.8); set(p, B.rFo, -.6); set(p, B.lTh, -.6); set(p, B.lSh, 1); set(p, B.rTh, -.9); set(p, B.rSh, 1.2); p.y = -.8; },
  fold(p) { set(p, B.spine, .5); set(p, B.chest, .3); set(p, B.head, .5); set(p, B.lTh, -1.1); set(p, B.rTh, -.9); set(p, B.lSh, 1.9); set(p, B.rSh, 1.8); set(p, B.lUp, .1, 0, .3); set(p, B.rUp, .1, 0, -.3); set(p, B.lFo, -.4); set(p, B.rFo, -.4); p.y = -.4; }
};
const tmp = V(), ID = new THREE.Matrix4();
export class Character {
  constructor(look, lambert) {
    this.look = look; const { geo: g, skel, who } = person(look, buildGear(look)), mo = { vertexColors: true, map: TEX.map, alphaTest: .45, side: THREE.DoubleSide }; this.skel = skel; this.who = who; this.mat = lambert ? new THREE.MeshLambertMaterial(mo) : new THREE.MeshStandardMaterial({ ...mo, normalMap: TEX.normal, roughness: .72, envMapIntensity: .9 });
    this.mesh = new THREE.SkinnedMesh(g, this.mat); this.bones = SK.map(([n], i) => { const b = new THREE.Bone(); b.name = n; b.position.copy(skel.loc[i]); return b; }); SK.forEach(([, p], i) => { if (p >= 0) this.bones[p].add(this.bones[i]); });
    this.root = new THREE.Group(); this.mesh.add(this.bones[0]); this.mesh.bind(new THREE.Skeleton(this.bones, skel.inv.map(m => m.clone())), ID); this.mesh.boundingSphere = new THREE.Sphere(V(0, .8, 0), 1.7); this.mesh.castShadow = this.mesh.receiveShadow = true; this.root.add(this.mesh);
    this.cur = new Float32Array(NB * 3); this.tgt = new Float32Array(NB * 3); this.cy = 0; this.n = rand(0, 20); this.phase = rand(0, 6); this.h = look.h || 1; this.root.scale.setScalar(this.h); this.pose('idle', 0, 1, 0);
  }
  pose(name, t, dt, speed, k = 9) {
    const p = this.tgt; p.fill(0); p.y = 0; if (speed > .05) { this.phase += dt * (speed > 2.2 ? 3.2 * speed : 2.6 + speed * 3.1); POSES.walk(p, t, this.n, speed, { phase: this.phase, gun: this.look.gun, bag: this.look.bag }); k = 14; } else (POSES[name] || POSES.idle)(p, t, this.n);
    const e = 1 - Math.exp(-k * dt); for (let i = 0; i < p.length; i++) this.cur[i] += (p[i] - this.cur[i]) * e; this.cy += (p.y - this.cy) * e; for (let i = 0; i < NB; i++) this.bones[i].rotation.set(this.cur[i * 3], this.cur[i * 3 + 1], this.cur[i * 3 + 2], 'YXZ'); this.bones[0].position.y = this.skel.loc[0].y + this.cy;
  }
  bone(i, out = V()) { return out.setFromMatrixPosition(this.bones[i].matrixWorld); }
  thermal(on) { this.mat.emissive.set(on ? '#ffffff' : '#000000'); this.mat.emissiveIntensity = on ? 9 : 0; }
  dispose() { this.mesh.geometry.dispose(); this.mat.dispose(); this.mesh.skeleton.dispose(); }
}
const pk = a => a[Math.floor(Math.random() * a.length)];
export const LOOKS = {
  base: () => { const fem = Math.random() < .4; return { skin: pk(SKINS), hair: pk(HAIRS), hairStyle: fem ? pk(['long', 'bun', 'short']) : pk(['short', 'short', 'bald']), beard: !fem && Math.random() < .3, fem, h: fem ? rand(.92, 1) : rand(.97, 1.05) }; },
  guard: (o = {}) => ({ ...LOOKS.base(), fem: false, hairStyle: 'short', h: rand(.98, 1.05), outfit: 'tac', top: '#2c3036', bottom: '#24272b', vest: '#14171a', hat: 'cap', hatColor: '#15181c', boots: true, gun: 'smg', gloves: '#15161a', radio: true, ...o }),
  suit: (o = {}) => ({ ...LOOKS.base(), outfit: 'suit', top: pk(['#23262f', '#3a3d45', '#1d2438', '#4a4038']), tie: pk(['#7a1f24', '#1f3a6b', '#2f2f33', '#8a6a2a']), ...o }),
  civil: (o = {}) => { const b = LOOKS.base(); return { ...b, outfit: b.fem && Math.random() < .5 ? 'dress' : pk(['suit', 'tac', 'tac', 'coat']), top: pk(['#8a3b3b', '#38597a', '#c9b99a', '#4f6b4a', '#7a5a88', '#d8d4cc', '#2f4858', '#b0703a']), bottom: pk(['#2c3444', '#4a4238', '#23262d', '#6b6250']), ...o }; },
  worker: (o = {}) => ({ ...LOOKS.base(), fem: false, hairStyle: 'short', outfit: 'tac', top: '#33507a', bottom: '#2f3f58', vest: '#e8641b', hiviz: true, hat: 'hard', hatColor: '#f0b81e', boots: true, ...o }),
  snow: (o = {}) => LOOKS.guard({ top: '#c9ced3', bottom: '#aab1b8', vest: '#5a636b', hat: 'beanie', hatColor: '#3b444d', scarf: '#2f363d', pack: '#6b7075', ...o }),
  desert: (o = {}) => LOOKS.guard({ top: '#7d6a4a', bottom: '#5f5238', vest: '#3f3827', hat: 'shemagh', hatColor: pk(['#b79a6a', '#8f3f34', '#d6cbb0']), ...o }),
  villager: (o = {}) => ({ ...LOOKS.base(), outfit: 'coat', top: pk(['#b9a988', '#8a7a5e', '#6d7a86', '#d8cfba']), bottom: '#6b5c44', ...o }),
  summer: (o = {}) => { const b = LOOKS.base(); return { ...b, outfit: b.fem && Math.random() < .5 ? 'dress' : 'summer', top: pk(['#e9e4d8', '#e07a5f', '#3d8f9f', '#f2cc8f', '#81b29a']), bottom: pk(['#d8c9a8', '#3d5a80', '#e9e4d8']), shorts: !b.fem, glasses: Math.random() < .4, ...o }; }
};
