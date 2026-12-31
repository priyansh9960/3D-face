const TY = { float32: Float32Array, uint16: Uint16Array, uint32: Uint32Array, int16: Int16Array, uint8: Uint8Array };
export async function loadPack(name, tick) {
  const [meta, buf] = await Promise.all([fetch(`data/${name}.json`).then(ok).then(r => r.json()), fetch(`data/${name}.bin`).then(ok).then(r => r.arrayBuffer())]);
  const a = {}; for (const k in meta.arrays) { const m = meta.arrays[k]; a[k] = new TY[m.type](buf, m.off, m.n); }
  tick(); return { ...meta, a };
}
function ok(r) { if (!r.ok) throw new Error(`${r.url}: ${r.status}`); return r; }
export function swap(src, from, to) { if (!src.includes(from)) throw new Error('shader hook missing: ' + from.slice(0, 60)); return src.replace(from, to); }
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const mix = (a, b, t) => a + (b - a) * t;
export function rng(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
