import { FaceSolver } from './face.js';
import { HandSolver } from './hands.js';
import { View } from './view.js';
import { Labels } from './labels.js';
import { Recorder } from './gravador.js';
import { FICHAS } from './fichas.js';
import { Quiz } from './quiz.js';
import { detail } from './detalhes.js';
import { peel, STEPS } from './camadas.js';
import './style.css';

const $ = s => document.querySelector(s), msg = (t, err) => { $('#msg p').textContent = t; $('#msg').hidden = !t; $('#msg').classList.toggle('err', !!err); $('#retry').hidden = !err; };
const MODES = {
  raiox: { bone: ['x', .62], tooth: ['x', .7], muscle: ['x', .75], brain: ['x', .8], skin: ['x', .9], eye: ['x', 1], handBone: ['x', 1.15], handMuscle: ['x', 1.5], dark: .45 },
  ossos: { bone: ['s', 1], tooth: ['s', 1], eye: ['s', 1], handBone: ['s', 1], dark: .92 },
  musculos: { bone: ['s', 1], tooth: ['s', 1], muscle: ['s', 1], eye: ['s', 1], handBone: ['s', 1], handMuscle: ['s', 1], dark: .92 },
  cerebro: { bone: ['x', .5], tooth: ['x', .6], brain: ['s', 1], eye: ['s', 1], skin: ['x', .8], handBone: ['x', 1.15], dark: .6 },
};
const LAYERS = { bone: ['bone', 'handBone'], tooth: ['tooth'], muscle: ['muscle', 'handMuscle'], brain: ['brain'], eye: ['eye'], skin: ['skin'] };
const EXTRA = { muscle: 1, brain: 1, skin: .9, eye: 1, bone: 1, tooth: 1, handBone: 1, handMuscle: 1 };
const S = { mode: 'raiox', layers: {}, labels: 1, power: 1, mirror: true, region: 'ambos', peel: null, lens: false, lensR: .27, light: false, off: { head: new Set(), hand: new Set() } };
const quiz = new Quiz($('#quiz'), () => quizChange()), NONE = new Set();
const REGION = () => (quiz.on ? quiz.cfg.region : S.region), HEAD = () => REGION() !== 'maos', HANDS = () => REGION() !== 'cabeca';
try { // lembra as escolhas da última vez
  const o = JSON.parse(localStorage.getItem('raiox') || '{}'); if (MODES[o.mode]) S.mode = o.mode; if (['ambos', 'cabeca', 'maos'].includes(o.region)) S.region = o.region;
  if (o.layers && typeof o.layers === 'object') S.layers = o.layers; if ([0, 1, 2].includes(o.labels)) S.labels = o.labels; if (typeof o.peel === 'number' && o.peel >= 0 && o.peel <= 3) S.peel = o.peel; S.lens = o.lens === true; S.light = o.light === true; if (o.lensR >= .1 && o.lensR <= .6) S.lensR = o.lensR; if (typeof o.mirror === 'boolean') S.mirror = o.mirror; S.off = { head: new Set(o.head), hand: new Set(o.hand) };
} catch { /* sem preferências salvas */ }
const save = () => { try { localStorage.setItem('raiox', JSON.stringify({ mode: S.mode, region: S.region, peel: S.peel, lens: S.lens, lensR: S.lensR, light: S.light, layers: S.layers, labels: S.labels, mirror: S.mirror, head: [...S.off.head], hand: [...S.off.hand] })); } catch { /* navegação privada */ } };
let view, labels, face, hands, video, stream, f = 1, W0 = 0, H0 = 0, hover = null, frozen = false, hidden = { head: [], hand: [] };

function layersFor() {
  const m = MODES[S.mode], o = {}, solid = m.bone[0] === 's';
  for (const [k, gs] of Object.entries(LAYERS)) for (const g of gs) {
    const on = S.layers[k] ?? !!m[g]; if (!on) continue;
    const d = m[g] ?? [solid && g !== 'skin' ? 's' : 'x', EXTRA[g]]; o[g] = [d[0], d[1] * (d[0] === 'x' ? S.power : 1)];
  }
  return o;
}
const layerOn = k => S.layers[k] ?? (S.peel !== null || !!MODES[S.mode][LAYERS[k][0]]);
const TOUCH = matchMedia('(hover: none)').matches;
let peelNow = 0; // posição mostrada, que segue o controle suavemente
/** Liga o controle de camadas na posição p (0 pele … 3 cérebro). */
function setPeel(p) { if (S.peel === null) { S.layers = {}; S.off.head.clear(); S.off.hand.clear(); } S.peel = Math.min(3, Math.max(0, p)); syncUI(); }
function syncUI() {
  const press = (sel, fn) => document.querySelectorAll(sel).forEach(b => b.setAttribute('aria-pressed', fn(b)));
  press('[data-mode]', b => S.peel === null && b.dataset.mode === S.mode); press('[data-step]', b => S.peel !== null && Math.abs(S.peel - b.dataset.step) < .02);
  { const p = S.peel ?? { musculos: 1, ossos: 2, cerebro: 3 }[S.mode] ?? 0, r = $('#peel'); r.value = Math.round(p * 100); r.ariaValueText = Math.abs(p - Math.round(p)) < .02 ? STEPS[Math.round(p)] : `Entre ${STEPS[Math.floor(p)]} e ${STEPS[Math.ceil(p)]}`; $('.peel').classList.toggle('on', S.peel !== null); if (S.peel === null) peelNow = p; } press('[data-region]', b => b.dataset.region === S.region); 
  $('#names').textContent = ['Nomes: desligados', 'Nomes: principais', 'Nomes: todos'][S.labels];
  $('#stage').classList.toggle('mirror', S.mirror); $('#freeze').textContent = frozen ? 'Continuar' : 'Congelar';
  document.querySelectorAll('#parts input[data-name]').forEach(i => { i.checked = layerOn(i.dataset.cat) && !S.off[i.dataset.where].has(i.dataset.name); });
  press('[data-layer]', b => { const l = [...document.querySelectorAll(`#parts input[data-cat=${b.dataset.layer}]`)]; return layerOn(b.dataset.layer) && (!l.length || l.some(i => i.checked)); });
  document.querySelectorAll('#parts input[data-group]').forEach(i => { const l = [...i.closest('details').querySelectorAll('input[data-name]')], n = l.filter(x => x.checked).length; i.checked = n > 0; i.indeterminate = n > 0 && n < l.length; i.closest('summary').querySelector('span').textContent = n + ' de ' + l.length; });
  $('#light').setAttribute('aria-pressed', S.light); $('#lensBtn').setAttribute('aria-pressed', S.lens); $('#lensSize').hidden = !S.lens; $('#lensR').value = S.lensR * 100;
  document.querySelectorAll('#parts section').forEach(e => { e.hidden = e.dataset.where === 'head' ? !HEAD() : !HANDS(); });
  save();
}
const CATS = { bone: 'Ossos', tooth: 'Dentes', muscle: 'Músculos', brain: 'Cérebro e nervos', eye: 'Olhos', skin: 'Pele' };
let sel = null; // parte com a ficha aberta: { n, where, k (rótulo), hid }
function openCard(n, where, g, k, hid) {
  const f = FICHAS[n]; if (!f) return; const cat = { handBone: 'bone', handMuscle: 'muscle' }[g] ?? g;
  sel = { n, where, k, hid }; S.off.force = where === 'head' ? n : null;
  $('#card h2').textContent = n; $('#card .cat').textContent = CATS[cat] + (where === 'head' ? ' da cabeça' : ' da mão'); if (cat === 'brain' || cat === 'eye' || cat === 'skin' || cat === 'tooth') $('#card .cat').textContent = CATS[cat];
  document.querySelectorAll('#card dd').forEach((d, i) => { d.textContent = f[i]; }); $('#card').hidden = false; $('#card').scrollTop = 0;
}
function closeCard() { sel = null; S.off.force = null; $('#card').hidden = true; }
/** Rótulo a destacar: o que está sob o mouse ou o da ficha aberta. */
const focusKey = () => hover ?? (sel && (sel.k && labels.st.has(sel.k) ? sel.k : ['f', 'h0', 'h1'].filter(p => (p === 'f') === (sel.where === 'head')).map(p => p + sel.n).find(k => labels.st.has(k)))) ?? null;
/** Painel com cada estrutura, separada por região e categoria. */
function buildParts(man) {
  const el = (t, p = {}, ...c) => { const e = Object.assign(document.createElement(t), p); e.append(...c); return e; };
  const cat = g => (g === 'handBone' ? 'bone' : g === 'handMuscle' ? 'muscle' : g);
  for (const [where, title, list] of [['head', 'Cabeça', [...man.parts, { name: 'Globo ocular', g: 'eye' }]], ['hand', 'Mãos', man.hand.parts]]) {
    const sec = el('section', {}, el('h2', { textContent: title })); sec.dataset.where = where;
    for (const k of Object.keys(CATS)) {
      const names = [...new Set(list.filter(p => cat(p.g) === k).map(p => p.name))].sort((a, b) => a.localeCompare(b, 'pt')); if (!names.length) continue;
      const all = el('input', { type: 'checkbox', ariaLabel: CATS[k] + ' (' + title + '): todos' }); all.dataset.group = k;
      const setPart = (n, on) => (on ? S.off[where].delete(n) : S.off[where].add(n));
      // ligar uma peça de categoria apagada acende só o que foi pedido
      const wake = keep => { if (layerOn(k)) return; S.layers[k] = true; for (const [w, l] of [['head', man.parts], ['hand', man.hand.parts]]) for (const p of l) if (cat(p.g) === k) S.off[w].add(p.name); for (const n of keep) S.off[where].delete(n); };
      all.onclick = e => { e.stopPropagation(); }; all.onchange = () => { if (all.checked) { wake(names); } names.forEach(n => setPart(n, all.checked)); if (k === 'eye') S.layers.eye = all.checked; syncUI(); };
      const box = el('div', { className: 'list' }, ...names.map(n => { const i = el('input', { type: 'checkbox' }); Object.assign(i.dataset, { name: n, cat: k, where }); i.onchange = () => { if (i.checked) wake([n]); setPart(n, i.checked); if (k === 'eye') S.layers.eye = i.checked; syncUI(); }; const info = el('button', { textContent: 'i', className: 'info', title: 'Ver ficha', ariaLabel: 'Ficha: ' + n }); info.onclick = () => openCard(n, where, k); return el('div', { className: 'item' }, el('label', {}, i, n), info); }));
      sec.append(el('details', {}, el('summary', {}, all, el('b', { textContent: CATS[k] }), el('span')), box));
    }
    $('#parts .body').append(sec);
  }
}

async function load() {
  msg('Carregando a anatomia 3D…');
  const [man, bin] = await Promise.all([fetch('models/anatomia.json?v=5').then(r => r.json()), fetch('models/anatomia.bin?v=5').then(r => r.arrayBuffer())]);
  detail(man); view = new View($('#gl'), man, bin); view.setLight(S.light); view.onError = t => tell('A placa de vídeo deste aparelho recusou parte do desenho. Detalhe: ' + (t || 'sem descrição'), 20000); labels = new Labels($('#labels'), man); face = new FaceSolver(man); hands = [new HandSolver(man), new HandSolver(man)]; buildParts(man); quiz.setParts(man); syncUI();
  hidden = { head: man.parts.map(p => p.name), hand: man.hand.parts.map(p => p.name) };
  msg('Carregando o rastreamento facial…');
  await trackers();
}
/** Liga os rastreadores. No Modo leve eles usam o processador, e a placa de vídeo fica só para o desenho. */
let boots = 0;
async function trackers() {
  const mine = ++boots, boot = (kind, order) => new Promise((ok, no) => { const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); w.onerror = e => no(new Error(e.message || 'falha no rastreador')); w.onmessage = ({ data }) => (data.ready ? (console.info(kind, data.ready), ok(w)) : no(new Error(data.error))); w.postMessage({ init: kind, order, base: new URL('.', document.baseURI).href }); });
  const order = S.light || (import.meta.env.DEV && location.search.includes('cpu')) ? ['CPU', 'GPU'] : ['GPU', 'CPU'], [a, b] = await Promise.all([boot('face', order), boot('hand', order)]);
  if (mine !== boots) { a.terminate(); b.terminate(); return; } W.face?.terminate(); W.hand?.terminate(); W.face = a; W.hand = b; W.fb = W.hbz = false; W.on = order[0];
  W.face.onmessage = onFace; W.hand.onmessage = onHand; W.face.onerror = W.hand.onerror = console.error;
}
async function cameras() {
  const l = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'), s = $('#cam'); s.hidden = l.length < 2;
  s.replaceChildren(...l.map((d, i) => new Option(d.label || 'Câmera ' + (i + 1), d.deviceId))); s.value = stream?.getVideoTracks()[0]?.getSettings().deviceId ?? '';
}
async function start(deviceId) {
  const src = import.meta.env.DEV && new URLSearchParams(location.search).get('src'); // só para testes
  if (src) { // simula uma webcam 720p em movimento
    const im = new Image(); im.src = src; await im.decode(); const c = document.createElement('canvas'), g = c.getContext('2d'), mv = +new URLSearchParams(location.search).get('move') || 0; c.width = 1280; c.height = 720; const k = Math.max(1280 / im.width, 720 / im.height);
    setInterval(() => { const t = performance.now() / 1000 * 1.6; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#333'; g.fillRect(0, 0, 1280, 720); g.translate(640 + mv * 160 * Math.sin(t), 360 + mv * 30 * Math.sin(t * 2.1)); g.rotate(mv * .22 * Math.sin(t * .8)); g.scale(k, k); g.drawImage(im, -im.width / 2, -im.height / 2); }, 33);
    video = document.createElement('video'); video.muted = true; video.srcObject = c.captureStream(30); await video.play(); msg(''); return;
  }
  video = document.createElement('video'); video.muted = video.playsInline = true;
  {
    msg('Permita o uso da webcam para começar.'); stream?.getTracks().forEach(t => t.stop());
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: 'user' }), width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } }); }
    catch (e) {
      msg({ NotAllowedError: 'A webcam está bloqueada. Clique no ícone de câmera na barra de endereço, permita o acesso e tente de novo.', NotFoundError: 'Nenhuma webcam foi encontrada neste aparelho.', NotReadableError: 'A webcam está sendo usada por outro programa. Feche-o e tente de novo.' }[e.name] || 'Não consegui abrir a webcam: ' + e.message, true); throw e;
    }
    video.srcObject = stream; cameras(); const side = stream.getVideoTracks()[0].getSettings().facingMode; if (side && S.mirror !== (side !== 'environment')) { S.mirror = side !== 'environment'; labels?.st.clear(); syncUI(); } // câmera de trás não é espelho
  }
  await video.play(); face?.recalibrate(); msg('');
}

const buf = new Float32Array(478 * 3), hb = new Float32Array(63);
const fill = (lm, out) => { let cz = 0; if (lm.length > 30) for (const i of [10, 152, 234, 454, 168]) cz += lm[i].z / 5; for (let i = 0; i < lm.length; i++) { out[i * 3] = (lm[i].x - .5) * W0; out[i * 3 + 1] = (.5 - lm[i].y) * H0; out[i * 3 + 2] = -(lm[i].z - cz) * W0; } return out; };
const W = { face: null, hand: null, fb: false, hbz: false }, STAT = { face: 0, hand: 0, render: 0, delay: 60 };
let n = 0, faceA = 0, fps = 30, faceSeen = false, shown = null, prevT = 0, handT = 0, faceT = 0, sentT = 0, handSeen = 0, latency = 45, interval = 45, watched = null, fresh = false, busy = false;
const LAG = 26; // ms: atraso medido da suavização interna do MediaPipe, descontado no carimbo de tempo
let lvl = 0, pace = 16, paceT = 0; // Modo leve: nível de economia (0 a 3), subido sozinho se a tela não acompanhar
const rest = () => (S.light ? 50 + 15 * lvl : 0); // ms mínimos entre duas leituras do rosto
const side = () => (S.light ? 480 : 800); // largura da imagem entregue aos rastreadores
const queue = []; // quadros da câmera à espera do instante de aparecer

// 1) Todo quadro da câmera entra na fila; os rastreadores pegam o mais novo quando ficam livres.
async function capture() {
  if (watched !== video) { watched = video; fresh = true; const v = video, next = () => { if (v !== video) return; fresh = true; v.requestVideoFrameCallback(next); }; v.requestVideoFrameCallback(next); }
  const vw = video.videoWidth, vh = video.videoHeight; if (!vw || busy || frozen || video.readyState < 2 || !fresh) return;
  busy = true; fresh = false; const t = performance.now(), wf = HEAD() && !W.fb && t - sentT >= rest(), wh = HANDS() && !W.hbz && t - handT > (hands.some(h => h.active) ? (HEAD() ? (S.light ? 130 + 70 * lvl : 85) : 0) : S.light ? 900 : 350); if (wf) { W.fb = true; sentT = t; } if (wh) { W.hbz = true; handT = t; }
  try {
    const view1 = S.light ? Math.min(1, [600, 540, 480, 420][lvl] / Math.min(vw, vh)) : 1; // no Modo leve o quadro mostrado também é menor
    const small = { resizeWidth: side(), resizeHeight: Math.round(vh * side() / vw), resizeQuality: 'low' };
    const [bmp, a, b] = await Promise.all([createImageBitmap(video, view1 < 1 ? { resizeWidth: Math.round(vw * view1), resizeHeight: Math.round(vh * view1), resizeQuality: 'low' } : {}), wf ? createImageBitmap(video, vw > side() ? small : {}) : null, wh ? createImageBitmap(video, S.light && vw > side() ? small : {}) : null]);
    if (vw !== W0 || vh !== H0) { W0 = vw; H0 = vh; f = Math.max(vw, vh) * .9; face.recalibrate(); }
    queue.push({ bmp, t }); while (queue.length > 7) queue.shift().bmp.close(); n++;
    if (a) W.face.postMessage({ id: n, bmp: a, t }, [a]); if (b) W.hand.postMessage({ id: n, bmp: b, t }, [b]);
  } catch (e) { if (wf) W.fb = false; if (wh) W.hbz = false; console.warn(e); }
  busy = false;
}
function onFace({ data: r }) {
  W.fb = false; if (r.error) { console.warn(r.error); return; } STAT.face = r.ms; if (frozen || !HEAD()) return;
  latency += (Math.min(150, performance.now() - r.t) - latency) * .1; interval += (Math.min(150, r.t - faceT) - interval) * .1; faceT = r.t;
  feed(); faceSeen = !!r.lm; if (faceSeen) face.push(fill(r.lm, buf), r.blend, r.t - LAG); else face.lost();
}
/** Rastreador livre: já entrega o quadro mais novo da fila, sem esperar a câmera. */
async function feed() {
  const q = queue.at(-1); if (!HEAD() || !q || W.fb || q.t <= sentT || performance.now() - sentT < rest()) return; W.fb = true; sentT = q.t;
  try { const b = q.bmp, a = await createImageBitmap(b, b.width > side() ? { resizeWidth: side(), resizeHeight: Math.round(b.height * side() / b.width), resizeQuality: 'low' } : {}); W.face.postMessage({ id: n, bmp: a, t: q.t }, [a]); } catch (e) { W.fb = false; }
}
function onHand({ data: r }) {
  W.hbz = false; if (r.error) { console.warn(r.error); return; } STAT.hand = r.ms; if (frozen || !HANDS()) return;
  if (!HEAD()) { latency += (Math.min(150, performance.now() - r.t) - latency) * .1; interval += (Math.min(150, r.t - handSeen) - interval) * .1; } handSeen = r.t; const used = new Set();
  r.lm.forEach((lm, i) => {
    fill(lm, hb); const d = h => (h.active ? Math.hypot(h.wrist[0] - hb[0], h.wrist[1] - hb[1]) : 1e4), h = hands.filter(x => !used.has(x)).sort((a, b) => d(a) - d(b))[0]; if (!h) return;
    used.add(h); h.vote = h.active ? h.vote + (r.side[i] - h.vote) * .15 : r.side[i]; h.push(hb, h.vote > 0, r.t);
  });
  hands.forEach(h => { if (!used.has(h)) h.active = false; });
}
// 2) Cada quadro aparece com um pequeno atraso fixo, já com os pontos do seu próprio instante:
//    o vídeo mantém o ritmo da câmera e a anatomia continua colada nele.
function show(now) {
  const want = Math.max(35, Math.min(165, latency + LAG + interval * .8)); STAT.delay += (want - STAT.delay) * .04;
  let q = null; while (queue.length && now - queue[0].t >= STAT.delay - 6) { q?.bmp.close(); q = queue.shift(); } if (!q) return;
  const dt = Math.min(.12, Math.max(.004, (q.t - prevT) / 1000)); prevT = q.t; view.video(q.bmp); shown?.close(); shown = q.bmp;
  const t0 = performance.now(); if (face.active) face.solve(q.t, dt, f); for (const h of hands) if (h.active) h.solve(q.t, f); render(dt); STAT.render = performance.now() - t0;
  { const t = performance.now(), d = (t - shownT) / 1000; if (shownT && d < 2) mean += (d - mean) * .06; shownT = t; fps = 1 / mean; } // ritmo real da tela
  if (TOUCH && !S.light && !hinted && now - (since ||= now) > 9000 && fps < 20) { hinted = true; tell('Está travando? Toque em Mais e ligue o Modo leve.', 8000); }
  if (n % 15 === 0) $('#fps').textContent = Math.round(fps) + ' fps' + (detailFps ? `\nrosto ${Math.round(STAT.face)} ms · mãos ${Math.round(STAT.hand)} ms · desenho ${Math.round(STAT.render)} ms\ntela ${Math.round(1000 / pace)}/s · câmera ${W0}×${H0} · imagem ${view.r.domElement.width}×${view.r.domElement.height}\n${S.light ? 'leve ' + lvl : 'completo'} · ${W.on === 'CPU' ? 'processador' : 'placa de vídeo'}` : '');
}

function layout() {
  const w = innerWidth, h = innerHeight, s = Math.max(w / W0, h / H0) > 1.35 * Math.min(w / W0, h / H0) ? Math.min(w / W0, h / H0) : Math.max(w / W0, h / H0), cw = W0 * s, ch = H0 * s, st = $('#gl').style;
  const key = [w, h, W0, H0, devicePixelRatio, S.light, lvl].join(); if (key !== layout.k) { layout.k = key; st.width = cw + 'px'; st.height = ch + 'px'; st.left = (w - cw) / 2 + 'px'; st.top = (h - ch) / 2 + 'px'; const pr = Math.min(devicePixelRatio, 1600 / cw, S.light ? Math.sqrt([5.2e5, 3.8e5, 2.8e5, 2e5][lvl] / (cw * ch)) : 9); // leve: perto da nitidez da própria câmera
    layout.r = { x: (w - cw) / 2, y: (h - ch) / 2, w: cw, h: ch }; view.resize(Math.round(cw * pr), Math.round(ch * pr), W0, H0, S.light ? .7 : 1); }
  return { w, h, s };
}
// Lente: centro em fração da tela (sobrevive a girar o celular), raio em fração do menor lado
const lens = { x: .5, y: .42, nx: .5, ny: .42, nr: 0 };
const lensPx = () => ({ x: lens.nx * innerWidth, y: lens.ny * innerHeight, r: lens.nr * Math.min(innerWidth, innerHeight) });
function lensStep(dt) {
  if (!S.lens || quiz.on) { lens.nr = 0; return null; } const k = 1 - Math.exp(-dt * 28);
  lens.nx += (lens.x - lens.nx) * k; lens.ny += (lens.y - lens.ny) * k; lens.nr += (S.lensR - lens.nr) * k; return lensPx();
}
function render(dt) {
  const { w, h, s } = layout(), qv = quiz.view(), pv = qv || S.peel === null ? null : peel(peelNow += Math.abs(S.peel - peelNow) < .002 ? S.peel - peelNow : Math.max(-2 * dt, Math.min(2 * dt, (S.peel - peelNow) * (1 - Math.exp(-dt * 12)))), layerOn, S.power), L = qv?.L ?? pv?.L ?? layersFor(), off = qv ? { head: NONE, hand: NONE, only: quiz.item.n, where: quiz.item.where, at: quiz.item.at } : pv ? { ...S.off, seen: pv.seen } : { ...S.off }, ln = lensStep(dt), m = S.mirror ? -1 : 1, to = (x, y) => [w / 2 + x * s * m, h / 2 - y * s];
  faceA += ((faceSeen ? 1 : 0) - faceA) * (1 - Math.exp(-dt * 12)); hands.forEach(q => { q.alpha += ((q.active ? 1 : 0) - q.alpha) * (1 - Math.exp(-dt * 14)); });
  const hot = hover && labels.hits.find(q => q.k === hover); view.hi.fill(0); view.hiH.fill(0); hot?.ids.forEach(i => { if (i >= 0) view.hi[i] = 1; }); if (hot?.hid !== undefined) view.hiH[hot.hid] = 1;
  if (sel) { if (sel.hid !== undefined) view.hiH[sel.hid] = 1; else if (sel.where === 'head') hidden.head.forEach((x, i) => { if (x === sel.n) view.hi[i] = 1; }); else hidden.hand.forEach((x, i) => { if (x === sel.n || (sel.n === 'Ossos do carpo' && i < 8)) view.hiH[i] = 1; }); }
  view.u.uZone.value = qv && quiz.item.zone || 0;
  if (qv) { const v = quiz.reveal ? 1 : .8 + .2 * Math.sin(performance.now() / 260), l = quiz.item.where === 'head' ? 'head' : 'hand', a = l === 'head' ? view.hi : view.hiH; quiz.item.ids.forEach(i => { a[i] = v; }); view.u.uHiE.value = v; }
  hidden.head.forEach((x, i) => { if (off.head.has(x)) view.hi[i] = -1; }); hidden.hand.forEach((x, i) => { if (off.hand.has(x)) view.hiH[i] = -1; });
  view.vid.uDim.value = qv?.dim ?? pv?.dim ?? S.dim ?? (MODES[S.mode].bone[0] === 'x' ? .86 : 1);
  const vis = hands.filter(q => q.O); view.render(face.T ? face : null, faceA, vis, L, qv?.dark ?? pv?.dark ?? MODES[S.mode].dark, f, pv?.ghost, pv ? pv.mask : null, ln && { x: S.mirror ? layout.r.x + layout.r.w - ln.x : ln.x - layout.r.x, y: layout.r.y + layout.r.h - ln.y, r: ln.r, w: layout.r.w, h: layout.r.h });
  if (ln) { off.ring = ln; off.inside = (x, y) => Math.hypot(x - ln.x, y - ln.y) < ln.r - 3; }
  labels.draw(w, h, Math.min(devicePixelRatio, S.light ? 1.5 : 2), face.T ? face : null, faceA, vis, qv ? quiz.reveal : S.labels > 0, L, to, f, qv ? ['f', 'h0', 'h1'].map(p => p + quiz.item.n).find(k => labels.st.has(k)) ?? null : focusKey(), qv ? 2 : S.labels, dt, off, S.light);
  if (quiz.on) quiz.need(faceSeen, hands.some(q => q.active));
  if (recorder.active) { recorder.frame(view.r.domElement, layout.r, labels.cv, S.mirror); const t = Math.floor((performance.now() - recorder.t0) / 1000), x = String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); if ($('#recTime').textContent !== x) $('#recTime').textContent = x; }
  $('#hint').textContent = S.region === 'maos' ? 'Mostre as mãos para a câmera.' : S.region === 'cabeca' ? 'Fique de frente para a câmera.' : 'Fique de frente para a câmera. Levante as mãos para ver os ossos delas.';
  $('#hint').hidden = quiz.on || document.body.classList.contains('clean') || faceSeen || hands.some(q => q.active) || !$('#msg').hidden;
}
let shownT = 0, mean = 1 / 30, hinted = false, since = 0; // sugere o Modo leve uma vez, se o celular não estiver dando conta
let detailFps = false; $('#fps').onclick = () => { detailFps = !detailFps; };
function setLight(on) {
  S.light = on; lvl = 0; pace = 16; paceT = 0; view?.setLight(on); syncUI(); if (W.face) trackers().catch(e => { console.warn(e); });
  tell(on ? 'Modo leve ligado: mais fluido, com menos detalhe.' : 'Modo leve desligado: detalhe máximo.'); }
$('#light').onclick = () => setLight(!S.light);
let tk = 0;
function tick(now) {
  requestAnimationFrame(tick); if (!video) return; const gap = now - tk; if (gap < 1000) pace += (gap - pace) * .03;
  if (S.light && shown && !frozen) { paceT ||= now; if (gap > 1000) paceT = now; if (now - paceT > 4000) { paceT = now; if (pace > 38 && lvl < 3) lvl++; } }
  if (frozen) { if (shown) render(Math.min(.1, (now - tk) / 1000)); } else { capture(); show(performance.now()); } tk = now; }

let notice; const tell = (t, ms = 4500) => { $('#toast').textContent = t; $('#toast').hidden = false; clearTimeout(notice); notice = setTimeout(() => { $('#toast').hidden = true; }, ms); };
const recorder = new Recorder((on, blob, err) => {
  $('#rec').textContent = on ? 'Parar gravação' : 'Gravar vídeo'; $('#rec').classList.toggle('on', on); $('#recBox').hidden = !on; $('#mic').disabled = on; if (on) { $('#recTime').textContent = '00:00'; return; }
  if (!blob) return tell('A gravação falhou' + (err ? ': ' + err : '. Tente de novo.')); if (import.meta.env.DEV) window.lastVideo = blob;
  const a = document.createElement('a'), d = new Date(), z = v => String(v).padStart(2, '0'); a.download = `raio-x-${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}-${z(d.getHours())}h${z(d.getMinutes())}m${z(d.getSeconds())}.${blob.type.includes('mp4') ? 'mp4' : 'webm'}`; a.href = URL.createObjectURL(blob); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  tell((err ? 'A gravação parou antes da hora, mas o que deu certo foi salvo' : 'Vídeo salvo na pasta Downloads') + ` (${(blob.size / 1048576).toFixed(1).replace('.', ',')} MB).`);
});
async function toggleRec() {
  if (recorder.active) return recorder.stop(); if (!shown) return tell('Espere a câmera abrir para gravar.');
  try { await recorder.start($('#mic').checked); } catch (e) { tell(e.name === 'NotAllowedError' ? 'O microfone está bloqueado. Permita o acesso ou desmarque "Com som".' : e.name === 'NotFoundError' ? 'Nenhum microfone encontrado. Desmarque "Com som" para gravar.' : 'Não consegui gravar: ' + e.message); }
}
addEventListener('beforeunload', e => { if (recorder.active) e.preventDefault(); });

function photo() {
  const g = $('#gl'), c = document.createElement('canvas'), d = labels.cv.width / innerWidth, r = g.getBoundingClientRect(); c.width = labels.cv.width; c.height = labels.cv.height; const x = c.getContext('2d');
  render(.016); x.save(); if (S.mirror) { x.translate(c.width, 0); x.scale(-1, 1); } x.drawImage(g, r.left * d, r.top * d, r.width * d, r.height * d); x.restore(); x.drawImage(labels.cv, 0, 0);
  const a = document.createElement('a'); a.download = 'raio-x-' + new Date().toISOString().slice(0, 19).replace(/:/g, '-') + '.png'; a.href = c.toDataURL('image/png'); a.click();
}
document.querySelectorAll('[data-mode]').forEach(b => { b.onclick = () => { S.mode = b.dataset.mode; S.peel = null; S.layers = {}; S.off.head.clear(); S.off.hand.clear(); syncUI(); }; });
document.querySelectorAll('[data-layer]').forEach(b => { b.onclick = () => { const k = b.dataset.layer, on = b.getAttribute('aria-pressed') !== 'true'; S.layers[k] = on; if (on) document.querySelectorAll(`#parts input[data-cat=${k}]`).forEach(i => S.off[i.dataset.where].delete(i.dataset.name)); syncUI(); }; });
document.querySelectorAll('[data-region]').forEach(b => { b.onclick = () => { S.region = b.dataset.region; regionChange(); syncUI(); }; });
function regionChange() { if (!HEAD()) { faceSeen = false; face?.lost(); } if (!HANDS()) hands?.forEach(h => { h.active = false; }); }
function quizChange() { document.body.classList.toggle('quiz', quiz.on); hover = null; document.body.style.cursor = ''; regionChange(); }
function openQuiz() { if (!shown) return tell('Espere a câmera abrir para jogar.'); if (document.body.classList.contains('clean')) clean(false); parts(false); closeCard(); if (frozen) { frozen = false; syncUI(); } quiz.open(S.region); }
$('#quizBtn').onclick = openQuiz;
$('#peel').oninput = e => setPeel(e.target.value / 100); document.querySelectorAll('[data-step]').forEach(b => { b.onclick = () => setPeel(+b.dataset.step); });
/** Toque convertido para a imagem, que encolhe no celular quando há painel aberto. */
const onStage = e => { const r = $('#labels').getBoundingClientRect(); return [(e.clientX - r.left) * innerWidth / r.width, (e.clientY - r.top) * innerHeight / r.height]; };
const setLensR = r => { S.lensR = Math.min(.6, Math.max(.1, r)); $('#lensR').value = S.lensR * 100; };
function toggleLens() { S.lens = !S.lens; if (S.lens) { lens.x = lens.nx = .5; lens.y = lens.ny = .42; lens.nr = 0; if (!localStorage.getItem('raiox-lente')) { tell(TOUCH ? 'Arraste a lente com o dedo. Use dois dedos para mudar o tamanho.' : 'Arraste a lente com o mouse. Use a rodinha para mudar o tamanho.', 6000); try { localStorage.setItem('raiox-lente', '1'); } catch { /* navegação privada */ } } } syncUI(); }
$('#lensBtn').onclick = toggleLens; $('#lensR').oninput = e => { setLensR(e.target.value / 100); save(); };
const fingers = new Map(); let grab = null, lensMoved = false; // dedos (ou mouse) sobre a imagem
const onImage = e => S.lens && !quiz.on && (e.target.closest?.('#stage') || e.target === document.body || e.target === document.documentElement);
const pinch = () => { const [a, b] = [...fingers.values()]; return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, d: Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])) }; };
const take = () => { // guarda a diferença entre o dedo e o centro, para a lente não pular
  const p = fingers.size > 1 ? pinch() : { x: [...fingers.values()][0][0], y: [...fingers.values()][0][1] }; grab = { dx: lens.x * innerWidth - p.x, dy: lens.y * innerHeight - p.y, sx: p.x, sy: p.y, d: p.d, r: S.lensR };
};
addEventListener('pointerdown', e => {
  if (e.isPrimary) { fingers.clear(); lensMoved = false; } if (!onImage(e) || e.button > 0) return; const [x, y] = onStage(e), l = lensPx();
  if (!fingers.size && !labels.hit(x, y) && Math.hypot(x - l.x, y - l.y) > l.r + 14) { lens.x = x / innerWidth; lens.y = y / innerHeight; lensMoved = true; }
  if (fingers.size < 2) { fingers.set(e.pointerId, [x, y]); take(); }
});
addEventListener('pointermove', e => {
  if (!fingers.has(e.pointerId)) return; fingers.set(e.pointerId, onStage(e)); const two = fingers.size > 1, p = two ? pinch() : { x: fingers.get(e.pointerId)[0], y: fingers.get(e.pointerId)[1] };
  if (!lensMoved && !two && Math.hypot(p.x - grab.sx, p.y - grab.sy) < 6) return; lensMoved = true; document.body.classList.add('lensing');
  if (two) setLensR(grab.r * p.d / grab.d); lens.x = Math.min(1, Math.max(0, (p.x + grab.dx) / innerWidth)); lens.y = Math.min(1, Math.max(0, (p.y + grab.dy) / innerHeight));
});
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if (!fingers.delete(e.pointerId)) return; if (fingers.size) take(); else { document.body.classList.remove('lensing'); save(); } });
let wheelT; addEventListener('wheel', e => { if (!onImage(e)) return; setLensR(S.lensR * Math.exp(-e.deltaY * .0012)); clearTimeout(wheelT); wheelT = setTimeout(save, 400); }, { passive: true });
const parts = open => { $('#parts').hidden = !open; $('#partsBtn').setAttribute('aria-expanded', open); };
$('#partsBtn').onclick = () => parts($('#parts').hidden); $('#partsClose').onclick = () => { parts(false); $('#partsBtn').focus(); };
$('#partsAll').onclick = () => { S.off.head.clear(); S.off.hand.clear(); for (const k of Object.keys(LAYERS)) S.layers[k] = true; syncUI(); };
$('#partsReset').onclick = () => { S.off.head.clear(); S.off.hand.clear(); S.layers = {}; syncUI(); };
const clean = on => {
  document.body.classList.toggle('clean', on); if (on) parts(false); $('#show').hidden = !on; if (on) tell(TOUCH ? 'Interface oculta. Toque na tela e em "Mostrar interface" para voltar.' : 'Interface oculta. Aperte H para voltar.', 3500); else $('#toast').hidden = true; document.activeElement?.blur();
};
addEventListener('click', e => { // clique no nome ou no ponto da peça
  if (lensMoved) { lensMoved = false; return; } if (quiz.on || !e.target.isConnected || e.target.closest('#bar,#parts,#card,button')) return; const h = labels?.hit(...onStage(e)); if (!h) return closeCard(); const hand = h.k[0] === 'h';
  openCard(h.n, hand ? 'hand' : 'head', h.g, h.k, hand && !hidden.hand.includes(h.n) && h.n !== 'Ossos do carpo' ? h.hid : undefined);
});
$('#cardClose').onclick = closeCard;
$('#rec').onclick = $('#recStop').onclick = toggleRec;
$('#hide').onclick = () => clean(true); $('#show').onclick = () => clean(false);
$('#names').onclick = () => { S.labels = (S.labels + 2) % 3; syncUI(); }; $('#power').oninput = e => { S.power = +e.target.value; };
$('#mirror').onclick = () => { S.mirror = !S.mirror; labels.st.clear(); syncUI(); }; $('#photo').onclick = photo; $('#calib').onclick = () => face.recalibrate(); $('#freeze').onclick = () => { frozen = !frozen; syncUI(); };
$('#cam').onchange = e => start(e.target.value).catch(console.error); $('#retry').onclick = () => location.reload();
$('#full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
$('#more').onclick = () => { const o = $('#bar').classList.toggle('open'); $('#more').setAttribute('aria-expanded', o); $('#more').textContent = o ? 'Menos' : 'Mais'; };
if (!document.documentElement.requestFullscreen) $('#full').hidden = true;
let idle; const awake = e => { hover = quiz.on || e.target.closest?.('#bar,#parts,#card') ? null : labels?.hit(...onStage(e))?.k ?? null; document.body.style.cursor = hover ? 'pointer' : onImage(e) ? (fingers.size ? 'grabbing' : 'grab') : ''; document.body.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => { if ((TOUCH || !document.querySelector('#bar:hover')) && !$('#bar').classList.contains('open') && $('#parts').hidden && !quiz.on) document.body.classList.add('idle'); }, 4000); };
addEventListener('pointermove', awake); addEventListener('pointerdown', awake);
addEventListener('keydown', e => { if (e.ctrlKey || e.altKey || e.metaKey || /^(SELECT|TEXTAREA)$/.test(e.target.tagName)) return; if (quiz.press(e)) return; const kk = e.key.toLowerCase(); if (kk === 'q') return openQuiz(); if (kk === 'l') return toggleLens(); if (kk === 'h') return clean(!document.body.classList.contains('clean')); if (kk === 'g') { if (!e.repeat) toggleRec(); return; } if (kk === 'p') { if (document.body.classList.contains('clean')) clean(false); return parts($('#parts').hidden); } if (e.key === 'Escape') return sel ? closeCard() : parts(false); if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { if (e.target.id === 'peel' || e.target.type === 'range') return; e.preventDefault(); return setPeel((S.peel ?? $('#peel').value / 100) + (e.key === 'ArrowRight' ? .05 : -.05)); } const k = { 1: 'raiox', 2: 'ossos', 3: 'musculos', 4: 'cerebro' }[e.key]; if (k) document.querySelector(`[data-mode=${k}]`).click(); else if (kk === 'n') $('#names').click(); else if (kk === 'f') $('#full').click(); });
// tela sempre acesa enquanto o app está aberto
const stayOn = () => { if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').catch(() => {}); }; document.addEventListener('visibilitychange', stayOn); stayOn();
/** Na web, guarda o app no aparelho para instalar e usar sem internet. */
async function offline() {
  if (import.meta.env.DEV || !('serviceWorker' in navigator) || (/^(localhost|127\.)/.test(location.hostname) && !location.search.includes('sw'))) return;
  await navigator.serviceWorker.register('./sw.js'); const r = await navigator.serviceWorker.ready;
  r.active.postMessage({ keep: ['./', './manifest.webmanifest', ...performance.getEntriesByType('resource').map(e => e.name).filter(n => n.includes('/assets/'))] });
}
syncUI(); if (import.meta.env.DEV) window.app = { S, lens, lensPx, layout, setPeel, get peelNow() { return peelNow; }, quiz, recorder, FICHAS, hidden: () => hidden, W, get lat() { return [latency, interval]; }, buf, get f() { return f; }, STAT, syncUI, render, onFace, get face() { return face; }, get hands() { return hands; }, get view() { return view; }, get labels() { return labels; }, get fps() { return fps; }, queue };
load().then(() => start())
  .then(() => { requestAnimationFrame(tick); view.warm().catch(console.warn); offline().catch(console.warn); }).catch(e => { console.error(e); if ($('#retry').hidden) msg('Algo falhou ao iniciar: ' + e.message, true); });
