// Matemática de pose: filtro One-Euro, ajuste rígido (Horn) e rotações.
export class OneEuro {
  constructor(n, min = 2, beta = 12, dcut = 5) { this.n = n; this.min = min; this.beta = beta; this.dc = dcut; this.x = null; this.d = new Float32Array(n); }
  reset() { this.x = null; this.d.fill(0); }
  /** size: tamanho de referência em px, para a suavização independer da distância. */
  run(v, dt, size) {
    if (!this.x) { this.x = Float32Array.from(v); return this.x; }
    const a = c => 1 / (1 + 1 / (2 * Math.PI * c * dt)), ad = a(this.dc);
    for (let i = 0; i < this.n; i += 3) {
      let sp = 0;
      for (let k = 0; k < 3; k++) { const j = i + k; this.d[j] += ad * ((v[j] - this.x[j]) / dt - this.d[j]); if (k < 2) sp += this.d[j] ** 2; }
      const c = this.min + this.beta * Math.sqrt(sp) / size, axy = a(c), az = a(c * .5);
      this.x[i] += axy * (v[i] - this.x[i]); this.x[i + 1] += axy * (v[i + 1] - this.x[i + 1]); this.x[i + 2] += az * (v[i + 2] - this.x[i + 2]);
    }
    return this.x;
  }
}

/** Similaridade src->dst por mínimos quadrados. R em linhas (9 valores). */
export function similarity(src, dst, w) {
  const n = src.length, a = [0, 0, 0], b = [0, 0, 0]; let W = 0;
  for (let i = 0; i < n; i++) { const q = w ? w[i] : 1; W += q; for (let k = 0; k < 3; k++) { a[k] += q * src[i][k]; b[k] += q * dst[i][k]; } }
  for (let k = 0; k < 3; k++) { a[k] /= W; b[k] /= W; }
  const H = new Float64Array(9); let va = 0;
  for (let i = 0; i < n; i++) { const q = w ? w[i] : 1; for (let r = 0; r < 3; r++) { const x = src[i][r] - a[r]; va += q * x * x; for (let c = 0; c < 3; c++) H[r * 3 + c] += q * x * (dst[i][c] - b[c]); } }
  const [xx, xy, xz, yx, yy, yz, zx, zy, zz] = H;
  const M = [[xx + yy + zz, yz - zy, zx - xz, xy - yx], [yz - zy, xx - yy - zz, xy + yx, zx + xz], [zx - xz, xy + yx, -xx + yy - zz, yz + zy], [xy - yx, zx + xz, yz + zy, -xx - yy + zz]];
  const V = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
  for (let s = 0; s < 12; s++) for (let p = 0; p < 3; p++) for (let q = p + 1; q < 4; q++) {
    if (Math.abs(M[p][q]) < 1e-12) continue;
    const th = (M[q][q] - M[p][p]) / (2 * M[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), z = t * c;
    for (let k = 0; k < 4; k++) { const u = M[k][p], v = M[k][q]; M[k][p] = c * u - z * v; M[k][q] = z * u + c * v; }
    for (let k = 0; k < 4; k++) { const u = M[p][k], v = M[q][k]; M[p][k] = c * u - z * v; M[q][k] = z * u + c * v; }
    for (let k = 0; k < 4; k++) { const u = V[k][p], v = V[k][q]; V[k][p] = c * u - z * v; V[k][q] = z * u + c * v; }
  }
  let m = 0; for (let i = 1; i < 4; i++) if (M[i][i] > M[m][m]) m = i;
  const [qw, x, y, z] = [0, 1, 2, 3].map(k => V[k][m]);
  const R = [1 - 2 * (y * y + z * z), 2 * (x * y - z * qw), 2 * (x * z + y * qw), 2 * (x * y + z * qw), 1 - 2 * (x * x + z * z), 2 * (y * z - x * qw), 2 * (x * z - y * qw), 2 * (y * z + x * qw), 1 - 2 * (x * x + y * y)];
  let num = 0; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) num += R[c * 3 + r] * H[r * 3 + c];
  const s = num / va, ra = mul(R, a);
  return { R, s, t: [b[0] - s * ra[0], b[1] - s * ra[1], b[2] - s * ra[2]] };
}
/** Refina giro, escala e posição para os pontos caírem sobre a imagem (x, y com perspectiva).
 *  turn = false mantém o giro e ajusta só escala e posição. */
export function project6(T, src, dst, w, f, turn) {
  let R = T.R, s = T.s; const t = T.t.slice(), n = turn ? 6 : 3, o = 6 - n;
  for (let it = 0; it < 5; it++) {
    const A = Array.from({ length: n }, () => new Float64Array(n + 1));
    for (let k = 0; k < src.length; k++) {
      const p = mul(R, src[k]).map(v => v * s), x = p[0] + t[0], y = p[1] + t[1], g = f / (f - p[2] - t[2]), e = [dst[k][0] - x * g, dst[k][1] - y * g], h = w[k] / (1 + (Math.hypot(e[0], e[1]) / s / .4) ** 2);
      const D = [[0, -p[2], p[1]], [p[2], 0, -p[0]], [-p[1], p[0], 0], p, [1, 0, 0], [0, 1, 0]];
      for (let a = 0; a < 2; a++) { const q = a ? y : x, J = D.slice(o).map(d => g * d[a] + q * g * g / f * d[2]); for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) A[i][j] += h * J[i] * J[j]; A[i][n] += h * J[i] * e[a]; } }
    }
    for (let i = 0; i < n; i++) { A[i][i] = A[i][i] * 1.001 + 1e-9; for (let r = i + 1; r < n; r++) { const m = A[r][i] / A[i][i]; for (let c = i; c <= n; c++) A[r][c] -= m * A[i][c]; } }
    const x = new Float64Array(n); for (let i = n - 1; i >= 0; i--) { let v = A[i][n]; for (let j = i + 1; j < n; j++) v -= A[i][j] * x[j]; x[i] = v / A[i][i]; }
    if (turn) {
      const a = Math.hypot(x[0], x[1], x[2]) || 1e-9, m = Math.min(a, .3), [u, v, z] = [x[0] / a, x[1] / a, x[2] / a], c = Math.cos(m), q = Math.sin(m), k = 1 - c;
      R = mm([c + u * u * k, u * v * k - z * q, u * z * k + v * q, v * u * k + z * q, c + v * v * k, v * z * k - u * q, z * u * k - v * q, z * v * k + u * q, c + z * z * k], R);
    }
    s *= Math.exp(Math.max(-.3, Math.min(.3, x[3 - o]))); t[0] += x[4 - o]; t[1] += x[5 - o];
  }
  return { R, s, t };
}
export const mul = (R, v) => [R[0] * v[0] + R[1] * v[1] + R[2] * v[2], R[3] * v[0] + R[4] * v[1] + R[5] * v[2], R[6] * v[0] + R[7] * v[1] + R[8] * v[2]];
export const mulT = (R, v) => [R[0] * v[0] + R[3] * v[1] + R[6] * v[2], R[1] * v[0] + R[4] * v[1] + R[7] * v[2], R[2] * v[0] + R[5] * v[1] + R[8] * v[2]];
export const mm = (A, B) => { const o = Array(9); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c]; return o; };
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const len = a => Math.hypot(a[0], a[1], a[2]);
export const unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** Menor rotação que leva a em b (unitários). */
export function arc(a, b) {
  const v = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2], k = 1 / Math.max(1 + c, .02);
  return [v[0] * v[0] * k + c, v[0] * v[1] * k - v[2], v[0] * v[2] * k + v[1], v[0] * v[1] * k + v[2], v[1] * v[1] * k + c, v[1] * v[2] * k - v[0], v[0] * v[2] * k - v[1], v[1] * v[2] * k + v[0], v[2] * v[2] * k + c];
}

/** Guarda as últimas detecções e devolve os pontos em qualquer instante:
 *  interpola entre duas detecções ou avança poucos ms pela velocidade. */
export class Track {
  constructor(n, min, beta) { this.f = new OneEuro(n, min, beta); this.h = []; this.o = new Float32Array(n); }
  reset() { this.f.reset(); this.h = []; }
  push(raw, t, size, extra) {
    const dt = this.h.length ? Math.min(.2, Math.max(.004, (t - this.h.at(-1).t) / 1000)) : .033;
    this.h.push({ t, size, x: Float32Array.from(this.f.run(raw, dt, size)), extra }); if (this.h.length > 6) this.h.shift();
  }
  at(t) {
    const h = this.h, o = this.o, n = h.length; let b = h[n - 1];
    if (t >= b.t || n < 2) {
      if (n < 2) { o.set(b.x); return { p: o, extra: b.extra }; }
      // velocidade entre as duas últimas detecções; quase parado não extrapola, para não tremer
      const a = h[n - 2], c = n > 2 ? h[n - 3] : null, dt = Math.max(10, b.t - a.t), e = Math.max(0, Math.min(70, t - b.t)); let m = 0;
      for (let i = 0; i < o.length; i += 3) { m += Math.abs(b.x[i] - a.x[i]) + Math.abs(b.x[i + 1] - a.x[i + 1]); }
      const speed = m / (o.length / 3) / dt / b.size * 1000, gain = Math.min(1, Math.max(0, (speed - .015) / .05));
      for (let i = 0; i < o.length; i++) {
        const v = (b.x[i] - a.x[i]) / dt, v0 = c ? (a.x[i] - c.x[i]) / Math.max(10, a.t - c.t) : v, acc = (v - v0) / dt; // leva em conta a desaceleração
        const lim = Math.abs(v) * .8, k = Math.max(-lim, Math.min(lim, acc * (dt + e) * .5)); o[i] = b.x[i] + (v + k) * e * gain * (i % 3 === 2 ? .4 : 1);
      }
      return { p: o, extra: b.extra };
    }
    let i = n - 1; while (i > 1 && h[i - 1].t > t) i--; b = h[i]; const a = h[i - 1], k = Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t || 1)));
    for (let j = 0; j < o.length; j++) o[j] = a.x[j] + (b.x[j] - a.x[j]) * k; return { p: o, extra: k > .5 ? b.extra : a.extra };
  }
}
