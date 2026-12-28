// Cada osso da mão real é encaixado entre as articulações detectadas.
import { Track, similarity, mul, mm, sub, len, unit, arc } from './math.js';
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Gira x em volta do eixo unitário v. */
const spin = (x, v, t) => { const c = Math.cos(t), s = Math.sin(t), d = dot(x, v) * (1 - c), k = cross(v, x); return x.map((e, i) => e * c + k[i] * s + v[i] * d); };
const PALM = [0, 5, 9, 13, 17], PW = [1.5, 1, 1, 1, 1];

export class HandSolver {
  constructor(man) { this.h = man.hand; this.a = man.arm; this.track = new Track(63, 2.5, 60); this.arm = new Track(9, 1.6, 25); this.armOn = false; this.armA = 0; this.turn = null; this.mats = new Float32Array(30 * 16); this.alpha = 0; this.active = false; }
  push(raw, left, t) {
    if (!this.active || this.left !== left) { this.track.reset(); this.active = true; this.left = left; this.noArm(); this.armA = 0; }
    const size = Math.hypot(raw[0] - raw[27], raw[1] - raw[28], raw[2] - raw[29]) * 1.8 + 1; this.track.push(raw, t, size); this.wrist = [raw[0], raw[1]];
  }
  noArm() { this.armOn = false; this.arm.reset(); this.turn = null; }
  /** raw: ombro, cotovelo e punho; x, y em px e z como fração do comprimento do osso (direção no espaço). */
  pushArm(raw, t) { if (!this.armOn) { this.arm.reset(); this.armOn = true; } this.arm.push(raw, t, Math.hypot(raw[3] - raw[6], raw[4] - raw[7]) * 1.5 + 60); }
  solve(t, f) { if (!this.track.h.length) return; this.pose(this.track.at(t).p, this.left, f); if (this.armOn) this.poseArm(this.arm.at(t).p, f); }
  pose(p, left, f) {
    const mir = left ? -1 : 1;
    const at = i => { const w = (f - p[i * 3 + 2]) / f; return [p[i * 3] * w, p[i * 3 + 1] * w, p[i * 3 + 2]]; };
    const O = this.O = Array.from({ length: 21 }, (_, i) => at(i)), X = q => [q[0] * mir, q[1], q[2]], J = this.h.J.map(X), cmc = this.h.cmc.map(X);
    const T = this.T = similarity(PALM.map(i => J[i]), PALM.map(i => O[i]), PW), s = this.s = T.s;
    const set = this.set = (b, R, pivot, base, axis, k) => {
      // M = T(base) R s (I + (k-1) a a^T) T(-pivot) Mirror
      const A = [0, 1, 2].flatMap(r => [0, 1, 2].map(c => (r === c ? 1 : 0) + (axis ? (k - 1) * axis[r] * axis[c] : 0))), Q = mm(R, A).map(v => v * s), t = mul(Q, pivot);
      this.mats.set([Q[0] * mir, Q[3] * mir, Q[6] * mir, 0, Q[1], Q[4], Q[7], 0, Q[2], Q[5], Q[8], 0, base[0] - t[0], base[1] - t[1], base[2] - t[2], 1], b * 16);
    };
    for (let b = 0; b < 8; b++) set(b, T.R, [0, 0, 0], T.t);
    const bone = (b, Rp, a, z, A, Z) => { const d = sub(z, a), o = sub(Z, A), R = mm(arc(unit(mul(Rp, d)), unit(o)), Rp); set(b, R, a, A, unit(d), Math.min(1.6, Math.max(.45, len(o) / (s * len(d))))); return R; };
    for (let i = 0; i < 5; i++) {
      const j = 1 + i * 4, mid = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
      if (!i) {
        const base = mid(mul(T.R, cmc[0]).map((v, k) => v * s + T.t[k]), O[1], .6);
        let R = bone(8, T.R, cmc[0], J[2], base, O[2]); R = bone(13, R, J[2], J[3], O[2], O[3]); bone(22, R, J[3], J[4], O[3], mid(O[3], O[4], .94));
      } else {
        let R = bone(8 + i, T.R, cmc[i], J[j], mul(T.R, cmc[i]).map((v, k) => v * s + T.t[k]), O[j]);
        R = bone(13 + i, R, J[j], J[j + 1], O[j], O[j + 1]); R = bone(17 + i, R, J[j + 1], J[j + 2], O[j + 1], O[j + 2]); bone(22 + i, R, J[j + 2], J[j + 3], O[j + 2], mid(O[j + 2], O[j + 3], .94));
      }
    }
  }
  /** Rádio, ulna e úmero. O rádio acompanha o giro da mão em volta da ulna; o cotovelo dobra no próprio eixo. */
  poseArm(q, f) {
    const mir = this.left ? -1 : 1, X = v => [v[0] * mir, v[1], v[2]], A = this.a, [E, H, R0, R1, U1] = [A.elbow, A.shoulder, A.radTop, A.radEnd, A.ulnEnd].map(X), h0 = A.hinge.map((v, k) => (k ? v * mir : v)), T = this.T, s = this.s;
    const w0 = R1.map((v, k) => (v + U1[k]) / 2), W = mul(T.R, w0).map((v, k) => v * s + T.t[k]), a0 = sub(w0, E), b0 = sub(E, H);
    // comprimento de cada osso: o do modelo na escala da mão, ou o que a imagem mostrar, se for maior
    const lift = (x, y, zd, from, L) => { const z = from[2] + zd * L, g = (f - z) / f; return [x * g, y * g, z]; };
    const Ep = lift(q[3], q[4], -q[8], W, len(a0) * s), Sp = lift(q[0], q[1], -q[5], Ep, len(b0) * s); this.A = [Sp, Ep, W];
    const v = unit(sub(W, Ep)), u = unit(sub(Ep, Sp)), va = unit(a0), ub = unit(b0);
    // giro do antebraço (pronação): ângulo entre o eixo do cotovelo e a palma
    const Rw = mm(arc(unit(mul(T.R, va)), v), T.R), flat = x => { const d = dot(x, v); return unit(x.map((e, k) => e - d * v[k])); }, hw = flat(mul(Rw, h0)), c = cross(u, v), bend = len(c), mid = 1.3 * mir;
    let turn = Math.atan2(dot(cross(hw, unit(c)), v), dot(hw, unit(c))); turn = mid + Math.atan2(Math.sin(turn - mid), Math.cos(turn - mid)); turn = mid + Math.max(-1.65, Math.min(1.65, turn - mid));
    const k = Math.min(1, Math.max(0, (bend - .25) / .35)), goal = turn; this.turn = this.turn === null ? mid + (goal - mid) * k : this.turn + (goal - this.turn) * k * .2;
    const hinge = spin(hw, v, this.turn), frame = (x, h) => { const y = unit(cross(x, h)), z = cross(x, y); return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]; }, to = (x, h, x0, k0) => { const a = frame(x, h), b = frame(x0, k0); return mm(a, [b[0], b[3], b[6], b[1], b[4], b[7], b[2], b[5], b[8]]); };
    const Re = to(v, hinge, va, h0), Rh = to(u, hinge, ub, h0), lf = len(sub(W, Ep)) / (s * len(a0)), lu = len(sub(Ep, Sp)) / (s * len(b0)), lim = x => Math.min(1.6, Math.max(.4, x));
    const put = (R, p, o, base, ax, l) => { const d = sub(p, o), g = dot(d, ax) * (lim(l) - 1); return mul(R, d.map((e, i) => (e + g * ax[i]) * s)).map((e, i) => e + base[i]); };
    const bone = (b, R, p, z, P, Z) => { const d = sub(z, p), o = sub(Z, P), Q = mm(arc(unit(mul(R, d)), unit(o)), R); this.set(b, Q, p, P, unit(d), lim(len(o) / (s * len(d)))); };
    const wrist = p => mul(Rw, sub(p, w0)).map((e, i) => e * s + W[i]), ulna = p => mul(Re, sub(p, w0)).map((e, i) => e * s + W[i]);
    bone(27, Rw, R0, R1, put(Re, R0, E, Ep, va, lf), wrist(R1)); bone(28, Re, E, U1, Ep, ulna(U1).map((e, i) => (e + wrist(U1)[i]) / 2)); this.set(29, Rh, E, Ep, ub, lim(lu));
  }
  point(b, c, f) { const m = this.mats, o = b * 16, q = [0, 1, 2].map(r => m[o + r] * c[0] + m[o + 4 + r] * c[1] + m[o + 8 + r] * c[2] + m[o + 12 + r]), w = f / (f - q[2]); return [q[0] * w, q[1] * w, q[2]]; }
}
