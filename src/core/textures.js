// Matieres photographiees CC0 (tools/assets/surfaces.py) ; l'eau et les facades lointaines restent peintes par le code.
import * as THREE from 'three';
import { fbm, noise, clamp, smooth, rng } from './util.js';
import plasterC from '../assets/surf/plaster.webp'; import plasterN from '../assets/surf/plaster-n.webp';
import brickC from '../assets/surf/brick.webp'; import brickN from '../assets/surf/brick-n.webp';
import concreteC from '../assets/surf/concrete.webp'; import concreteN from '../assets/surf/concrete-n.webp';
import zincC from '../assets/surf/zinc.webp'; import zincN from '../assets/surf/zinc-n.webp';
import tileC from '../assets/surf/tile.webp'; import tileN from '../assets/surf/tile-n.webp';
import woodC from '../assets/surf/wood.webp'; import woodN from '../assets/surf/wood-n.webp';
import metalC from '../assets/surf/metal.webp'; import metalN from '../assets/surf/metal-n.webp';
import corrugC from '../assets/surf/corrug.webp'; import corrugN from '../assets/surf/corrug-n.webp';
import asphaltC from '../assets/surf/asphalt.webp'; import asphaltN from '../assets/surf/asphalt-n.webp';
import paveC from '../assets/surf/pave.webp'; import paveN from '../assets/surf/pave-n.webp';
import slabC from '../assets/surf/slab.webp'; import slabN from '../assets/surf/slab-n.webp';
import snowC from '../assets/surf/snow.webp'; import snowN from '../assets/surf/snow-n.webp';
import rockC from '../assets/surf/rock.webp'; import rockN from '../assets/surf/rock-n.webp';
import sandC from '../assets/surf/sand.webp'; import sandN from '../assets/surf/sand-n.webp';
import adobeC from '../assets/surf/adobe.webp'; import adobeN from '../assets/surf/adobe-n.webp';
import grassC from '../assets/surf/grass.webp'; import grassN from '../assets/surf/grass-n.webp';
import clothC from '../assets/surf/cloth.webp'; import clothN from '../assets/surf/cloth-n.webp';
import barkC from '../assets/surf/bark.webp'; import barkN from '../assets/surf/bark-n.webp';
import foliage from '../assets/surf/foliage.webp'; import rooms from '../assets/surf/rooms.webp';
const PH = { plaster: [plasterC, plasterN, 3], brick: [brickC, brickN, 1.3], concrete: [concreteC, concreteN, 4], zinc: [zincC, zincN, 2.4], tile: [tileC, tileN, 2], wood: [woodC, woodN, 1.6], metal: [metalC, metalN, 2], corrug: [corrugC, corrugN, 2.4], asphalt: [asphaltC, asphaltN, 4], pave: [paveC, paveN, 2.2], slab: [slabC, slabN, 2.4], snow: [snowC, snowN, 7], rock: [rockC, rockN, 7], sand: [sandC, sandN, 6], adobe: [adobeC, adobeN, 3], grass: [grassC, grassN, 5], cloth: [clothC, clothN, 1], bark: [barkC, barkN, 1.4] };
export const EXTRA = {};
const image = url => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
const photo = (img, srgb, k) => { let s = img; if (k < 1) { s = document.createElement('canvas'); s.width = img.width * k; s.height = img.height * k; s.getContext('2d').drawImage(img, 0, 0, s.width, s.height); } const t = new THREE.Texture(s); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
export async function loadSurfaces(low) { const k = low ? .5 : 1; await Promise.all(Object.entries(PH).map(async ([n, [c, m, meters]]) => { const [a, b] = await Promise.all([image(c), image(m)]); cache[n] = { map: photo(a, true, k), normalMap: photo(b, false, k), meters }; })); const [f, r] = await Promise.all([image(foliage), image(rooms)]); EXTRA.leaf = photo(f, true, k); EXTRA.rooms = photo(r, true, k); }
const cache = {};
const fr = x => x - Math.floor(x);
// Chaque recette : (u,v) dans [0,1[ -> [hauteur, clarte, rugosite]
const R = {
  water: { size: 256, m: 9, n: 1.6, f: (u, v) => { const a = fbm(u * 5, v * 5, 5, 5); return [1 - Math.abs(a * 2 - 1), 1, .1]; } }
};
export function tex(name) {
  if (cache[name]) return cache[name];
  const r = R[name], S = r.size, H = new Float32Array(S * S), col = new Uint8Array(S * S * 4), nor = new Uint8Array(S * S * 4), rgh = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, q = r.f(x / S, y / S); H[i] = q[0];
    const c = clamp(q[1], 0, 1) * 255; col[i * 4] = col[i * 4 + 1] = col[i * 4 + 2] = c; col[i * 4 + 3] = 255;
    rgh[i * 4] = rgh[i * 4 + 1] = rgh[i * 4 + 2] = clamp(q[2], 0, 1) * 255; rgh[i * 4 + 3] = 255;
  }
  const k = r.n * S / 256;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = (H[y * S + (x + 1) % S] - H[y * S + (x + S - 1) % S]) * k, dy = (H[((y + 1) % S) * S + x] - H[((y + S - 1) % S) * S + x]) * k;
    const l = 1 / Math.hypot(dx, dy, 1), i = (y * S + x) * 4;
    nor[i] = (-dx * l * .5 + .5) * 255; nor[i + 1] = (-dy * l * .5 + .5) * 255; nor[i + 2] = (l * .5 + .5) * 255; nor[i + 3] = 255;
  }
  const mk = (d, srgb) => { const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  return cache[name] = { map: mk(col, true), normalMap: mk(nor), roughnessMap: mk(rgh), meters: r.m };
}
// Facades lointaines : grille de fenetres, certaines eclairees
export function facade(name, o = {}) {
  if (cache[name]) return cache[name];
  const { cols = 16, rows = 16, lit = .35, wall = '#555', glass = '#0c1118', tints = ['#ffd9a0', '#ffe9c8', '#cfe4ff'], wx = .62, wy = .6, seed = 5, meters = 48 } = o;
  const S = 1024, r = rng(seed), mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; };
  const a = mk(), e = mk(), ca = a.getContext('2d'), ce = e.getContext('2d');
  ca.fillStyle = wall; ca.fillRect(0, 0, S, S); ce.fillStyle = '#000'; ce.fillRect(0, 0, S, S);
  const cw = S / cols, ch = S / rows;
  for (let y = 0; y < rows; y++) {
    const band = r() < .12;
    for (let x = 0; x < cols; x++) {
      const X = x * cw + cw * (1 - wx) / 2, Y = y * ch + ch * (1 - wy) / 2, W = cw * wx, H = ch * wy;
      ca.fillStyle = glass; ca.fillRect(X, Y, W, H);
      if (r() < lit || (band && r() < .8)) {
        ce.globalAlpha = .25 + r() * .75; ce.fillStyle = r.pick(tints); ce.fillRect(X, Y, W, H);
        ce.globalAlpha = .5; ce.fillStyle = '#000'; if (r() < .5) ce.fillRect(X, Y, W, H * r() * .6); if (r() < .4) ce.fillRect(X + W * r(), Y + H * .5, W * .2, H * .5); ce.globalAlpha = 1;
      }
    }
  }
  const t = (c) => { const q = new THREE.CanvasTexture(c); q.wrapS = q.wrapT = THREE.RepeatWrapping; q.colorSpace = THREE.SRGBColorSpace; q.anisotropy = 8; return q; };
  return cache[name] = { map: t(a), emissiveMap: t(e), meters };
}
let softT; export function soft() { if (softT) return softT; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.4, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return softT = new THREE.CanvasTexture(c); }
export function sign(text, color, bg = '#07070c', w = 512, h = 128, font = 'bold 84px "Barlow Condensed", sans-serif') {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, w, h); x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = color; x.shadowColor = color; x.shadowBlur = 22;
  if (h > w) { const L = [...text]; L.forEach((l, i) => x.fillText(l, w / 2, (i + .5) * h / L.length)); } else x.fillText(text, w / 2, h / 2 + 4, w - 20);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
