// Nomes em colunas dos dois lados do rosto, com linhas até cada estrutura.
export class Labels {
  constructor(canvas, man) { this.cv = canvas; this.g = canvas.getContext('2d'); this.man = man; this.st = new Map(); this.hits = [];
    this.byName = {}; man.parts.forEach((p, i) => (this.byName[p.name] ??= []).push({ ...p, i }));
    // pontos de rótulo mais legíveis que o centro da peça
    const set = (n, a) => { const b = this.byName[n], p = b[0], q = b[1] ?? p; this.byName[n] = [{ ...p, a: [-a[0], a[1], a[2]] }, { ...q, a }]; }; set('Mandíbula', [2.2, -7.2, 3.7]); set('Osso temporal', [6.9, 3.3, -2.2]); this.w = {}; }
  /** to: função (x,y px do vídeo centrado) -> [x,y] na tela */
  draw(W, H, dpr, face, faceA, hands, on, L, to, focal, hover, density, dt, off) {
    const g = this.g; if (this.cv.width !== Math.round(W * dpr) || this.cv.height !== Math.round(H * dpr)) { this.cv.width = Math.round(W * dpr); this.cv.height = Math.round(H * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); this.hits = []; if (off.ring) this.ring(off.ring); if (!on) { this.st.clear(); return; }
    const fs = Math.max(11.5, Math.min(16, H / 62)), items = [], seen = new Set(); this.fs = fs;
    if (face && faceA > .05) {
      const P = i => { const q = face.at(i), w = focal / (focal - q[2]); return to(q[0] * w, q[1] * w); }, E = [234, 454, 10, 152, 93, 323, 127, 356].map(P);
      const x0 = Math.min(...E.map(e => e[0])), x1 = Math.max(...E.map(e => e[0])), mx = (x0 + x1) / 2, pad = (x1 - x0) * .16 + 22;
      const names = Object.keys(this.byName).filter(n => { const g0 = this.byName[n][0].g; if (off.only) return n === off.only && off.where === 'head'; return L[g0] && !off.head.has(n) && g0 !== 'skin' && !(L.bone?.[0] === 's' && INNER.has(n)) && (density > 1 || MAIN.has(n) || n === off.force); });
      if (L.eye && !off.only) names.push('Globo ocular'); if (L.skin && !off.only && !off.head.has('Pele')) names.push('Pele');
      const cand = names.map(n => {
        let ps; if (n === 'Globo ocular') ps = this.man.eyes.map(e => ({ a: [e.c[0], e.c[1], e.c[2] + e.r * .7], g: 'eye', jaw: 0, i: -1 })); else if (n === 'Pele') ps = [{ a: [-7.2, 5, -1], g: 'skin', jaw: 0, i: -1 }, { a: [7.2, 5, -1], g: 'skin', jaw: 0, i: -1 }]; else ps = this.byName[n]; if (off.seen && ps[0].i >= 0) ps = ps.filter(p => off.seen(p.g, p.a[1])); if (!ps.length) return null;
        let pts = ps.map(p => { const v = face.project(p.a, p.jaw, p.g === 'muscle' ? 1 : 0, focal), s = to(v[0], v[1]); return { x: s[0], y: s[1], z: v[2] }; });
        if (off.inside) { pts = pts.filter(q => off.inside(q.x, q.y)); if (!pts.length) return null; }
        return { n, g: ps[0].g, ids: ps.map(p => p.i), pts };
      }).filter(Boolean);
      const tw = n => this.w['m' + fs + n] ??= (g.font = `650 ${fs}px "Segoe UI Variable Text","Segoe UI",sans-serif`, g.measureText(n).width);
      // lado estável: mantém o anterior; novos entram na coluna com menos nomes
      let nl = 0, nr = 0; cand.sort((a, b) => a.pts[0].y - b.pts[0].y);
      for (const c of cand) { const k = 'f' + c.n, s = this.st.get(k)?.side; if (s === 'L') nl++; else if (s === 'R') nr++; }
      for (const c of cand) {
        const k = 'f' + c.n; let side = this.st.get(k)?.side; if (!side) { side = nl <= nr ? 'L' : 'R'; side === 'L' ? nl++ : nr++; }
        const pt = c.pts.reduce((a, b) => ((side === 'L' ? b.x < a.x : b.x > a.x) ? b : a));
        items.push({ k, n: c.n, g: c.g, ids: c.ids, side, ax: pt.x, ay: pt.y, col: side === 'L' ? Math.max(10 + tw(c.n), x0 - pad) : Math.min(W - 10 - tw(c.n), x1 + pad), a: faceA, grp: 'f' + side });
      }
    }
    hands.forEach((h, hi) => {
      if (h.alpha < .05 || !(L.handBone || L.handMuscle)) return;
      const O = h.O.map(q => { const w = focal / (focal - q[2]); return to(q[0] * w, q[1] * w); }), xs = O.map(o => o[0]), a = Math.min(...xs), b = Math.max(...xs), hx = (a + b) / 2, big = b - a + Math.max(...O.map(o => o[1])) - Math.min(...O.map(o => o[1])) > 330;
      let side = hx < W / 2 ? 'L' : 'R'; const need = fs * 11; if (side === 'L' && a < need) side = 'R'; else if (side === 'R' && W - b < need) side = 'L';
      const col = side === 'L' ? a - 34 : b + 34, F = ['polegar', 'indicador', 'médio', 'anelar', 'mínimo'];
      const add = (n, idx, g = 'handBone') => { if (off.only && (n !== off.only || off.where !== 'hand')) return; if (off.seen && !off.seen(g, -this.man.hand.parts[idx].c[1] / 10)) return; if (!L[g] || off.hand.has(this.man.hand.parts[idx].name)) return; const q = h.point(this.man.hand.parts[idx].bone ?? idx, this.man.hand.parts[idx].c, focal), s = to(q[0], q[1]); if (off.inside && !off.inside(s[0], s[1])) return; items.push({ k: 'h' + hi + n, n, g, ids: [], hid: idx, side, ax: s[0], ay: s[1], col, a: h.alpha, grp: 'h' + hi }); };
      const parts = this.man.hand.parts;
      add('Falange distal', 23); add('Falange média', 19); add('Falange proximal', 16); add('Metacarpo', 10); add('Falange distal do polegar', 22); add('Falange proximal do polegar', 13); add('Metacarpo do polegar', 8);
      if (off.only || (big && density > 1)) (off.only ? [0, 1, 2, 3, 4, 5, 6, 7] : [0, 1, 2, 4, 5, 6, 7]).forEach(i => add(this.man.hand.parts[i].name, i)); else { const c = [6, 0, 1, 2, 4, 5, 7, 3].find(i => !off.hand.has(this.man.hand.parts[i].name)); if (c !== undefined) add('Ossos do carpo', c); }
      if (L.handMuscle && density > 1) this.man.hand.parts.forEach((p, i) => { if (p.g === 'handMuscle' && !p.arm && !items.some(t => t.k === 'h' + hi + p.name)) { p.bone = /polegar/.test(p.name) ? 8 : /mínimo/.test(p.name) ? 12 : 10; add(p.name, i, 'handMuscle'); } });
      // braço: coluna própria, ao lado do cotovelo
      if (h.armA < .3) return; const at = parts.map((p, i) => ({ p, i })).filter(({ p }) => p.arm && L[p.g] && !off.hand.has(p.name) && (off.only ? p.name === off.only && off.where === 'hand' : p.g === 'handBone' || density > 1 || ARM.has(p.name)) && (!off.seen || off.seen(p.g, -p.c[1] / 10)));
      const pt = at.map(({ p, i }) => { const q = h.point(p.bone, p.c, focal), s = to(q[0], q[1]); return { p, i, x: s[0], y: s[1] }; }).filter(q => q.x > 4 && q.x < W - 4 && q.y > 4 && q.y < H - 4 && (!off.inside || off.inside(q.x, q.y))); if (!pt.length) return;
      const l = Math.min(...pt.map(q => q.x)), r = Math.max(...pt.map(q => q.x)), wide = fs * 14; let s2 = (l + r) / 2 < W / 2 ? 'L' : 'R'; if (s2 === 'L' && l < wide) s2 = 'R'; else if (s2 === 'R' && W - r < wide) s2 = 'L';
      for (const q of pt) if (!items.some(t => t.k === 'h' + hi + q.p.name)) items.push({ k: 'h' + hi + q.p.name, n: q.p.name, g: q.p.g, ids: [], hid: q.i, side: s2, ax: q.x, ay: q.y, col: s2 === 'L' ? l - 34 : r + 34, a: h.alpha * h.armA, grp: 'k' + hi, by: s2 === side ? 'h' + hi : null });
    });
    // distribui verticalmente sem sobreposição
    const gap = fs * 1.42, groups = {}; items.forEach(t => (groups[t.grp] ??= []).push(t));
    // nomes do braço ao lado dos da mão: abaixo deles, em uma segunda coluna ou, sem espaço, só os principais
    for (const [k, v] of Object.entries(groups)) {
      const up = groups[v[0].by], dir = v[0].side === 'L' ? -1 : 1; if (!up || Math.abs(up[0].col - v[0].col) > fs * 13) continue;
      const wide = l => Math.max(...l.map(t => (g.font = `650 ${fs}px "Segoe UI Variable Text","Segoe UI",sans-serif`, this.w['m' + fs + t.n] ??= g.measureText(t.n).width))), x = up[0].col + dir * (wide(up) + 44);
      if (up.length + v.length > 12 && (dir > 0 ? x + wide(v) < W - 8 : x - wide(v) > 8)) { v.forEach(t => { t.col = x; }); continue; }
      if ((up.length + v.length + 1) * gap > H - 40) groups[k] = v.filter(t => t.g === 'handBone' || ARM.has(t.n)); if (!groups[k].length) { delete groups[k]; continue; }
      groups[k].after = up;
    }
    const shown = new Set(Object.values(groups).flat());
    for (const a of Object.values(groups)) {
      a.sort((p, q) => p.ay - q.ay); const step = Math.min(gap, (H - 24) / a.length); let bl = [];
      a.forEach(t => { bl.push({ y: t.ay, n: 1, it: [t] }); while (bl.length > 1) { const q = bl[bl.length - 1], p = bl[bl.length - 2]; if (p.y + (p.n + q.n) * step / 2 <= q.y) break; bl.pop(); p.y = (p.y * p.n + q.y * q.n) / (p.n + q.n); p.n += q.n; p.it.push(...q.it); } });
      let lo = a.after ? Math.max(12, Math.min(a.after.at(-1).ty + gap * 1.2, H - 14 - (a.length - 1) * step)) : 12; for (const b of bl) { let y = b.y - (b.n - 1) * step / 2; y = Math.max(y, lo); for (const t of b.it) { t.ty = y; y += step; } lo = y; }
      const over = Math.max(0, a[a.length - 1].ty - (H - 14)); if (over) { let hi = H - 14; for (let i = a.length - 1; i >= 0; i--) { a[i].ty = Math.min(a[i].ty, hi); hi = a[i].ty - step; } }
    }
    const e = 1 - Math.exp(-dt * 16); g.textBaseline = 'middle'; g.lineJoin = 'round';
    for (const t of items) {
      if (!shown.has(t)) continue; seen.add(t.k); let s = this.st.get(t.k); if (!s) { s = { x: t.col, y: t.ty, a: 0, side: t.side }; this.st.set(t.k, s); } if (s.side !== t.side) { s.side = t.side; s.x = t.col; s.a = 0; }
      s.x += (t.col - s.x) * e; s.y += (t.ty - s.y) * e; s.a += (t.a - s.a) * e;
      const L0 = t.side === 'L', hot = hover === t.k, soft = t.g === 'muscle' || t.g === 'brain' || t.g === 'handMuscle', dir = L0 ? 1 : -1;
      g.globalAlpha = s.a * (hover && !hot ? .35 : 1); g.font = `${soft ? 500 : 650} ${fs}px "Segoe UI Variable Text","Segoe UI",sans-serif`; const w = this.w[g.font + t.n] ??= g.measureText(t.n).width;
      const col = hot ? '#ffd257' : t.g === 'muscle' || t.g === 'handMuscle' ? '#ffc9c2' : t.g === 'brain' ? '#ffd9c4' : t.g === 'skin' ? '#9cc4ff' : '#fff';
      const px = s.x + dir * 6, kx = s.x + dir * 24;
      for (const [c, lw] of [['rgba(0,0,0,.45)', 2.6], [col, hot ? 1.6 : .9]]) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(px, s.y); g.lineTo(kx, s.y); g.lineTo(t.ax, t.ay); g.stroke(); }
      g.fillStyle = col; g.beginPath(); g.arc(t.ax, t.ay, hot ? 4 : 2.3, 0, 7); g.fill();
      g.textAlign = L0 ? 'right' : 'left'; g.strokeStyle = 'rgba(0,0,0,.72)'; g.lineWidth = 3.2; g.strokeText(t.n, s.x, s.y); g.fillText(t.n, s.x, s.y);
      this.hits.push({ k: t.k, n: t.n, g: t.g, ax: t.ax, ay: t.ay, ids: t.ids, hid: t.hid, x0: L0 ? s.x - w - 4 : s.x - 4, x1: L0 ? s.x + 4 : s.x + w + 4, y0: s.y - gap / 2, y1: s.y + gap / 2 });
    }
    g.globalAlpha = 1; for (const k of this.st.keys()) if (!seen.has(k)) this.st.delete(k);
  }
  /** Aro da lente. */
  ring({ x, y, r }) {
    const g = this.g; g.globalAlpha = 1; for (const [c, lw, d] of [['rgba(0,0,0,.35)', 7, 1], ['#dfe9ff', 2.5, 0], ['rgba(127,176,255,.5)', 1.5, -4]]) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.arc(x, y, Math.max(1, r + d), 0, 7); g.stroke(); }
  }
  hit(x, y) { return this.hits.find(h => x > h.x0 && x < h.x1 && y > h.y0 && y < h.y1) ?? this.hits.map(h => [Math.hypot(h.ax - x, h.ay - y), h]).filter(a => a[0] < 14).sort((a, b) => a[0] - b[0])[0]?.[1]; }
}
const ARM = new Set(['Bíceps braquial', 'Tríceps braquial', 'Braquial', 'Braquiorradial', 'Flexor radial do carpo', 'Flexor ulnar do carpo', 'Extensor dos dedos', 'Pronador redondo']);
const MAIN = new Set(['Osso frontal', 'Osso parietal', 'Osso temporal', 'Zigomático (maçã do rosto)', 'Osso nasal', 'Cartilagem nasal', 'Maxila', 'Mandíbula', 'Osso esfenoide', 'Osso occipital', 'Incisivo superior', 'Canino superior', 'Molar inferior', 'Masseter', 'Temporal (músculo)', 'Músculo frontal', 'Orbicular do olho', 'Orbicular da boca', 'Zigomático maior', 'Bucinador', 'Mentual', 'Abaixador do ângulo da boca', 'Lobo frontal', 'Lobo parietal', 'Lobo temporal', 'Cerebelo', 'Ponte (tronco encefálico)']);
// estruturas internas: só recebem nome quando o osso está translúcido
const INNER = new Set(['Osso occipital', 'Osso esfenoide', 'Osso etmoide', 'Osso palatino', 'Vômer', 'Concha nasal inferior', 'Pterigóideo']);
