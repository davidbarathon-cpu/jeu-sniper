const K = 'dernier-souffle-v1';
const DEF = { money: 0, stars: {}, best: {}, rifle: 'merle', owned: ['merle'], up: { optic: 0, stab: 0, breath: 0, hands: 0, thermal: 0 }, flags: {}, seen: {}, stats: { shots: 0, hits: 0, kills: 0, heads: 0, far: 0, contracts: 0 }, opt: { quality: '', diff: 'recrue', sens: 1, gyro: false, invert: false, sfx: .9, music: .55, killcam: true, vibro: true, lefty: false } };
export let S = structuredClone(DEF);
try { const d = JSON.parse(localStorage.getItem(K)); if (d) for (const k in DEF) S[k] = (DEF[k] && typeof DEF[k] === 'object' && !Array.isArray(DEF[k])) ? { ...DEF[k], ...d[k] } : d[k] ?? DEF[k]; } catch { }
export function save() { try { localStorage.setItem(K, JSON.stringify(S)); } catch { } }
export function wipe() { const o = S.opt; for (const k in DEF) S[k] = structuredClone(DEF[k]); S.opt = o; save(); }
