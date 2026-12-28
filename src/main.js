import * as THREE from 'three';
import { Renderer } from './core/renderer.js';
import { Audio } from './core/audio.js';
import { S, save } from './core/save.js';
import { UI } from './ui/ui.js';
import { Game } from './game/game.js';
import { rifleModel, RIFLES } from './world/rifles.js';
import { loadPeople } from './world/people.js';
import { loadSurfaces } from './core/textures.js';
import { MISSIONS } from './game/missions.js';
const $ = s => document.querySelector(s), R = new Renderer($('#gl')), audio = new Audio(), ui = new UI(audio), g = new Game(R, audio, ui); ui.game = g; ui.app = null;
if (!S.opt.quality) { const m = navigator.deviceMemory || 4, c = navigator.hardwareConcurrency || 4; S.opt.quality = c >= 8 && m >= 8 ? 'high' : m <= 3 || c <= 4 ? 'low' : 'medium'; }
let arm = null, bgLevel = null; const wait = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 30)));
const app = ui.app = {
  applyOpt() { audio.vol = { sfx: S.opt.sfx, music: S.opt.music }; audio.setVol(); document.body.classList.toggle('lefty', S.opt.lefty); },
  async home(then) { arm = null; ui.from = null; ui.armBack = null; document.body.classList.remove('cine', 'intro', 'scoped'); ui.caption(''); R.u.fade.value = 1; const i = MISSIONS.findIndex(m => !S.stars[m.id]), lv = MISSIONS[i < 0 ? 11 : i].level; if (bgLevel !== lv || !g.w || g.mode !== 'menu') { ui.black(true, 'Dernier Souffle', ''); await wait(); await wait(); R.setQuality(S.opt.quality); g.loadLevel(lv); bgLevel = lv; g.mode = 'menu'; audio.tension = .1; } if (then === 'camp') ui.campaign(); else if (then === 'cont') ui.contracts(); else ui.title(); ui.black(false); },
  async play(m) { arm = null; if (!m) return; ui.from = null; audio.init(); ui.black(true, m.title, m.contract ? 'Contrat' : 'Mise en position…'); ui.show(''); document.body.classList.remove('scoped'); await wait(); await new Promise(r => setTimeout(r, 420)); R.setQuality(S.opt.quality); bgLevel = null; ui.m = m; g.start(m); document.body.classList.add('cine', 'intro'); R.u.fade.value = 0; await wait(); ui.black(false); last = performance.now(); },
  pause() { if (g.mode !== 'play' || g.over) return; g.mode = 'paused'; g.hold0(); ui.from = 'pause'; document.body.classList.remove('scoped'); ui.pause(); },
  resume() { ui.from = null; if (g.mode === 'paused') { g.mode = 'play'; ui.show('hud'); ui.scope(g.scoped); } },
  armory() { ui.armBack = ui.cur === 'brief' ? 'brief' : null; const s = new THREE.Scene(); s.background = new THREE.Color('#14161d'); s.environment = g.w.env.texture; s.environmentIntensity = 1.1; const k = new THREE.DirectionalLight('#ffd9ae', 4); k.position.set(2, 3, 2); const f = new THREE.DirectionalLight('#7fa4ff', 1.6); f.position.set(-3, 2, 1); s.add(k, f); s.fog = null; const c = new THREE.PerspectiveCamera(30, 2, .05, 20); arm = { s, c, t: 0 }; const r = ui.sel != null ? RIFLES[ui.sel] : RIFLES.find(r => r.id === S.rifle); ui.sel = RIFLES.indexOf(r); app.showGun(r); ui.armory(); },
  showGun(r) { if (!arm) return; if (arm.g) arm.s.remove(arm.g); arm.g = new THREE.Group(); const m = rifleModel(r); m.position.z = .28 + (r.len - .6) * .5; arm.g.add(m); arm.s.add(arm.g); }
};
// ---------- entrees tactiles ----------
const cv = $('#gl'), pts = new Map(); let pinch = 0;
const down = (e, el) => { audio.init(); if (g.mode === 'intro' || g.mode === 'killcam') { g.skip(); return; } pts.set(e.pointerId, { x: e.clientX, y: e.clientY, c: el === cv }); try { el.setPointerCapture(e.pointerId); } catch { } pinch = 0; };
const move = e => { const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; const two = [...pts.values()].filter(q => q.c); if (two.length === 2 && p.c) { const d = Math.hypot(two[0].x - two[1].x, two[0].y - two[1].y); if (pinch) { if (!g.scoped && d > pinch * 1.04) g.toggleScope(true); g.setZoom(g.zoom * d / pinch); } pinch = d; return; } const k = 360 / innerHeight; g.look(dx * k * 1.15, dy * k * 1.15); };
const up = e => { pts.delete(e.pointerId); pinch = 0; };
cv.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && document.pointerLockElement === cv) { e.button === 2 ? g.toggleScope() : g.fire(); return; } down(e, cv); }); cv.addEventListener('pointermove', e => { if (document.pointerLockElement === cv) g.look(e.movementX * .6, e.movementY * .6); else move(e); }); for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, up);
const btn = (id, on, off, drag) => { const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); audio.init(); b.classList.add('dn'); on(e); if (drag) { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); b.setPointerCapture(e.pointerId); } }); if (drag) b.addEventListener('pointermove', move); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, e => { b.classList.remove('dn'); if (drag) up(e); off?.(e); }); b.addEventListener('contextmenu', e => e.preventDefault()); };
btn('#fire', () => g.fire(), null, true); btn('#scope', () => g.toggleScope(), null, true); btn('#rel', () => g.reload()); btn('#brth', () => g.breathe(true), () => g.hold0(), true); btn('#thm', () => { if (!g.scoped) g.toggleScope(true); g.setThermal(!g.thermal); }); $('#pau').addEventListener('click', () => app.pause());
const zm = $('#zm'), zf = e => { const r = zm.getBoundingClientRect(), t = 1 - Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)); g.setZoom(3 + t * (g.maxZoom - 3)); }; zm.addEventListener('pointerdown', e => { zm.setPointerCapture(e.pointerId); zf(e); }); zm.addEventListener('pointermove', e => e.buttons && zf(e));
addEventListener('contextmenu', e => e.preventDefault()); addEventListener('wheel', e => g.mode === 'play' && g.setZoom(g.zoom * (e.deltaY < 0 ? 1.12 : .89)), { passive: true });
addEventListener('keydown', e => { if (e.repeat) return; const k = e.key.toLowerCase(); if (k === 'escape') ui.back(); if (g.mode === 'intro' || g.mode === 'killcam') { if (k === ' ' || k === 'enter') g.skip(); return; } if (g.mode !== 'play') return; if (k === 'shift') g.breathe(true); if (k === ' ') g.fire(); if (k === 'e') g.toggleScope(); if (k === 'r') g.reload(); if (k === 't') g.setThermal(!g.thermal); if (k === 'l') cv.requestPointerLock?.(); }); addEventListener('keyup', e => e.key === 'Shift' && g.hold0());
let gT = 0; addEventListener('devicemotion', e => { const r = e.rotationRate; if (!r || !S.opt.gyro || g.mode !== 'play') return; const n = performance.now(), dt = Math.min(.05, (n - gT) / 1000); gT = n; const a = screen.orientation?.angle || 0, s = a === 90 ? 1 : a === 270 ? -1 : 0, D = Math.PI / 180; if (s) g.gyro(pitchRate(r, s) * D * dt, yawRate(r, s) * D * dt); });
// Telephone tenu en paysage : l'axe x de l'appareil est vertical, l'axe y horizontal
const yawRate = (r, s) => s * (r.alpha || 0) , pitchRate = (r, s) => -s * (r.beta || 0);
addEventListener('resize', () => { R.resize(); ui.size(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) { app.pause(); audio.c?.suspend(); save(); } else audio.c?.resume(); });
window.__back = () => ui.back() ? 1 : 0;
let last = performance.now(); window.__game = g; window.__app = app; window.__ui = ui;
function loop(now) { requestAnimationFrame(loop); const ms = now - last; last = now; const dt = Math.min(.1, ms / 1000); if (arm) { arm.t += dt; const c = arm.c, a = -1.25 + Math.sin(arm.t * .3) * .55; c.aspect = R.w / R.h; c.setViewOffset(R.w, R.h, -R.w * .13, 0, R.w, R.h); c.position.set(Math.sin(a) * -2.35, .3, Math.cos(a) * 2.35); c.lookAt(0, -.3, 0); R.u.scope.value = 0; R.u.rays.value = 0; R.u.fade.value = 1; const ex = R.u.exposure.value; R.u.exposure.value = 1.7; R.render(arm.s, c); R.u.exposure.value = ex; return; } if (!g.w || window.__hold) return; g.update(dt); if (!document.hidden && ms < 200) R.adapt(ms); }
R.setQuality(S.opt.quality); ui.size(); app.applyOpt(); document.fonts?.load('600 20px "Barlow Condensed"'); ui.black(true, 'Dernier Souffle', ''); Promise.all([loadPeople(S.opt.quality === 'low'), loadSurfaces(S.opt.quality === 'low')]).then(() => app.home()).then(() => requestAnimationFrame(loop)).catch(e => { console.error(e); ui.black(true, 'Impossible de démarrer', 'WebGL 2 est nécessaire : mettez à jour « Android System WebView ». ' + e.message); });
window.__missions = MISSIONS;
