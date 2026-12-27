// Utilitários de malha usados pelo gerador de modelos.
import fs from 'node:fs';
import zlib from 'node:zlib';

/** Lê STL binário e solda vértices. filter(cx,cy,cz) opcional descarta triângulos. */
export function readSTL(file, filter) {
  const b = fs.readFileSync(file), n = b.readUInt32LE(80);
  const map = new Map(), pos = [], idx = [];
  const f = new Float32Array(9);
  for (let i = 0; i < n; i++) {
    const o = 84 + i * 50 + 12;
    for (let k = 0; k < 9; k++) f[k] = b.readFloatLE(o + k * 4);
    if (filter && !filter((f[0] + f[3] + f[6]) / 3, (f[1] + f[4] + f[7]) / 3, (f[2] + f[5] + f[8]) / 3)) continue;
    const t = [0, 0, 0];
    for (let v = 0; v < 3; v++) {
      const x = f[v * 3], y = f[v * 3 + 1], z = f[v * 3 + 2];
      const key = Math.round(x * 500) + ',' + Math.round(y * 500) + ',' + Math.round(z * 500);
      let id = map.get(key);
      if (id === undefined) { id = pos.length / 3; map.set(key, id); pos.push(x, y, z); }
      t[v] = id;
    }
    if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) idx.push(...t);
  }
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
}

export function normals(pos, idx) {
  const n = new Float32Array(pos.length);
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const p of [a, b, c]) { n[p] += x; n[p + 1] += y; n[p + 2] += z; }
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    n[i] /= l; n[i + 1] /= l; n[i + 2] /= l;
  }
  return n;
}

/** Grade espacial para vizinho mais próximo. */
export class Grid {
  constructor(pos, cell) {
    this.p = pos; this.c = cell; this.m = new Map();
    for (let i = 0; i < pos.length; i += 3) {
      const k = this.key(Math.floor(pos[i] / cell), Math.floor(pos[i + 1] / cell), Math.floor(pos[i + 2] / cell));
      const a = this.m.get(k); a ? a.push(i) : this.m.set(k, [i]);
    }
  }
  key(x, y, z) { return (x + 2048) * 16777216 + (y + 2048) * 4096 + (z + 2048); }
  nearest(x, y, z, maxR = 1e9, ok) {
    const c = this.c, X = Math.floor(x / c), Y = Math.floor(y / c), Z = Math.floor(z / c);
    let best = maxR * maxR, bi = -1;
    for (let r = 0; r * c <= maxR + c && r < 60; r++) {
      if (bi >= 0 && (r - 1) * c > Math.sqrt(best)) break;
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
        const step = Math.abs(i) === r || Math.abs(j) === r ? 1 : Math.max(1, 2 * r);
        for (let k = -r; k <= r; k += step) {
          const a = this.m.get(this.key(X + i, Y + j, Z + k)); if (!a) continue;
          for (const q of a) {
            const d = (this.p[q] - x) ** 2 + (this.p[q + 1] - y) ** 2 + (this.p[q + 2] - z) ** 2;
            if (d < best && (!ok || ok(q))) { best = d; bi = q; }
          }
        }
      }
    }
    return { i: bi, d: Math.sqrt(best) };
  }
}

/** Resolve sistema linear denso A x = B (B com várias colunas) com pivotamento. */
export function solve(A, B) {
  const n = A.length, m = B[0].length;
  for (let i = 0; i < n; i++) {
    let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    [A[i], A[p]] = [A[p], A[i]]; [B[i], B[p]] = [B[p], B[i]];
    for (let r = i + 1; r < n; r++) {
      const f = A[r][i] / A[i][i]; if (!f) continue;
      for (let c = i; c < n; c++) A[r][c] -= f * A[i][c];
      for (let c = 0; c < m; c++) B[r][c] -= f * B[i][c];
    }
  }
  for (let i = n - 1; i >= 0; i--) for (let c = 0; c < m; c++) {
    let s = B[i][c]; for (let k = i + 1; k < n; k++) s -= A[i][k] * B[k][c];
    B[i][c] = s / A[i][i];
  }
  return B;
}

export function writePNG(file, w, h, rgb) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) Buffer.from(rgb.buffer, rgb.byteOffset + y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1);
  const chunk = (t, d) => {
    const b = Buffer.alloc(d.length + 12); b.writeUInt32BE(d.length); b.write(t, 4); d.copy(b, 8);
    b.writeUInt32BE(zlib.crc32(b.subarray(4, d.length + 8)), d.length + 8); return b;
  };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
