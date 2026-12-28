import * as THREE from 'three';
export const RIFLES = [
  { id: 'merle', name: 'Merle M1', cal: '7,62 mm', price: 0, v: 820, dmg: 1, pierce: false, stab: .55, zoom: 12, mag: 5, bolt: 1.25, reload: 2.6, desc: 'Fusil à verrou d’entraînement. Fiable, honnête, sans surprise.', c: ['#4b3522', '#16181a'], len: .62, style: 'wood' },
  { id: 'epervier', name: 'Épervier SR', cal: '6,5 mm', price: 4000, v: 860, dmg: 1, pierce: false, stab: .6, zoom: 14, mag: 10, bolt: .42, reload: 2.2, desc: 'Semi-automatique. Idéal quand les cibles sont nombreuses et pressées.', c: ['#5b5a4a', '#1b1d1f'], len: .55, style: 'dmr' },
  { id: 'faucon', name: 'Faucon LR', cal: '.338', price: 9000, v: 960, dmg: 2, pierce: true, stab: .78, zoom: 20, mag: 5, bolt: 1.05, reload: 2.5, desc: 'Longue portée, trajectoire tendue. Traverse les gilets lourds.', c: ['#3e4a52', '#111315'], len: .74, style: 'chassis' },
  { id: 'gerfaut', name: 'Gerfaut AM', cal: '12,7 mm', price: 16000, v: 900, dmg: 4, pierce: true, stab: .7, zoom: 26, mag: 5, bolt: .8, reload: 3.4, desc: 'Antimatériel. Arrête un moteur d’une balle et ignore tout blindage.', c: ['#8a7a58', '#1a1a1a'], len: .9, style: 'heavy' }
];
export const UPGRADES = [
  { id: 'optic', name: 'Optique', desc: 'Grossissement maximal ×1,2 par niveau', prices: [1200, 2600, 5000] },
  { id: 'stab', name: 'Bipied & crosse', desc: 'Réduit le tremblement de la visée', prices: [1200, 2600, 5000] },
  { id: 'breath', name: 'Souffle', desc: 'Retient la respiration plus longtemps', prices: [1000, 2200, 4200] },
  { id: 'hands', name: 'Mécanisme', desc: 'Réarmement et rechargement plus rapides', prices: [1000, 2200, 4200] },
  { id: 'thermal', name: 'Vision thermique', desc: 'Révèle les corps chauds dans la nuit et le blizzard', prices: [3500] }
];
// Modele 3D (canon vers -z)
export function rifleModel(r) {
  const g = new THREE.Group(), P = new THREE.MeshStandardMaterial({ color: r.c[0], roughness: r.style === 'wood' ? .5 : .62, metalness: .05 }), D = new THREE.MeshStandardMaterial({ color: r.c[1], roughness: .36, metalness: .75 }), K = new THREE.MeshStandardMaterial({ color: '#0c0d0e', roughness: .7, metalness: .2 }), G = new THREE.MeshStandardMaterial({ color: '#223a66', roughness: .04, metalness: .9 }), Br = new THREE.MeshStandardMaterial({ color: '#b08a3c', roughness: .3, metalness: .9 });
  const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0, p = g) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.rotation.set(rx, ry, rz); q.castShadow = q.receiveShadow = true; p.add(q); return q; };
  const box = (m, x, y, z, w, h, d, rx = 0, p) => { const s = new THREE.Shape(), b = Math.min(w, h) * .22, a = w / 2, c = h / 2; s.moveTo(-a + b, -c); s.lineTo(a - b, -c); s.lineTo(a, -c + b); s.lineTo(a, c - b); s.lineTo(a - b, c); s.lineTo(-a + b, c); s.lineTo(-a, c - b); s.lineTo(-a, -c + b); const e = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); e.translate(0, 0, -d / 2); return add(e, m, x, y, z, rx, 0, 0, p); };
  const tube = (m, x, y, z, ra, rb, l, n = 22, p) => add(new THREE.CylinderGeometry(rb, ra, l, n), m, x, y, z, -Math.PI / 2, 0, 0, p);
  const side = (pts, w, m) => { const s = new THREE.Shape(); pts.forEach((q, i) => i ? s.lineTo(q[0], q[1]) : s.moveTo(q[0], q[1])); const e = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: true, bevelSize: .006, bevelThickness: .008, bevelSegments: 2, steps: 1 }); e.translate(0, 0, -w / 2); return add(e, m, 0, 0, 0, 0, -Math.PI / 2, 0); }; // x du profil -> +z
  const L = r.len, hv = r.style === 'heavy';
  box(D, 0, .012, -.06, .046, .05, .34); // boitier
  tube(D, 0, .018, -.23 - L / 2, hv ? .017 : .0135, hv ? .013 : .0095, L); // canon
  if (r.style === 'wood') { side([[-.34, -.012], [-.34, -.042], [-.02, -.05], [.05, -.052], [.09, -.13], [.125, -.135], [.13, -.06], [.17, -.05], [.4, -.125], [.42, -.12], [.42, .0], [.4, .006], [.2, -.004], [.12, -.012]], .034, P); add(new THREE.BoxGeometry(.05, .13, .014), K, 0, -.06, .43); box(K, 0, -.07, -.04, .026, .055, .09); }
  else {
    box(P, 0, 0, -.38, .054, .056, .34); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) box(K, s * .0268, .004, -.25 - i * .05, .003, .016, .03); box(D, 0, .042, -.24, .022, .012, .62); for (let i = 0; i < 20; i++) box(K, 0, .049, .05 - i * .03, .023, .005, .014);
    side([[.02, -.02], [.055, -.02], [.075, -.035], [.115, -.135], [.085, -.145], [.045, -.06], [.02, -.05]], .026, K); box(P, 0, .004, .2, .032, .034, .2); side([[.24, .024], [.43, .024], [.435, -.1], [.4, -.105], [.36, -.03], [.24, -.02]], .03, P); box(K, 0, -.035, .442, .044, .14, .016); box(P, 0, .04, .32, .038, .02, .13); side([[-.09, -.01], [.0, -.01], [-.012, hv ? -.13 : -.1], [-.105, hv ? -.12 : -.095]], .024, K);
  }
  add(new THREE.TorusGeometry(.022, .003, 6, 14, Math.PI), D, 0, -.022, .035, 0, Math.PI / 2, Math.PI); box(D, 0, -.03, .034, .005, .02, .005);
  const sx = r.style === 'wood' ? .066 : .082; // lunette
  tube(K, 0, sx, -.06, .0155, .0155, .24); tube(K, 0, sx, -.225, .0175, .028, .1); tube(K, 0, sx, -.3, .028, .028, .055); tube(K, 0, sx, .09, .021, .0165, .07); tube(K, 0, sx, .13, .0225, .0225, .035); const gl = add(new THREE.CircleGeometry(.025, 24), G, 0, sx, -.3285, 0, Math.PI, 0); add(new THREE.CircleGeometry(.02, 24), G, 0, sx, .1485); add(new THREE.CylinderGeometry(.011, .011, .03, 14), K, 0, sx + .024, -.06); add(new THREE.CylinderGeometry(.011, .011, .03, 14), K, .024, sx, -.06, 0, 0, Math.PI / 2); for (const z of [-.13, .02]) { box(D, 0, (sx + .04) / 2, z, .02, sx - .035, .022); tube(D, 0, sx, z, .019, .019, .018); }
  const mz = -.23 - L; tube(K, 0, .018, mz - .07, hv ? .025 : .019, hv ? .025 : .019, .19); for (let i = 0; i < 3; i++) tube(D, 0, .018, mz - .02 - i * .05, hv ? .0258 : .0197, hv ? .0258 : .0197, .004); // silencieux
  if (r.style !== 'wood') for (const s of [-1, 1]) { const q = add(new THREE.CylinderGeometry(.0055, .005, .2, 8), D, s * .045, -.085, -.5, .25, 0, s * .42); add(new THREE.SphereGeometry(.009, 8, 6), K, s * .087, -.178, -.475); }
  const bolt = new THREE.Group(); g.add(bolt); const bh = add(new THREE.CylinderGeometry(.0045, .0045, .05, 8), D, .042, -.004, .055, 0, 0, 1.15, bolt); add(new THREE.SphereGeometry(.0105, 12, 10), K, .066, -.016, .055, 0, 0, 0, bolt); tube(D, 0, .018, .1, .012, .012, .05, 14, bolt); g.userData = { bolt, muzzle: mz - .17 };
  return g;
}
