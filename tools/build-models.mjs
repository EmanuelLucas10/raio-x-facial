// Converte os STL do BodyParts3D em um único arquivo binário leve, já alinhado ao
// rosto de referência do MediaPipe (cm, y para cima, z para a câmera).
// Uso: node tools/build-models.mjs <pasta com stl/, hand/, parts.txt, canonical.obj>
import fs from 'node:fs';
import path from 'node:path';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { readSTL, normals, Grid, solve } from './lib.mjs';

const SRC = process.argv[2], OUT = 'public/models';
await MeshoptSimplifier.ready;
const names = {};
fs.readFileSync(path.join(SRC, 'parts.txt'), 'utf8').split(/\r?\n/).forEach(l => { const p = l.replace(/"/g, '').split('\t'); names[p[0]] = p[1]; });
const canon = fs.readFileSync(path.join(SRC, 'canonical.obj'), 'utf8').split('\n').filter(l => l.startsWith('v ')).map(l => l.trim().split(/\s+/).slice(1, 4).map(Number));

// ---------- alinhamento atlas -> rosto canônico ----------
const skin = readSTL(path.join(SRC, 'stl/FMA7163.stl'), (x, y, z) => z > 1405 && Math.abs(x) < 110);
const front = (x, z) => {
  let b = -1;
  for (let r = 2; r < 12 && b < 0; r += 1) for (let i = 0; i < skin.pos.length; i += 3)
    if (Math.hypot(skin.pos[i] - x, skin.pos[i + 2] - z) < r && (b < 0 || skin.pos[i + 1] < skin.pos[b + 1])) b = i;
  return [x, skin.pos[b + 1], z];
};
const pairs = [];
const pair = (i, x, z, y) => pairs.push([y === undefined ? front(x, z) : [x, y, z], canon[i]]);
for (const [r, l, x, z, y] of [[33, 263, 40, 1528.4], [133, 362, 16.7, 1525.5], [159, 386, 29.5, 1531.6], [145, 374, 29.5, 1523.4],
  [129, 358, 16.6, 1496], [61, 291, 27.6, 1470], [70, 300, 49, 1547], [52, 282, 33, 1549], [107, 336, 10, 1549], [234, 454, 68, 1511, -116]]) {
  pair(r, -x, z, y); pair(l, x, z, y);
}
for (const [i, z, y] of [[4, 1496], [2, 1486], [168, 1534], [0, 1476], [17, 1458], [199, 1441], [152, 1425.5, -170], [10, 1576]]) pair(i, 0, z, y);
// escala e posição do crânio inteiro saem dos próprios pares do rosto; assim a nuca e os lados ficam na proporção certa
const eyeA = [0, -158, 1527], ax = p => [p[0] - eyeA[0], p[2] - eyeA[2], -(p[1] - eyeA[1])].map(v => v / 10);
const mA = [0, 0, 0], mC = [0, 0, 0]; for (const [p, c] of pairs) ax(p).forEach((v, k) => { mA[k] += v / pairs.length; mC[k] += c[k] / pairs.length; });
let sn = 0, sd = 0; for (const [p, c] of pairs) ax(p).forEach((v, k) => { sn += (v - mA[k]) * (c[k] - mC[k]); sd += (v - mA[k]) ** 2; });
const S = sn / sd, eyeC = mA.map((v, k) => mC[k] - v * S); console.log('escala do crânio', S.toFixed(3), eyeC.map(v => v.toFixed(2)).join(' '));
const rough = p => [(p[0] - eyeA[0]) * S / 10 + eyeC[0], (p[2] - eyeA[2]) * S / 10 + eyeC[1], -(p[1] - eyeA[1]) * S / 10 + eyeC[2]];
{ // pontos-âncora na calota craniana
  const cand = []; for (let i = 0; i < skin.pos.length; i += 3) { const [x, y, z] = skin.pos.subarray(i, i + 3); if (z > 1595 || (y > -70 && z > 1500)) cand.push([x, y, z]); }
  const pick = [cand[0]];
  while (pick.length < 18) { let b = 0, bd = -1; for (const c of cand) { const d = Math.min(...pick.map(p => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]))); if (d > bd) { bd = d; b = c; } } pick.push(b); }
  for (const p of pick) pairs.push([p, rough(p)]);
}
function fit(ps, lambda) {
  const n = ps.length, A = [], B = [], P = ps.map(p => rough(p[0]));
  for (let i = 0; i < n + 4; i++) { A.push(new Float64Array(n + 4)); B.push([0, 0, 0]); }
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) A[i][j] = -Math.hypot(P[i][0] - P[j][0], P[i][1] - P[j][1], P[i][2] - P[j][2]);
    A[i][i] += lambda;
    [1, ...P[i]].forEach((v, k) => { A[i][n + k] = v; A[n + k][i] = v; });
    for (let c = 0; c < 3; c++) B[i][c] = ps[i][1][c] - P[i][c];
  }
  const W = solve(A, B);
  return q => {
    const p = rough(q), o = [p[0], p[1], p[2]];
    for (let j = 0; j < n; j++) { const k = -Math.hypot(p[0] - P[j][0], p[1] - P[j][1], p[2] - P[j][2]); for (let c = 0; c < 3; c++) o[c] += W[j][c] * k; }
    for (let c = 0; c < 3; c++) o[c] += W[n][c] + W[n + 1][c] * p[0] + W[n + 2][c] * p[1] + W[n + 3][c] * p[2];
    return o;
  };
}
const apply = (f, pos) => { const o = new Float32Array(pos.length); for (let i = 0; i < pos.length; i += 3) o.set(f([pos[i], pos[i + 1], pos[i + 2]]), i); return o; };
let warp = fit(pairs, 0.3);
const extra = [338, 297, 332, 284, 251, 389, 356, 323, 361, 288, 397, 365, 379, 378, 400, 377, 148, 176, 149, 150, 136, 172, 58, 132, 93, 127, 162, 21, 54, 103, 67, 109, 50, 280, 205, 425, 101, 330, 117, 346, 187, 411];
for (let it = 0; it < 3; it++) {
  const w = apply(warp, skin.pos), g = new Grid(w, 0.5), ps = pairs.slice(); let e = 0;
  for (const i of extra) { const r = g.nearest(...canon[i], 4); e += r.d; if (r.i >= 0) ps.push([[...skin.pos.subarray(r.i, r.i + 3)], canon[i]]); }
  console.log('ICP', it, 'erro médio (cm)', (e / extra.length).toFixed(3));
  warp = fit(ps, 0.6);
}

// ---------- peças da cabeça ----------
const PT = {
  FMA52734: 'Osso frontal', FMA52735: 'Osso occipital', FMA52736: 'Osso esfenoide', FMA52738: 'Osso temporal', FMA52739: 'Osso temporal', FMA52740: 'Osso etmoide',
  FMA52748: 'Mandíbula', FMA52788: 'Osso parietal', FMA52789: 'Osso parietal', FMA52892: 'Zigomático (maçã do rosto)', FMA52893: 'Zigomático (maçã do rosto)',
  FMA53645: 'Osso lacrimal', FMA53646: 'Osso lacrimal', FMA53647: 'Osso nasal', FMA53648: 'Osso nasal', FMA53649: 'Maxila', FMA53650: 'Maxila',
  FMA53655: 'Osso palatino', FMA53656: 'Osso palatino', FMA54737: 'Concha nasal inferior', FMA54738: 'Concha nasal inferior', FMA9710: 'Vômer', FMA71704: 'Cartilagem nasal',
};
const muscleRe = [
  [/orbital part of .* orbicularis oculi|palpebral part/, 'Orbicular do olho'], [/orbicularis oris/, 'Orbicular da boca'], [/frontalis/, 'Músculo frontal'],
  [/temporoparietalis/, 'Temporoparietal'], [/(right|left) temporalis/, 'Temporal (músculo)'], [/masseter/, 'Masseter'], [/pterygoid/, 'Pterigóideo'],
  [/corrugator/, 'Corrugador do supercílio'], [/alaeque nasi/, 'Levantador do lábio e asa do nariz'], [/levator labii superioris/, 'Levantador do lábio superior'],
  [/zygomaticus major/, 'Zigomático maior'], [/zygomaticus minor/, 'Zigomático menor'], [/depressor labii/, 'Abaixador do lábio inferior'],
  [/levator anguli/, 'Levantador do ângulo da boca'], [/mentalis/, 'Mentual'], [/depressor anguli/, 'Abaixador do ângulo da boca'], [/buccinator/, 'Bucinador'],
  [/risorius/, 'Risório'], [/septi nasi/, 'Abaixador do septo nasal'], [/nasalis/, 'Músculo nasal'], [/procerus/, 'Prócero'],
];
const brainRe = [
  [/frontal gyrus|orbital gyri|precentral/, 'Lobo frontal'], [/parietal lobule|postcentral|supramarginal|angular gyrus/, 'Lobo parietal'],
  [/temporal gyrus|fusiform|parahippocampal/, 'Lobo temporal'], [/occipital lobe/, 'Lobo occipital'], [/cerebellum/, 'Cerebelo'], [/pons/, 'Ponte (tronco encefálico)'],
  [/medulla oblongata/, 'Bulbo (tronco encefálico)'], [/midbrain/, 'Mesencéfalo'], [/cingulate/, 'Giro do cíngulo'], [/short gyrus/, 'Ínsula'],
];
const toothName = n => (/central/.test(n) ? 'Incisivo central' : /incisor/.test(n) ? 'Incisivo lateral' : /canine/.test(n) ? 'Canino' : (/second secondary/.test(n) ? 'Segundo ' : 'Primeiro ') + (/premolar/.test(n) ? 'pré-molar' : 'molar')) + (/upper/.test(n) ? ' superior' : ' inferior');
// parte do comprimento do dente ocupada pela coroa
const CROWN = { 'Incisivo central superior': .45, 'Incisivo lateral superior': .41, 'Canino superior': .37, 'Primeiro pré-molar superior': .38, 'Segundo pré-molar superior': .38, 'Primeiro molar superior': .38, 'Segundo molar superior': .38,
  'Incisivo central inferior': .42, 'Incisivo lateral inferior': .4, 'Canino inferior': .41, 'Primeiro pré-molar inferior': .38, 'Segundo pré-molar inferior': .36, 'Primeiro molar inferior': .35, 'Segundo molar inferior': .35 };
const list = [];
for (const f of fs.readdirSync(path.join(SRC, 'stl'))) {
  const id = f.slice(0, -4), n = names[id] || ''; let g, label;
  if (PT[id]) { g = 'bone'; label = PT[id]; }
  else if (/tooth/.test(n)) { g = 'tooth'; label = toothName(n); }
  else if (id === 'FMA7163') { g = 'skin'; label = 'Pele'; }
  else if (id === 'FMA52780') { g = 'skin'; label = 'Orelha'; }
  else if (/optic nerve|optic chiasm/.test(n)) { g = 'brain'; label = 'Nervo óptico'; }
  else if (id === 'FMA12513') { g = 'eye'; label = 'Globo ocular'; }
  else { let m = muscleRe.find(r => r[0].test(n)); if (m) { g = 'muscle'; label = m[1]; } else if ((m = brainRe.find(r => r[0].test(n)))) { g = 'brain'; label = m[1]; } }
  if (g) list.push({ id, n, g, label, file: path.join(SRC, 'stl', f) });
}
const RATIO = { bone: .42, tooth: 1, muscle: .085, brain: .1, skin: .14 };
const simplify = (m, r) => {
  const target = Math.max(300, Math.floor(m.idx.length * r / 3) * 3);
  let [idx] = MeshoptSimplifier.simplify(m.idx, m.pos, 3, target, 1);
  const map = new Int32Array(m.pos.length / 3).fill(-1), keep = []; idx = idx.slice();
  for (let i = 0; i < idx.length; i++) { const v = idx[i]; if (map[v] < 0) { map[v] = keep.length; keep.push(v); } idx[i] = map[v]; }
  return { idx, keep };
};
// segunda lista de triângulos, bem menor, para o Modo leve (usa os mesmos vértices)
const LITE = { bone: .38, tooth: .07, muscle: .45, brain: .3, skin: .5, handBone: .35, handMuscle: .35 };
const lite = (p, g, base) => { const n = p.idx.length, min = g === 'tooth' ? 1200 : 3600; // peças pequenas e finas ficam inteiras, para não abrir furos
  if (n <= min || /nasal|maxilla|ethmoid|lacrimal|vomer/.test(p.n)) return Array.from(p.idx, i => i + base);
  const [x] = MeshoptSimplifier.simplify(p.idx, p.pos, 3, Math.max(min, Math.floor(n * LITE[g] / 3) * 3), g === 'tooth' ? .03 : .012); return Array.from(x, i => i + base); };
const take = (a, keep, s = 3) => { const o = new a.constructor(keep.length * s); keep.forEach((v, i) => { for (let k = 0; k < s; k++) o[i * s + k] = a[v * s + k]; }); return o; };
const volume = (p, x) => { let v = 0; for (let i = 0; i < x.length; i += 3) { const a = x[i] * 3, b = x[i + 1] * 3, c = x[i + 2] * 3; v += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]); } return v; };
const prep = (p, f, ratio) => {
  const raw = readSTL(p.file, p.id === 'FMA7163' ? (x, y, z) => z > 1405 && Math.abs(x) < 110 && z > (y < -150 ? 1418 : y < -60 ? 1418 + (y + 150) * .75 : 1485.5) : undefined);
  const full = f ? apply(f, raw.pos) : raw.pos;
  if (volume(full, raw.idx) < 0) for (let i = 0; i < raw.idx.length; i += 3) [raw.idx[i], raw.idx[i + 1]] = [raw.idx[i + 1], raw.idx[i]];
  const nor = normals(full, raw.idx), s = simplify({ pos: full, idx: raw.idx }, ratio);
  return { ...p, full, pos: take(full, s.keep), nor: take(nor, s.keep), idx: s.idx };
};
// Oclusão ambiente por voxels
function voxels(parts, h) { const s = new Set(); for (const p of parts) for (let i = 0; i < p.full.length; i += 3) s.add((Math.floor(p.full[i] / h) + 512) * 1048576 + (Math.floor(p.full[i + 1] / h) + 512) * 1024 + Math.floor(p.full[i + 2] / h) + 512); return s; }
const DIR = Array.from({ length: 36 }, (_, i) => { const y = 1 - 2 * (i + .5) / 36, a = i * 2.399963; const r = Math.sqrt(1 - y * y); return [Math.cos(a) * r, y, Math.sin(a) * r]; });
function bakeAO(p, vox, h, steps) {
  const n = p.pos.length / 3, ao = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0, tot = 0; const o = i * 3;
    for (const d of DIR) {
      const c = d[0] * p.nor[o] + d[1] * p.nor[o + 1] + d[2] * p.nor[o + 2]; if (c <= .1) continue; tot += c; let t = h * 1.8, hit = 0;
      for (let s = 0; s < steps; s++, t += h * 1.05) {
        if (vox.has((Math.floor((p.pos[o] + p.nor[o] * h * 1.2 + d[0] * t) / h) + 512) * 1048576 + (Math.floor((p.pos[o + 1] + p.nor[o + 1] * h * 1.2 + d[1] * t) / h) + 512) * 1024 + Math.floor((p.pos[o + 2] + p.nor[o + 2] * h * 1.2 + d[2] * t) / h) + 512)) { hit = 1 - s / steps * .6; break; }
      }
      sum += c * (1 - hit);
    }
    ao[i] = Math.round(255 * sum / (tot || 1));
  }
  return ao;
}
/** Coordenadas de fibra: ruído alongado na direção das fibras do músculo. */
function fibers(p, kind) {
  const n = p.pos.length / 3, o = new Float32Array(n * 4), c = [0, 0, 0];
  for (let i = 0; i < n * 3; i++) c[i % 3] += p.pos[i] / n;
  if (kind === 'ring') {
    for (let i = 0; i < n; i++) { const x = p.pos[i * 3] - c[0], y = p.pos[i * 3 + 1] - c[1]; o.set([Math.hypot(x, y * 1.5), p.pos[i * 3 + 2], Math.atan2(y, x) * .25, .5], i * 4); }
    return o;
  }
  if (kind === 'fan') { // temporal: fibras convergem para o processo coronoide
    const q = [Math.sign(c[0]) * 5, -.8, 1]; for (let i = 0; i < n; i++) { const y = p.pos[i * 3 + 1] - q[1], z = p.pos[i * 3 + 2] - q[2], r = Math.hypot(y, z); o.set([Math.atan2(z, y) * 5, p.pos[i * 3] * .4, r * .07, Math.min(1, Math.max(0, r / 9))], i * 4); } return o;
  }
  let v = [.3, 1, .2]; const M = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < n; i++) { const d = [0, 1, 2].map(k => p.pos[i * 3 + k] - c[k]); for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) M[a * 3 + b] += d[a] * d[b]; }
  for (let k = 0; k < 40; k++) { const w = [0, 1, 2].map(a => M[a * 3] * v[0] + M[a * 3 + 1] * v[1] + M[a * 3 + 2] * v[2]), l = Math.hypot(...w); v = w.map(x => x / l); }
  let lo = 1e9, hi = -1e9; const t = new Float32Array(n);
  for (let i = 0; i < n; i++) { t[i] = [0, 1, 2].reduce((s, k) => s + (p.pos[i * 3 + k] - c[k]) * v[k], 0); lo = Math.min(lo, t[i]); hi = Math.max(hi, t[i]); }
  for (let i = 0; i < n; i++) o.set([0, 1, 2].map(k => p.pos[i * 3 + k] - c[k] - v[k] * t[i] * .94).concat((t[i] - lo) / (hi - lo)), i * 4);
  return o;
}

/** Vizinhos de cada vértice, para suavizar malhas. */
function ring(n, idx) { const s = Array.from({ length: n }, () => new Set()); for (let i = 0; i < idx.length; i += 3) for (let k = 0; k < 3; k++) { s[idx[i + k]].add(idx[i + (k + 1) % 3]); s[idx[i + k]].add(idx[i + (k + 2) % 3]); } return s.map(q => [...q]); }
function smooth(a, R, times, s = 3) { let p = Float32Array.from(a); for (let t = 0; t < times; t++) { const o = p.slice(); R.forEach((r, i) => { if (r.length) for (let k = 0; k < s; k++) { let m = 0; for (const j of r) m += p[j * s + k]; o[i * s + k] = p[i * s + k] * .4 + m / r.length * .6; } }); p = o; } return p; }
/** Medidas de cada ponto do dente: posição na largura, distância até o colo (coroa < 0 < raiz), posição na espessura, sulcos; e altura de 0 (ponta) a 1 (fim da raiz). */
function toothInfo(p, arch) {
  const n = p.pos.length / 3, up = /superior/.test(p.label) ? -1 : 1, c = [0, 0, 0], M = new Float64Array(9); for (let i = 0; i < n * 3; i++) c[i % 3] += p.pos[i] / n;
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) M[a * 3 + b] += (p.pos[i * 3 + a] - c[a]) * (p.pos[i * 3 + b] - c[b]);
  let v = [0, 1, 0]; for (let k = 0; k < 60; k++) { const w = [0, 1, 2].map(a => M[a * 3] * v[0] + M[a * 3 + 1] * v[1] + M[a * 3 + 2] * v[2]), l = Math.hypot(...w); v = w.map(x => x / l); } if (v[1] * up < 0) v = v.map(x => -x);
  let f = [c[0] - arch[0], 0, c[2] - arch[2]]; const d = f[0] * v[0] + f[2] * v[2]; f = f.map((x, k) => x - v[k] * d); const fl = Math.hypot(...f); f = f.map(x => x / fl); const m = [v[1] * f[2] - v[2] * f[1], v[2] * f[0] - v[0] * f[2], v[0] * f[1] - v[1] * f[0]];
  const dot = (i, q) => (p.pos[i * 3] - c[0]) * q[0] + (p.pos[i * 3 + 1] - c[1]) * q[1] + (p.pos[i * 3 + 2] - c[2]) * q[2];
  let hi = -1e9, lo = 1e9; for (let i = 0; i < n; i++) { const t = dot(i, v); hi = Math.max(hi, t); lo = Math.min(lo, t); }
  const len = hi - lo, cej = CROWN[p.label] * len, amp = /olar/.test(p.label) ? .03 : .085, sm = smooth(p.pos, ring(n, p.idx), 14), F = new Float32Array(n * 4), H = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = dot(i, m), z = dot(i, f), t = hi - dot(i, v), r = Math.hypot(x, z) + 1e-4; let g = 0; for (let k = 0; k < 3; k++) g += (sm[i * 3 + k] - p.pos[i * 3 + k]) * p.nor[i * 3 + k];
    F.set([x, t - cej - amp * (z * z - x * x) / (r * r), z, Math.min(1, Math.max(0, .5 + g * 14))], i * 4); H[i] = t / len;
  }
  return { F, H, len };
}
/** Polpa: a superfície do dente recolhida para o meio da sua espessura, então acompanha cada raiz. */
function pulpOf(tooth, whole) {
  const h = simplify(tooth, .5), p = { pos: take(tooth.pos, h.keep), nor: take(tooth.nor, h.keep), idx: h.idx }, info = { H: h.keep.map(i => whole.H[i]) };
  const n = p.pos.length / 3, P = p.pos, X = p.idx, T = new Float32Array(n), cap = .85;
  for (let i = 0; i < n; i++) {
    const d = [0, 1, 2].map(k => -p.nor[i * 3 + k]), o = [0, 1, 2].map(k => P[i * 3 + k] + d[k] * .01); let best = cap;
    for (let t = 0; t < X.length; t += 3) {
      const a = X[t] * 3, b = X[t + 1] * 3, c = X[t + 2] * 3; if (Math.abs(P[a] - o[0]) > 1.1 || Math.abs(P[a + 1] - o[1]) > 1.1 || Math.abs(P[a + 2] - o[2]) > 1.1) continue;
      const e1 = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], e2 = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]], h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2]; if (Math.abs(det) < 1e-9) continue;
      const s = [o[0] - P[a], o[1] - P[a + 1], o[2] - P[a + 2]], u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det; if (u < 0 || u > 1) continue;
      const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], w = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det; if (w < 0 || u + w > 1) continue;
      const r = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det; if (r > .02 && r < best) best = r;
    }
    T[i] = best;
  }
  const R = ring(n, X), t = smooth(T, R, 10, 1), q = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const keep = .3 - .12 * info.H[i]; for (let k = 0; k < 3; k++) q[i * 3 + k] = P[i * 3 + k] - p.nor[i * 3 + k] * t[i] * .5 * (1 - keep); }
  const pos = smooth(q, R, 8), nor = normals(pos, X), s = simplify({ pos, idx: X }, .3); return { pos: take(pos, s.keep), nor: take(nor, s.keep), idx: s.idx, H: s.keep.map(i => info.H[i]) };
}

const bufs = []; let off = 0;
const put = a => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), r = { o: off, n: a.length }; bufs.push(b); off += b.length; const pad = (4 - off % 4) % 4; if (pad) { bufs.push(Buffer.alloc(pad)); off += pad; } return r; };
const i16 = (v, s) => Math.max(-32767, Math.min(32767, Math.round(v / s * 32767)));
const manifest = { scale: 20, handScale: 200, groups: {}, parts: [], canon: canon.flat().map(v => +v.toFixed(4)) };

console.time('cabeça');
const parts = list.filter(p => p.g !== 'eye').map(p => prep(p, warp, RATIO[p.g]));
const eye = apply(warp, readSTL(list.find(p => p.g === 'eye').file).pos);
{ // centros e raio dos olhos
  const e = [-1, 1].map(s => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < eye.length; i += 3) if (eye[i] * s > 0) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], eye[i + k]); hi[k] = Math.max(hi[k], eye[i + k]); } return { c: lo.map((v, k) => (v + hi[k]) / 2), r: (hi[1] - lo[1]) / 2, lo, hi }; });
  manifest.eyes = e; console.log('olhos', JSON.stringify(e));
}
const by = g => parts.filter(p => p.g === g), isJaw = p => p.id === 'FMA52748' || (p.g === 'tooth' && /lower/.test(p.n));
const hardVox = voxels([...by('bone'), ...by('tooth')], .1), musVox = voxels([...by('muscle'), ...by('bone')], .12), brVox = voxels(by('brain'), .12);
const flat = ps => { const n = ps.reduce((s, p) => s + p.full.length, 0), o = new Float32Array(n); let k = 0; for (const p of ps) { o.set(p.full, k); k += p.full.length; } return o; };
const gJaw = new Grid(flat(parts.filter(p => p.id === 'FMA52748')), .4), gCra = new Grid(flat(by('bone').filter(p => !isJaw(p))), .4);
const upper = { up: [0, 0, 0], low: [0, 0, 0] }; for (const p of by('tooth')) if (/molar/.test(p.n) && !/pre/.test(p.n)) { const a = upper[isJaw(p) ? 'low' : 'up'], n = p.pos.length / 3; for (let i = 0; i < n * 3; i++) a[i % 3] += p.pos[i] / n / 4; }
const pulps = [];
for (const g of ['bone', 'tooth', 'muscle', 'brain', 'skin']) {
  const ps = by(g); const nv = ps.reduce((s, p) => s + p.pos.length / 3, 0), ni = ps.reduce((s, p) => s + p.idx.length, 0);
  const P = new Int16Array(nv * 4), N = new Int8Array(nv * 4), M = new Uint8Array(nv * 4), F = g === 'muscle' || g === 'tooth' ? new Int16Array(nv * 4) : null, I = new Uint32Array(ni);
  let v = 0, k = 0; const Q = [];
  for (const p of ps) {
    const pid = manifest.parts.length, n = p.pos.length / 3;
    const ao = g === 'skin' ? null : bakeAO(p, g === 'brain' ? brVox : g === 'muscle' ? musVox : hardVox, g === 'bone' || g === 'tooth' ? .1 : .12, 26);
    const chew = /masseter|temporalis|pterygoid/.test(p.n), info = g === 'tooth' ? toothInfo(p, upper[isJaw(p) ? 'low' : 'up']) : null, fib = info ? info.F : F && fibers(p, /orbicularis/.test(p.n) ? 'ring' : / temporalis/.test(p.n) ? 'fan' : '');
    if (info) pulps.push({ ...pulpOf(p, info), pid, jaw: isJaw(p) ? 1 : 0 });
    const c = [0, 0, 0]; for (let i = 0; i < n * 3; i++) c[i % 3] += p.pos[i] / n;
    for (let i = 0; i < n; i++) {
      const q = p.pos.subarray(i * 3, i * 3 + 3); let jaw = isJaw(p) ? 1 : 0;
      if (chew) { const a = gJaw.nearest(...q, 6).d, b = gCra.nearest(...q, 6).d; const t = b / (a + b + 1e-4); jaw = t * t * (3 - 2 * t); }
      P.set([i16(q[0], 20), i16(q[1], 20), i16(q[2], 20), Math.round(jaw * 32767)], v * 4);
      N.set([0, 1, 2].map(a => Math.round(p.nor[i * 3 + a] * 127)).concat(g === 'skin' || (g === 'muscle' && !chew) ? 127 : 0), v * 4);
      let a = ao ? ao[i] : 255;
      if (p.id === 'FMA7163') { const lim = q[2] > 2 ? -9.8 : -9.8 + (2 - q[2]) * .72; a = 255 * Math.min(1, Math.max(0, (q[1] - Math.min(lim, -2.2)) / 1.6)); }
      M.set([pid, a, info ? Math.round(info.H[i] * 255) : a, 0], v * 4);
      if (F) F.set([0, 1, 2].map(z => i16(fib[i * 4 + z], 20)).concat(Math.round(fib[i * 4 + 3] * 32767)), v * 4);
      v++;
    }
    for (const x of p.idx) I[k++] = x + v - n;
    for (const x of lite(p, g, v - n)) Q.push(x);
    // âncora do rótulo: ponto da superfície voltado para fora, perto do centro
    let best = 0, bs = -1e9; const out = [c[0], c[1] - 1, c[2] - 0].map(x => x); const ol = Math.hypot(...out) || 1;
    for (let i = 0; i < n; i++) { const q = i * 3, d = Math.hypot(p.pos[q] - c[0], p.pos[q + 1] - c[1], p.pos[q + 2] - c[2]); const s = (p.nor[q] * out[0] + p.nor[q + 1] * out[1] + p.nor[q + 2] * out[2]) / ol * 1.2 - d * .5 + (ao ? ao[i] / 255 : 0) * .8 + p.pos[q + 2] * .1; if (s > bs) { bs = s; best = q; } }
    manifest.parts.push({ id: p.id, name: p.label, g, a: [...p.pos.subarray(best, best + 3)].map(x => +x.toFixed(3)), c: c.map(x => +x.toFixed(3)), jaw: isJaw(p) ? 1 : 0 });
  }
  manifest.groups[g] = { P: put(P), N: put(N), M: put(M), F: F && put(F), I: put(I), Q: put(new Uint32Array(Q)) };
  console.log(g, ps.length, 'peças', ni / 3, 'triângulos', nv, 'vértices');
}
{ // polpa e canais dos dentes (mesmo número de peça do dente)
  const nv = pulps.reduce((s, p) => s + p.pos.length / 3, 0), P = new Int16Array(nv * 4), N = new Int8Array(nv * 4), M = new Uint8Array(nv * 4), I = []; let v = 0;
  for (const p of pulps) { const n = p.pos.length / 3; for (const x of p.idx) I.push(x + v); for (let i = 0; i < n; i++, v++) { P.set([0, 1, 2].map(k => i16(p.pos[i * 3 + k], 20)).concat(p.jaw * 32767), v * 4); N.set([0, 1, 2].map(k => Math.round(p.nor[i * 3 + k] * 127)).concat(0), v * 4); M.set([p.pid, 255, Math.round(p.H[i] * 255), 0], v * 4); } }
  manifest.groups.pulp = { P: put(P), N: put(N), M: put(M), F: null, I: put(new Uint32Array(I)) }; console.log('polpa', I.length / 3, 'triângulos', nv, 'vértices');
}
// eixo da ATM (côndilos)
{ const j = parts.find(p => p.id === 'FMA52748').full, r = [];
  for (const s of [-1, 1]) { let zmin = 1e9; for (let i = 0; i < j.length; i += 3) if (j[i] * s > 2) zmin = Math.min(zmin, j[i + 2]); let top = -1e9; const c = [0, 0, 0, 0];
    for (let i = 0; i < j.length; i += 3) if (j[i] * s > 2 && j[i + 2] < zmin + 1.4) top = Math.max(top, j[i + 1]);
    for (let i = 0; i < j.length; i += 3) if (j[i] * s > 2 && j[i + 2] < zmin + 1.8 && j[i + 1] > top - .9) { for (let k = 0; k < 3; k++) c[k] += j[i + k]; c[3]++; } r.push(c.slice(0, 3).map(x => x / c[3])); }
  manifest.condyles = r; console.log('côndilos', JSON.stringify(r)); }
console.timeEnd('cabeça');

// ---------- mão direita ----------
const HB = [['FMA24435', 'Escafoide'], ['FMA24437', 'Semilunar'], ['FMA24439', 'Piramidal'], ['FMA24441', 'Pisiforme'], ['FMA24443', 'Trapézio'], ['FMA23725', 'Trapezoide'], ['FMA24446', 'Capitato'], ['FMA24448', 'Hamato'],
  ['FMA24464', 'Metacarpo'], ['FMA24466', 'Metacarpo'], ['FMA24468', 'Metacarpo'], ['FMA24470', 'Metacarpo'], ['FMA24472', 'Metacarpo'],
  ['FMA24450', 'Falange proximal'], ['FMA24451', 'Falange proximal'], ['FMA24452', 'Falange proximal'], ['FMA24453', 'Falange proximal'], ['FMA24454', 'Falange proximal'],
  ['FMA24455', 'Falange média'], ['FMA24456', 'Falange média'], ['FMA24457', 'Falange média'], ['FMA24458', 'Falange média'],
  ['FMA24459', 'Falange distal'], ['FMA24460', 'Falange distal'], ['FMA24461', 'Falange distal'], ['FMA24462', 'Falange distal'], ['FMA24463', 'Falange distal']];
const HM = { FMA37386: 'Abdutor curto do polegar', FMA37390: 'Oponente do polegar', FMA37396: 'Abdutor do dedo mínimo', FMA37398: 'Flexor curto do dedo mínimo', FMA37400: 'Oponente do dedo mínimo', FMA42398: 'Lumbricais', FMA42402: 'Interósseos palmares', FMA42404: 'Interósseos dorsais', FMA46110: 'Flexor curto do polegar', FMA65198: 'Flexor curto do polegar', FMA46121: 'Adutor do polegar', FMA46123: 'Adutor do polegar' };
const O = [-255, -115, 818]; // mm -> mesma orientação do rosto, origem no punho
const hx = p => [p[0] - O[0], p[2] - O[2], -(p[1] - O[1])];
const hb = HB.map(([id, label]) => prep({ id, n: names[id], label, file: path.join(SRC, 'hand', id + '.stl') }, hx, .9));
const hm = Object.entries(HM).map(([id, label]) => prep({ id, n: names[id], label, file: path.join(SRC, 'hand', id + '.stl') }, hx, .38));
const joint = (a, b) => { const g = new Grid(a.full, 4), l = []; for (let i = 0; i < b.full.length; i += 3) { const r = g.nearest(b.full[i], b.full[i + 1], b.full[i + 2], 40); l.push([r.d, i, r.i]); } l.sort((x, y) => x[0] - y[0]); const m = l.slice(0, 40), o = [0, 0, 0]; for (const [, i, j] of m) for (let k = 0; k < 3; k++) o[k] += (b.full[i + k] + a.full[j + k]) / 2 / m.length; return o; };
const J = Array(21), idx = [4, 5, 6, 7, 7];
const cmc = [0, 1, 2, 3, 4].map(f => joint(hb[idx[f]], hb[8 + f]));
const tipOf = (b, from) => { let d = 0, t; for (let i = 0; i < b.full.length; i += 3) { const q = b.full.subarray(i, i + 3), r = Math.hypot(q[0] - from[0], q[1] - from[1], q[2] - from[2]); if (r > d) { d = r; t = [...q]; } } return t; };
J[1] = cmc[0]; J[2] = joint(hb[8], hb[13]); J[3] = joint(hb[13], hb[22]); J[4] = tipOf(hb[22], J[3]);
for (let f = 1; f < 5; f++) { const b = 1 + f * 4; J[b] = joint(hb[8 + f], hb[13 + f]); J[b + 1] = joint(hb[13 + f], hb[17 + f]); J[b + 2] = joint(hb[17 + f], hb[22 + f]); J[b + 3] = tipOf(hb[22 + f], J[b + 2]); }
{ let top = -1e9; const c = [0, 0, 0, 0]; for (const b of hb.slice(0, 3)) for (let i = 0; i < b.full.length; i += 3) top = Math.max(top, b.full[i + 1]); for (const b of hb.slice(0, 3)) for (let i = 0; i < b.full.length; i += 3) if (b.full[i + 1] > top - 6) { for (let k = 0; k < 3; k++) c[k] += b.full[i + k]; c[3]++; } J[0] = c.slice(0, 3).map(x => x / c[3]); }
manifest.hand = { J: J.map(j => j.map(x => +x.toFixed(2))), cmc: cmc.map(j => j.map(x => +x.toFixed(2))), parts: [] };
console.log('juntas', JSON.stringify(manifest.hand.J));
const hv = voxels(hb, 1), hmv = voxels([...hb, ...hm], 1), grids = hb.map(b => new Grid(b.full, 4));
const box = hb.map(b => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < b.full.length; i++) { lo[i % 3] = Math.min(lo[i % 3], b.full[i]); hi[i % 3] = Math.max(hi[i % 3], b.full[i]); } return q => Math.hypot(...[0, 1, 2].map(k => Math.max(lo[k] - q[k], 0, q[k] - hi[k]))); });
for (const [g, ps] of [['handBone', hb], ['handMuscle', hm]]) {
  const nv = ps.reduce((s, p) => s + p.pos.length / 3, 0), ni = ps.reduce((s, p) => s + p.idx.length, 0);
  const P = new Int16Array(nv * 4), N = new Int8Array(nv * 4), M = new Uint8Array(nv * 4), F = new Int16Array(nv * 4), X = new Uint8Array(nv * 4), W = new Uint8Array(nv * 4), I = new Uint32Array(ni), Q = []; let v = 0, k = 0;
  ps.forEach((p, pi) => {
    const pid = manifest.hand.parts.length, n = p.pos.length / 3, ao = bakeAO(p, g === 'handBone' ? hv : hmv, 1, 14), fib = g === 'handMuscle' ? fibers(p, '') : null; const c = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      const q = p.pos.subarray(i * 3, i * 3 + 3); for (let a = 0; a < 3; a++) c[a] += q[a] / n;
      P.set([...q].map(x => i16(x, 200)).concat(0), v * 4); N.set([0, 1, 2].map(a => Math.round(p.nor[i * 3 + a] * 127)).concat(0), v * 4); M.set([pid, ao[i], 0, 0], v * 4);
      if (fib) {
        F.set([0, 1, 2].map(z => i16(fib[i * 4 + z], 200)).concat(Math.round(fib[i * 4 + 3] * 32767)), v * 4);
        const d = grids.map((gr, b) => [b, b < 18 && box[b](q) < 25 ? gr.nearest(...q, 25).d : 25]).sort((a, b) => a[1] - b[1]).slice(0, 4), w = d.map(e => e[1] >= 25 ? 0 : 1 / (1.5 + e[1]) ** 3), s = w.reduce((a, b) => a + b) || 1;
        const wi = w.map(x => Math.floor(x / s * 255)); wi[0] += 255 - wi.reduce((a, b) => a + b); X.set(d.map(e => e[0]), v * 4); W.set(wi, v * 4);
      } else { X[v * 4] = pi; W[v * 4] = 255; }
      v++;
    }
    for (const x of p.idx) I[k++] = x + v - n;
    for (const x of lite(p, g, v - n)) Q.push(x);
    manifest.hand.parts.push({ id: p.id, name: p.label, g, c: c.map(x => +x.toFixed(2)) });
  });
  manifest.groups[g] = { P: put(P), N: put(N), M: put(M), F: put(F), X: put(X), W: put(W), I: put(I), Q: put(new Uint32Array(Q)) }; console.log(g, ps.length, ni / 3, 'triângulos');
}
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'anatomia.bin'), Buffer.concat(bufs)); fs.writeFileSync(path.join(OUT, 'anatomia.json'), JSON.stringify(manifest));
console.log('total MB', (off / 1e6).toFixed(1));
