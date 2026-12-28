import * as THREE from 'three';
import { V, rand, pick, angDiff, damp, clamp } from '../core/util.js';
import { Character, B } from '../world/characters.js';
// Personnage non joueur : routine -> soupcon -> alerte (tir, fuite ou panique)
export class NPC {
  constructor(g, o) {
    Object.assign(this, { role: 'guard', speed: 1.25, armor: 0, path: null, loop: true, name: '', act: null, cover: null, flee: null }, o); this.g = g; this.ch = new Character(o.look, g.R.q.lambert); this.pos = V(...o.at); if (this.ter) this.pos.y = g.w.height(this.pos.x, this.pos.z); this.ch.root.position.copy(this.pos); this.yaw = this.faceOf(o.face ?? 0); this.ch.root.rotation.y = this.yaw; g.w.scene.add(this.ch.root); this.alive = true; this.state = 'calm'; this.i = 0; this.t = 0; this.spd = 0; this.T = rand(0, 20); this.fireT = rand(1, 2.5); this.seenT = rand(0, .5); this.hp = o.hp || 1; this.pose = this.act || (o.look.gun ? 'guard' : 'idle');
    for (let k = 0; k < 20; k++) this.ch.pose(this.pose, this.T, .1, 0);
  }
  faceOf(f) { return Array.isArray(f) ? Math.atan2(f[0] - this.pos.x, f[f.length - 1] - this.pos.z) : f; }
  head(out = V()) { return out.set(0, .1, .012).applyMatrix4(this.ch.bones[B.head].matrixWorld); }
  move(p, sp, dt) { const dx = p[0] - this.pos.x, dz = p[p.length - 1] - this.pos.z, d = Math.hypot(dx, dz); if (d < .08) { if (p.length === 3 && !this.ter) this.pos.y = p[1]; this.spd = 0; return true; } this.yaw += angDiff(this.yaw, Math.atan2(dx, dz)) * (1 - Math.exp(-7 * dt)); this.spd = sp; const s = Math.min(d, sp * dt); if (p.length === 3 && !this.ter) this.pos.y += (p[1] - this.pos.y) * s / d; this.pos.x += dx / d * s; this.pos.z += dz / d * s; if (this.ter) this.pos.y = this.g.w.height(this.pos.x, this.pos.z); return false; }
  go(path, o = {}) { this.scr = { path, i: 0, run: o.run ?? true, then: o.then, pose: o.pose, speed: o.speed }; }
  suspect(p) { if (!this.alive || this.state !== 'calm' || this.still) return; this.state = 'susp'; this.st = 0; this.sp = p.clone(); }
  alert() { if (!this.alive || this.state === 'alert' || this.still) return; this.state = 'alert'; this.react = rand(.15, .7); if (this.role !== 'guard' && this.flee) this.go(this.flee, { then: () => this.g.onEscape(this) }); }
  update(dt) { if (this.freeze && this.alive) return;
    this.T += dt; const c = this.ch; if (!this.alive) return this.dead(dt); this.spd = 0; let pose = this.pose, k = 9;
    if (this.react > 0) { this.react -= dt; pose = this.look.gun ? 'guard' : 'idle'; }
    else if (this.scr) { const s = this.scr; if (s.i < s.path.length) { if (this.move(s.path[s.i], s.speed || (s.run ? 4.3 : this.speed), dt)) s.i++; } else { this.scr = null; if (s.pose) this.pose = s.pose; s.then?.(this); if (!this.alive) return; } pose = this.pose; }
    else if (this.state === 'susp') { this.st += dt; this.yaw += angDiff(this.yaw, Math.atan2(this.sp.x - this.pos.x, this.sp.z - this.pos.z)) * dt * 4; pose = this.look.gun ? 'guard' : 'idle'; if (this.st > 5.5) this.state = 'calm'; }
    else if (this.state === 'alert') {
      if (this.role === 'guard') { if (this.cover) { this.go([this.cover]); this.cover = null; } else { const e = this.g.w.eye; this.yaw += angDiff(this.yaw, Math.atan2(e.x - this.pos.x, e.z - this.pos.z)) * dt * 6; this.fireT -= dt; pose = this.fireT > 1.7 ? 'crouch' : 'aim'; if (this.fireT < .9 && !this.b1) { this.b1 = 3; this.bt = 0; } if (this.b1 > 0) { this.bt -= dt; if (this.bt <= 0) { this.bt = .14; this.b1--; this.shoot(); } } if (this.fireT < 0) { this.fireT = rand(3, 5.5) * this.g.D.pace; this.b1 = 0; } } }
      else if (!this.flee) pose = this.panic || 'cower';
    } else if (this.path?.length) { const s = this.path[this.i]; if (Array.isArray(s)) { if (this.move(s, this.speed, dt)) this.next(); } else { this.t += dt; pose = s.do; if (s.face !== undefined) this.yaw += angDiff(this.yaw, this.faceOf(s.face)) * dt * 5; if (this.t > (s.t || 4) * (this.jit ||= rand(.85, 1.2))) { this.t = 0; this.jit = 0; this.next(); } } }
    if (this.lock !== undefined && !this.spd) this.yaw = this.lock; c.root.position.copy(this.pos); c.root.rotation.y = this.yaw; c.pose(pose, this.T, dt, this.spd, k); this.vis = pose;
    // un temoin decouvre un corps
    if ((this.seenT -= dt) < 0) { this.seenT = .35; if (this.state !== 'alert' && !this.blind && !this.still) for (const n of this.g.npcs) { if (n.alive || n.found || n === this || n.gone) continue; const dx = n.pos.x - this.pos.x, dz = n.pos.z - this.pos.z, d = Math.hypot(dx, dz); if (d > 24 || Math.abs(n.pos.y - this.pos.y) > 3 || (d > 2.5 && Math.abs(angDiff(this.yaw, Math.atan2(dx, dz))) > 1.05)) continue; if (!this.g.w.clear(V(this.pos.x, this.pos.y + 1.6, this.pos.z), V(n.pos.x, n.pos.y + .5, n.pos.z))) continue; n.found = true; this.g.witness(this, n.accident); break; } }
  }
  next() { this.i++; if (this.i >= this.path.length) { this.i = 0; if (!this.loop) { this.path = null; this.onEnd?.(this); } } }
  shoot() { const g = this.g, m = this.ch.bone(B.rHa).add(V(0, .1, 0)); g.fx.b.emit(m.x, m.y, m.z, 0, 0, 0, .7, .06, 9, 5, 2, 1); const e = g.w.eye; if (this.aimAt) { this.aimAt(m); return; } g.fx.tracer(m, e.clone().add(V(rand(-2, 2), rand(-1.5, 1), rand(0, 2))), 1); g.audio.gun(.7); if (Math.random() < g.D.hit * (g.scoped ? 1 : .35)) g.hurt(rand(6, 11) * g.D.dmg, m); else if (Math.random() < .5) g.audio.whiz(); }
  die(dir, o = {}) { if (!this.alive) return; this.alive = false; this.accident = !!o.accident; this.d = 0; this.vy = 0; this.scr = null; const f = V(Math.sin(this.yaw), 0, Math.cos(this.yaw)), k = f.dot(dir); this.dp = o.head ? (k < 0 ? 'dead0' : 'dead1') : pick(k < 0 ? ['dead0', 'dead2'] : ['dead1', 'dead2']); this.push = V(dir.x, 0, dir.z).normalize().multiplyScalar(o.force || .9); this.fold = !o.force && !o.head && Math.random() < .7; this.y0 = this.pos.y; }
  dead(dt) { if (this.settled) return; this.d += dt; const c = this.ch; c.pose(this.fold && this.d < .3 ? 'fold' : this.dp, this.T, dt, 0, this.fold ? 6.5 : 5); if (this.d < .7) { this.pos.x += this.push.x * dt; this.pos.z += this.push.z * dt; } this.vy -= 9.8 * dt; const fl = this.ter && this.g.w.height ? this.g.w.height(this.pos.x, this.pos.z) : this.g.w.floor(this.pos.x, this.pos.y, this.pos.z); this.pos.y += this.vy * dt; if (this.pos.y < fl) { this.pos.y = fl; this.vy = 0; } c.root.position.copy(this.pos); if (this.d > 2.5 && this.vy === 0) this.settled = true; }
}
// distance minimale entre deux segments : renvoie [distance, t sur le premier]
const d1 = V(), d2 = V(), rr = V();
export function segSeg(p1, q1, p2, q2) { d1.subVectors(q1, p1); d2.subVectors(q2, p2); rr.subVectors(p1, p2); const a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(rr), c = d1.dot(rr), b = d1.dot(d2), den = a * e - b * b; let s = den > 1e-9 ? clamp((b * f - c * e) / den, 0, 1) : 0, t = e > 1e-9 ? (b * s + f) / e : 0; if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); } const x = rr.x + d1.x * s - d2.x * t, y = rr.y + d1.y * s - d2.y * t, z = rr.z + d1.z * s - d2.z * t; return [Math.sqrt(x * x + y * y + z * z), s]; }
const LIMB = [[B.lTh, B.lSh, .085], [B.lSh, B.lFt, .07], [B.rTh, B.rSh, .085], [B.rSh, B.rFt, .07], [B.lUp, B.lFo, .06], [B.lFo, B.lHa, .055], [B.rUp, B.rFo, .06], [B.rFo, B.rHa, .055]];
export function hitNPC(n, a, b) {
  const c = n.pos, [q] = segSeg(a, b, V(c.x, c.y, c.z), V(c.x, c.y + 1.9, c.z)); if (q > 1.2) return null; const h = n.head(); let r = segSeg(a, b, h, h.clone().add(V(0, .001, 0))); if (r[0] < .14) return { t: r[1], part: 'head', n };
  r = segSeg(a, b, n.ch.bone(B.hips), n.ch.bone(B.neck)); if (r[0] < .2) return { t: r[1], part: 'body', n }; for (const [i, j, k] of LIMB) { r = segSeg(a, b, n.ch.bone(i), n.ch.bone(j)); if (r[0] < k) return { t: r[1], part: 'limb', n }; } return null;
}
