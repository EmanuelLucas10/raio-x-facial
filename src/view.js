import * as THREE from 'three';
import * as SH from './shaders.js';
import { CTRL } from './face.js';
const KIND = { bone: 0, tooth: 1, muscle: 2, brain: 3, skin: 4, pulp: 5, handBone: 0, handMuscle: 2 };

export class View {
  constructor(canvas, man, bin) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.onError = null; this.r.debug.onShaderError = (gl, prog, vs, fs) => { const t = [gl.getProgramInfoLog(prog), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)].filter(Boolean).join(' ').trim().slice(0, 160); console.error('desenho recusado', t); this.onError?.(t); };
    this.r.autoClear = false; this.r.setClearColor(0, 0); this.r.outputColorSpace = THREE.LinearSRGBColorSpace; this.cam = new THREE.Camera();
    this.man = man; const U = v => ({ value: v }), n = CTRL.length;
    this.u = { uView: U(new THREE.Vector3(1, 1, 1)), uC: U(new Float32Array(n * 4)), uS: U(new Float32Array(n * 3)), uE: U(new Float32Array(n * 3)), uScale: U(new THREE.Vector3(1, 1, 1)), uJaw: U(new THREE.Matrix4()), uModel: U(new THREE.Matrix4()), uT: U(0), uZone: U(0), uHiE: U(0), uBias: U(0) };
    this.hi = new Float32Array(160); this.hiH = new Float32Array(160);
    const geo = {}; weights.c = CTRL.flatMap(([i, r]) => [...man.canon.slice(i * 3, i * 3 + 3), 1 / (r * r)]);
    for (const [g, d] of Object.entries(man.groups)) {
      const G = new THREE.BufferGeometry(), at = (k, T, norm) => d[k] && G.setAttribute('a' + k, new THREE.BufferAttribute(new T(bin, d[k].o, d[k].n), 4, norm));
      at('P', Int16Array, true); at('N', Int8Array, true); at('M', Uint8Array, true); at('F', Int16Array, true); at('X', Uint8Array, false); at('W', Uint8Array, true);
      if (!g.startsWith('hand')) weights(G);
      G.full = new THREE.BufferAttribute(new Uint32Array(bin, d.I.o, d.I.n), 1); G.lite = d.Q ? new THREE.BufferAttribute(new Uint32Array(bin, d.Q.o, d.Q.n), 1) : G.full; G.setIndex(G.full); geo[g] = G;
    }
    const mat = (vs, fs, uni, solid, extra) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vs, fragmentShader: fs, uniforms: { ...this.u, ...uni }, side: THREE.DoubleSide, transparent: true,
      ...(solid ? { depthTest: true, depthWrite: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } : { depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }), ...extra });
    this.geo = geo; this.light = false; this.tex = null; this.vid = { uV: U(null), uDim: U(1) };
    const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const scene = (g, m) => { const s = new THREE.Scene(), o = new THREE.Mesh(g, m); o.frustumCulled = false; s.add(o); s.u = m.uniforms; return s; };
    this.bg = scene(tri, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: SH.bgVert, fragmentShader: SH.bgFrag, uniforms: this.vid, depthTest: false, depthWrite: false }));
    this.lens = scene(tri, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: SH.bgVert, fragmentShader: SH.lensFrag, uniforms: { uV: this.vid.uV, uLens: U(new THREE.Vector3()), uSize: U(new THREE.Vector2()) }, depthTest: false, depthWrite: false, transparent: true }));
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    this.comp = scene(tri, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: SH.bgVert, fragmentShader: SH.compFrag, uniforms: { uX: U(this.rt.texture), uTexel: U(new THREE.Vector2()), uExpo: U(1) }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor }));
    this.S = {};
    for (const g of Object.keys(geo)) {
      const hand = g.startsWith('hand'), vs = hand ? SH.handVert : SH.headVert, uni = () => ({ uKind: U(KIND[g]), uGain: U(1), uHi: U(hand ? this.hiH : this.hi), ...(hand ? { uB: U(new Float32Array(27 * 16)) } : {}) });
      const c = () => ({ ...uni(), uCut: U(new THREE.Vector2()), uDir: U(hand ? -1 : 1) }), D = { defines: { CUT: 1 } };
      this.S[g] = { x: scene(geo[g], mat(vs, SH.xrayFrag, uni(), false)), s: scene(geo[g], mat(vs, SH.solidFrag, uni(), true)), xc: scene(geo[g], mat(vs, SH.xrayFrag, c(), false, D)), sc: scene(geo[g], mat(vs, SH.solidFrag, c(), true, D)) };
    }
    const mk = () => ({ uGain: U(1), uHi: U(new Float32Array(160)), uEar: U(man.parts.findIndex(p => p.name === 'Orelha')) });
    this.mask = scene(geo.skin, mat(SH.headVert, SH.maskFrag, mk(), true)); this.maskC = scene(geo.skin, mat(SH.headVert, SH.maskFrag, { ...mk(), uCut: U(new THREE.Vector2()), uDir: U(1) }, true, { defines: { CUT: 1 } }));
    const sph = new THREE.SphereGeometry(1, 48, 32); sph.rotateX(Math.PI / 2);
    this.eyes = man.eyes.map(e => { const uni = x => ({ uCenter: U(new THREE.Vector3(...e.c)), uR: U(e.r * .92), uGaze: U(new THREE.Vector3(0, 0, 1)), uXray: U(x), uGain: U(1) }); return { x: scene(sph, mat(SH.eyeVert, SH.eyeFrag, uni(1), false)), s: scene(sph, mat(SH.eyeVert, SH.eyeFrag, uni(0), true)) }; });
  }
  /** Modo leve: menos triângulos e pintura mais simples. */
  setLight(on) {
    if (on === this.light) return; this.light = on; for (const G of Object.values(this.geo)) G.setIndex(on ? G.lite : G.full);
    for (const s of [this.comp, this.mask, this.maskC, ...Object.values(this.S).flatMap(q => Object.values(q)), ...this.eyes.flatMap(e => [e.x, e.s])]) { const m = s.children[0].material; if (on) m.defines = { ...m.defines, LITE: 1 }; else delete m.defines.LITE; m.needsUpdate = true; }
  }
  resize(w, h, vw, vh) { this.r.setPixelRatio(1); this.r.setSize(w, h, false); const k = 1; this.rt.setSize(Math.round(w * k), Math.round(h * k)); this.comp.u.uTexel.value.set(1 / (w * k), 1 / (h * k)); this.vw = vw; this.vh = vh; }
  video(bmp) { // textura nova só quando o tamanho muda
    if (!this.tex || this.tw !== bmp.width || this.th !== bmp.height) { this.tex?.dispose(); this.tw = bmp.width; this.th = bmp.height; const t = this.tex = new THREE.Texture(bmp); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.flipY = false; this.vid.uV.value = t; }
    this.tex.image = bmp; this.tex.needsUpdate = true;
  }
  draw(s, gain) { if (gain <= .003) return; this.drew = true; s.u.uGain.value = gain; this.r.render(s, this.cam); }
  /** Prepara os desenhos com corte sem travar a imagem. */
  async warm() { for (const s of [this.lens, this.S.bone.s, this.S.bone.sc, this.S.handBone.s, this.S.handBone.sc, this.eyes[0].s, this.maskC, this.S.bone.xc, ...Object.values(this.S).flatMap(q => [q.s, q.sc, q.x, q.xc]), ...this.eyes.flatMap(e => [e.s, e.x])]) await this.r.compileAsync(s, this.cam); }
  /** Cena de um grupo, já com o corte da camada quando houver. */
  pick(g, m, cut) { const q = this.S[g][cut ? m + 'c' : m]; if (cut) q.u.uCut.value.set(cut[0], cut[1]); return q; }
  /** ghost: segundo desenho dos mesmos grupos (raio-X do que já foi retirado); mask: corte da máscara, undefined = sem máscara.
   *  lens: { x, y, r, w, h } em px do quadro; fora dela aparece só o vídeo.
   *  L: { bone:[modo,ganho], ... } modo 'x' (raio-X) ou 's' (sólido) */
  render(face, faceA, hands, L, dark, focal, ghost = {}, mask = null, lens = null) {
    const u = this.u, r = this.r; u.uView.value.set(this.vw / 2, this.vh / 2, focal); r.clear(); r.render(this.bg, this.cam);
    if (face && faceA > .01) {
      u.uC.value = face.uC; u.uS.value = face.uS; u.uE.value = face.uE; u.uScale.value.fromArray(face.scale); u.uJaw.value.fromArray(face.uJaw); u.uBias.value = .45 * face.T.s / 4000; u.uModel.value.fromArray(face.uModel);
      if (mask) { this.maskC.u.uCut.value.set(mask[0], mask[1]); this.draw(this.maskC, dark * faceA); } else if (mask === null) this.draw(this.mask, dark * faceA); r.clearDepth();
    }
    const eye = m => { if (L.eye?.[0] === m) this.eyes.forEach((e, i) => { e[m].u.uGaze.value.fromArray(face.gaze[i]); this.draw(e[m], L.eye[1] * faceA); }); };
    const head = m => { if (!face || faceA <= .01) return; for (const g of ORDER[m]) if (g !== 'pulp' || !this.light || this.u.uZone.value === 3) for (const q of [L[g === 'pulp' ? 'tooth' : g], ghost[g === 'pulp' ? 'tooth' : g]]) if (q?.[0] === m) this.draw(this.pick(g, m, q[2]), q[1] * faceA); eye(m); };
    const hand = m => { for (const h of hands) { if (h.alpha < .01) continue; if (m === 's') r.clearDepth(); for (const g of ['handMuscle', 'handBone']) if (L[g]?.[0] === m) { const q = this.pick(g, m, L[g][2]); q.u.uB.value = h.mats; this.draw(q, L[g][1] * h.alpha); } } };
    head('s'); hand('s');
    // raio-X do rosto e das mãos num único acúmulo HDR
    r.setRenderTarget(this.rt); r.clear(); this.drew = false; head('x'); hand('x'); r.setRenderTarget(null); if (this.drew) r.render(this.comp, this.cam);
    if (lens) { this.lens.u.uLens.value.set(lens.x, lens.y, lens.r); this.lens.u.uSize.value.set(lens.w, lens.h); r.render(this.lens, this.cam); }
  }
}
// sólidos: o que fica na frente primeiro, para a placa descartar o que está escondido
const ORDER = { s: ['muscle', 'tooth', 'bone', 'brain', 'skin'], x: ['brain', 'bone', 'pulp', 'tooth', 'muscle', 'skin'] };

/** Para cada vértice, os 12 pontos de controle mais influentes e seus pesos. */
function weights(G) {
  const P = G.attributes.aP.array, n = P.length / 4, K = 12, C = CTRL.length, I = [0, 1, 2].map(() => new Uint8Array(n * 4)), W = [0, 1, 2].map(() => new Uint16Array(n * 4)), g = new Float32Array(C), c = weights.c, q = 20 / 32767;
  for (let v = 0; v < n; v++) {
    const x = P[v * 4] * q, y = P[v * 4 + 1] * q, z = P[v * 4 + 2] * q; let sum = .12;
    for (let i = 0; i < C; i++) { const o = i * 4; g[i] = Math.exp(-((x - c[o]) ** 2 + (y - c[o + 1]) ** 2 + (z - c[o + 2]) ** 2) * c[o + 3]); sum += g[i]; }
    for (let k = 0; k < K; k++) { let b = 0; for (let i = 1; i < C; i++) if (g[i] > g[b]) b = i; I[k >> 2][v * 4 + (k & 3)] = b; W[k >> 2][v * 4 + (k & 3)] = Math.max(0, g[b]) / sum * 65535; g[b] = -1; }
  }
  for (let j = 0; j < 3; j++) { G.setAttribute('aI' + j, new THREE.BufferAttribute(I[j], 4, false)); G.setAttribute('aK' + j, new THREE.BufferAttribute(W[j], 4, true)); }
}
