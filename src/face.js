// Do conjunto de 478 pontos do MediaPipe para: pose da cabeça, formato do rosto
// da pessoa, expressão, abertura da mandíbula e direção do olhar.
import { Track, similarity, project6, mul, mulT, mm } from './math.js';

const STABLE = [10, 67, 297, 109, 338, 54, 284, 21, 251, 127, 356, 234, 454, 93, 323, 168, 6, 197, 195, 5, 4, 33, 133, 362, 263, 50, 280, 101, 330, 117, 346, 2, 8, 9, 151];
// Pontos usados na posição final, com peso: [índice, peso]. Olhos e nariz são os mais confiáveis de lado.
const POSE = [[33, 2], [133, 2], [159, 1.5], [145, 1.5], [263, 2], [362, 2], [386, 1.5], [374, 1.5], [168, 1.5], [6, 1.5], [197, 1], [195, 1], [5, .7], [4, .7], [2, .7], [129, .7], [358, .7],
  [10, .7], [151, 1], [9, 1], [8, 1], [67, .25], [297, .25], [54, .25], [284, .25], [21, .25], [251, .25], [127, .25], [356, .25], [234, .25], [454, .25], [93, .25], [323, .25], [50, .7], [280, .7], [101, .7], [330, .7], [117, .7], [346, .7], [0, .5], [61, .4], [291, .4]];
// Pontos de controle da deformação: [índice, raio de influência em cm]
export const CTRL = [
  ...[10, 67, 297, 54, 284, 151].map(i => [i, 3]), ...[127, 356, 234, 454, 93, 323].map(i => [i, 2.8]),
  ...[70, 300, 105, 334, 107, 336].map(i => [i, 1.5]), ...[168, 4, 2, 129, 358].map(i => [i, 1.5]),
  ...[33, 263, 133, 362, 159, 386, 145, 374].map(i => [i, .9]), ...[50, 280, 205, 425].map(i => [i, 1.8]),
  ...[61, 291, 0, 17, 13, 14, 40, 270, 91, 321].map(i => [i, 1.1]), ...[199, 152].map(i => [i, 1.8]), ...[172, 397, 136, 365, 150, 379, 58, 288].map(i => [i, 2.2]),
];
const LOWER = new Set([17, 14, 91, 321, 199, 152, 172, 397, 136, 365, 150, 379, 58, 288]);
const MOUTH = new Set([61, 291, 0, 13, 40, 270, 205, 425]);
const CHIN = [152, 148, 377, 175, 199];
const lerp = (a, b, t) => a + (b - a) * t;

export class FaceSolver {
  constructor(man) {
    this.c = i => man.canon.slice(i * 3, i * 3 + 3);
    this.eyes = man.eyes; this.cond = man.condyles.reduce((a, b) => a.map((v, k) => v + b[k] / 2), [0, 0, 0]);
    this.track = new Track(478 * 3, 2.2, 70);
    this.ctrl = CTRL.map(([i, r]) => ({ i, r, c: this.c(i), low: LOWER.has(i), mouth: MOUTH.has(i) || LOWER.has(i) }));
    const n = this.ctrl.length;
    this.uC = new Float32Array(n * 4); this.uS = new Float32Array(n * 3); this.uE = new Float32Array(n * 3);
    this.ctrl.forEach((k, j) => this.uC.set([...k.c, 1 / (k.r * k.r)], j * 4));
    this.recalibrate();
  }
  recalibrate() {
    this.scale = [1, 1, 1]; this.n = new Float32Array(this.ctrl.length); this.chin0 = null; this.chinN = 0; this.frames = 0; this.uS.fill(0);
    this.jaw = 0; this.side = 0; this.track.reset(); this.lost();
  }
  lost() { this.active = false; }
  /** Nova detecção. raw: px centrados, y para cima, z para a câmera. */
  push(raw, blend, t) {
    if (!this.active) { this.track.reset(); this.active = true; }
    const size = Math.hypot(raw[234 * 3] - raw[454 * 3], raw[234 * 3 + 1] - raw[454 * 3 + 1]) + Math.hypot(raw[10 * 3 + 1] - raw[152 * 3 + 1], raw[10 * 3] - raw[152 * 3]) * .5;
    this.track.push(raw, t, size, blend);
  }
  /** Quanto cada ponto do rosto está virado para a câmera (0 = escondido). */
  seen(R, c) { const d = [c[0], c[1] * .25, c[2] + 5], l = Math.hypot(...d), z = (R[6] * d[0] + R[7] * d[1] + R[8] * d[2]) / l; return Math.min(1, Math.max(0, (z + .05) / .45)); }
  /** Posição final: usa o que a câmera realmente vê (x, y com perspectiva). A profundidade do rastreador
   *  é só um palpite e inclinava a cabeça; dela fica apenas metade da opinião sobre o giro para os lados. */
  pose(T, p, f) {
    const src = POSE.map(([i]) => this.c(i).map((v, a) => v * this.scale[a])), dst = POSE.map(([i]) => [p[i * 3], p[i * 3 + 1]]);
    const see = R => POSE.map(([i, w]) => w * Math.max(.04, this.seen(R, this.c(i))));
    const free = project6(T, src, dst, see(T.R), f, true), turn = R => Math.atan2(R[2], R[8]);
    const d = (turn(T.R) - turn(free.R)) / 2, c = Math.cos(d), s = Math.sin(d), R = mm([c, 0, s, 0, 1, 0, -s, 0, c], free.R);
    return project6({ ...free, R }, src, dst, see(R), f, false);
  }
  /** Calcula a pose no instante t do quadro que vai aparecer. */
  solve(when, dt, f) {
    if (!this.track.h.length) return; const { p, extra: blend } = this.track.at(when);
    const at = i => { const w = (f - p[i * 3 + 2]) / f; return [p[i * 3] * w, p[i * 3 + 1] * w, p[i * 3 + 2]]; };
    this.at = at;
    const S = this.scale, src = STABLE.map(i => this.c(i).map((v, k) => v * S[k])), dst = STABLE.map(at);
    const T = this.T = this.pose(similarity(src, dst), p, f);
    const local = this.local = i => { const q = at(i); return mulT(T.R, [q[0] - T.t[0], q[1] - T.t[1], q[2] - T.t[2]]).map(v => v / T.s); };
    this.frames++;
    const front = Math.max(0, (T.R[8] - .8) / .2), b = n => blend[n] || 0;
    // proporções gerais do rosto (largura/altura), com o tempo
    if (front > .3) {
      const a = Math.max(.01, 1 / (this.frames + 2)) * front;
      const w = (local(454)[0] - local(234)[0]) / (this.c(454)[0] - this.c(234)[0]), h = (local(10)[1] - local(2)[1]) / (this.c(10)[1] - this.c(2)[1]);
      const m = Math.cbrt(w * h * S[2]); // mantém a escala média em 1 (o tamanho já está em T.s)
      S[0] = lerp(S[0], Math.min(1.25, Math.max(.8, w / m)), a); S[1] = lerp(S[1], Math.min(1.25, Math.max(.8, h / m)), a); S[2] = lerp(S[2], Math.min(1.1, Math.max(.9, (S[0] + S[1]) / 2 / m)), a);
    }
    // mandíbula
    const gap = Math.hypot(...[0, 1, 2].map(k => local(13)[k] - local(14)[k]));
    const closed = gap < .35 && b('jawOpen') < .12, chin = [0, 0, 0];
    for (const i of CHIN) local(i).forEach((v, k) => { chin[k] += v / CHIN.length; });
    if (!this.chin0) { this.chin0 = [0, 0, 0]; for (const i of CHIN) this.c(i).forEach((v, k) => { this.chin0[k] += v * S[k] / CHIN.length; }); }
    if (closed && front > .2) { this.chinN++; const a = Math.max(.03, 1 / this.chinN) * front; this.chin0 = this.chin0.map((v, k) => lerp(v, chin[k], a)); }
    const C = this.cond.map((v, k) => v * S[k]), ang = q => Math.atan2(-(q[1] - C[1]), q[2] - C[2]);
    let open = ang(chin) - ang(this.chin0);
    const gate = Math.min(1, Math.max(b('jawOpen') / .1, (gap - .15) / .35, 0)); // boca fechada = dentes em oclusão
    open = Math.min(.62, Math.max(0, open)) * gate;
    this.jaw = lerp(this.jaw, open, 1 - Math.exp(-dt * 40));
    const lat = Math.max(-.9, Math.min(.9, (chin[0] - this.chin0[0]))) * Math.min(1, front * 2 + .2);
    this.side = lerp(this.side, Math.abs(lat) < .12 ? 0 : lat - Math.sign(lat) * .12, 1 - Math.exp(-dt * 20));
    // matriz da mandíbula (rotação na ATM + leve translação do côndilo à frente)
    const ja = this.jaw, c = Math.cos(ja), s = Math.sin(ja), yw = this.side / 9;
    const R = [Math.cos(yw), Math.sin(yw) * s, Math.sin(yw) * c, 0, c, -s, -Math.sin(yw), Math.cos(yw) * s, Math.cos(yw) * c];
    // rotação positiva em x leva +z para -y (queixo desce)
    const rc = mul(R, C), t = [C[0] - rc[0], C[1] - rc[1] - ja * .5, C[2] - rc[2] + ja * 1.1];
    this.J = { R, t };
    this.uJaw = [R[0], R[3], R[6], 0, R[1], R[4], R[7], 0, R[2], R[5], R[8], 0, t[0], t[1], t[2], 1];
    // formato neutro x expressão
    const calm = Math.max(b('mouthSmileLeft'), b('mouthPucker'), b('mouthFunnel')) < .35, brow = Math.max(b('browInnerUp'), b('browDownLeft'), b('eyeBlinkLeft')) < .45;
    this.ctrl.forEach((k, j) => {
      const q = local(k.i), base = k.c.map((v, a) => v * S[a]), r = base.map((v, a) => q[a] - v), see = this.seen(T.R, k.c);
      // pontos da mandíbula: formato medido em relação ao osso já aberto
      const jb = k.low ? mul(R, base).map((v, a) => q[a] - v - t[a]) : r, ok = front > .25 && (k.low ? calm : k.mouth ? closed && calm : brow), slow = k.low && !closed ? .35 : 1;
      if (ok) { this.n[j] = Math.min(this.n[j] + 1, 60); const a = Math.max(.02, 1 / this.n[j]) * front * slow; for (let x = 0; x < 3; x++) this.uS[j * 3 + x] = lerp(this.uS[j * 3 + x], jb[x], a); }
      // lado escondido é palpite do rastreador: não deforma o rosto
      for (let x = 0; x < 3; x++) this.uE[j * 3 + x] = Math.max(-5, Math.min(5, (r[x] - this.uS[j * 3 + x]) * see));
    });
    const m = T.s; this.uModel = [T.R[0] * m, T.R[3] * m, T.R[6] * m, 0, T.R[1] * m, T.R[4] * m, T.R[7] * m, 0, T.R[2] * m, T.R[5] * m, T.R[8] * m, 0, ...T.t, 1];
    // olhos: a íris 3D fica exatamente sobre a íris filmada
    this.gaze = this.eyes.map((e, i) => {
      const ce = this.warp(e.c, 0, 0), q = local(i ? 473 : 468), r = e.r * .92; let x = (q[0] - ce[0]) / r, y = (q[1] - ce[1]) / r;
      const l = Math.hypot(x, y); if (l > .7) { x *= .7 / l; y *= .7 / l; }
      return [x, y, Math.sqrt(1 - x * x - y * y)];
    });
  }
  /** Mesma deformação do shader, para posicionar rótulos. */
  warp(p, jaw, expr) {
    const S = this.scale, s = [0, 0, 0], e = [0, 0, 0]; let w = .12;
    this.ctrl.forEach((k, j) => { const d = (p[0] - k.c[0]) ** 2 + (p[1] - k.c[1]) ** 2 + (p[2] - k.c[2]) ** 2, g = Math.exp(-d / (k.r * k.r)); w += g; for (let x = 0; x < 3; x++) { s[x] += g * this.uS[j * 3 + x]; e[x] += g * this.uE[j * 3 + x]; } });
    let q = p.map((v, k) => v * S[k]); if (jaw) q = mul(this.J.R, q).map((v, k) => v + this.J.t[k]);
    return q.map((v, k) => v + (s[k] + e[k] * expr) / w);
  }
  project(p, jaw, expr, f) { const q = mul(this.T.R, this.warp(p, jaw, expr)), z = q[2] * this.T.s + this.T.t[2], w = f / (f - z); return [(q[0] * this.T.s + this.T.t[0]) * w, (q[1] * this.T.s + this.T.t[1]) * w, z]; }
}
