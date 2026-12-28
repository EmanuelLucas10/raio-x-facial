// Cada osso da mão real é encaixado entre as articulações detectadas.
import { Track, similarity, mul, mm, sub, len, unit, arc } from './math.js';
const PALM = [0, 5, 9, 13, 17], PW = [1.5, 1, 1, 1, 1];

export class HandSolver {
  constructor(man) { this.h = man.hand; this.track = new Track(63, 2.5, 60); this.mats = new Float32Array(27 * 16); this.alpha = 0; this.active = false; }
  push(raw, left, t) {
    if (!this.active || this.left !== left) { this.track.reset(); this.active = true; this.left = left; }
    const size = Math.hypot(raw[0] - raw[27], raw[1] - raw[28], raw[2] - raw[29]) * 1.8 + 1; this.track.push(raw, t, size); this.wrist = [raw[0], raw[1]];
  }
  solve(t, f) { if (this.track.h.length) this.pose(this.track.at(t).p, this.left, f); }
  pose(p, left, f) {
    const mir = left ? -1 : 1;
    const at = i => { const w = (f - p[i * 3 + 2]) / f; return [p[i * 3] * w, p[i * 3 + 1] * w, p[i * 3 + 2]]; };
    const O = this.O = Array.from({ length: 21 }, (_, i) => at(i)), X = q => [q[0] * mir, q[1], q[2]], J = this.h.J.map(X), cmc = this.h.cmc.map(X);
    const T = similarity(PALM.map(i => J[i]), PALM.map(i => O[i]), PW), s = this.s = T.s;
    const set = (b, R, pivot, base, axis, k) => {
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
  point(b, c, f) { const m = this.mats, o = b * 16, q = [0, 1, 2].map(r => m[o + r] * c[0] + m[o + 4 + r] * c[1] + m[o + 8 + r] * c[2] + m[o + 12 + r]), w = f / (f - q[2]); return [q[0] * w, q[1] * w, q[2]]; }
}
