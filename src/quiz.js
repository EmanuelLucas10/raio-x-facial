// Modo quiz: acende uma parte na própria pessoa e pergunta o nome.
import { FICHAS as GERAIS } from './fichas.js';
import { FICHAS_EXTRA, ZONAS, anchors } from './detalhes.js';
const ficha = q => FICHAS_EXTRA[q.n] ?? GERAIS[q.n] ?? GERAIS[q.base];
const SOLID = { bone: ['s', 1], tooth: ['s', 1], eye: ['s', 1], handBone: ['s', 1] };
/** Visões usadas nas perguntas: `x` = translúcida, para o que fica escondido. */
const VIEWS = {
  osso: { L: SOLID, dark: .82, dim: 1 },
  ossoX: { L: { bone: ['x', .5], tooth: ['x', .4], handBone: ['x', 1] }, dark: .6, dim: .86 },
  musculo: { L: { ...SOLID, muscle: ['s', 1], handMuscle: ['s', 1] }, dark: .82, dim: 1 },
  musculoX: { L: { bone: ['x', .4], tooth: ['x', .3], muscle: ['x', .5], handBone: ['x', .9], handMuscle: ['x', 1.2] }, dark: .6, dim: .86 },
  cerebro: { L: { bone: ['x', .4], brain: ['s', 1], eye: ['s', 1], skin: ['x', .6] }, dark: .6, dim: .86 },
  dente: { L: { bone: ['x', .3], tooth: ['s', 1] }, dark: .7, dim: .86 },
  denteX: { L: { bone: ['x', .25], tooth: ['x', .55] }, dark: .7, dim: .86 },
  pele: { L: { bone: ['x', .3], skin: ['x', .9] }, dark: .5, dim: .86 },
  cerebroX: { L: { bone: ['x', .35], brain: ['x', .5], skin: ['x', .5] }, dark: .6, dim: .86 },
};
const VIEW = { bone: 'osso', tooth: 'dente', eye: 'osso', skin: 'pele', muscle: 'musculo', brain: 'cerebro', handBone: 'osso', handMuscle: 'musculoX' };
const DEEP = new Set(['Osso occipital', 'Osso esfenoide', 'Osso etmoide', 'Osso palatino', 'Osso lacrimal', 'Vômer', 'Concha nasal inferior', 'Pterigóideo', 'Levantador do ângulo da boca', 'Mesencéfalo', 'Bulbo (tronco encefálico)', 'Ponte (tronco encefálico)', 'Giro do cíngulo', 'Nervo óptico', 'Cerebelo', 'Lobo occipital', 'Lobo parietal', 'Abaixador do septo nasal', 'Corrugador do supercílio', 'Bucinador', 'Primeiro molar superior', 'Primeiro molar inferior', 'Segundo molar superior', 'Segundo molar inferior', 'Primeiro pré-molar superior', 'Primeiro pré-molar inferior', 'Segundo pré-molar superior', 'Segundo pré-molar inferior', 'Polpa e canais', 'Masseter (parte profunda)', 'Giros orbitais e giro reto', 'Giro pré-central', 'Giro temporal superior', 'Giro temporal médio', 'Giro temporal inferior', 'Giro fusiforme', 'Giro para-hipocampal']);
const EASY = new Set(['Osso frontal', 'Osso parietal', 'Osso temporal', 'Mandíbula', 'Maxila', 'Zigomático (maçã do rosto)', 'Osso nasal', 'Cartilagem nasal', 'Incisivo central superior', 'Incisivo central inferior', 'Canino superior', 'Canino inferior', 'Primeiro molar superior', 'Primeiro molar inferior', 'Músculo frontal', 'Temporal (músculo)', 'Masseter', 'Orbicular do olho', 'Orbicular da boca', 'Zigomático maior', 'Bucinador', 'Mentual', 'Lobo frontal', 'Lobo parietal', 'Lobo temporal', 'Lobo occipital', 'Cerebelo', 'Metacarpo', 'Falange proximal', 'Falange média', 'Falange distal']);
const SKIP = new Set(['Ínsula']); // a divisão do modelo não corresponde bem à anatomia real
const GROUP = { bone: ['bone', 'handBone'], tooth: ['tooth'], muscle: ['muscle', 'handMuscle'], brain: ['brain'] };
const KIND = { dente: 'esta parte do dente', olho: 'esta parte do olho', skin: 'esta parte da cabeça', bone: 'este osso', tooth: 'este dente', muscle: 'este músculo', brain: 'esta parte do cérebro', handBone: 'este osso', handMuscle: 'este músculo' };
const TITLES = { region: [['cabeca', 'Cabeça'], ['maos', 'Mãos'], ['ambos', 'Os dois']], cat: [['tudo', 'Tudo'], ['bone', 'Ossos'], ['tooth', 'Dentes'], ['muscle', 'Músculos'], ['brain', 'Cérebro']], level: [['facil', 'Fácil'], ['medio', 'Médio'], ['dificil', 'Difícil'], ['completo', 'Completo']] };
// quantas perguntas tem cada nível e o que entra nele
const ROUND = { facil: 10, medio: 20, dificil: 40, completo: Infinity };
const ABOUT = { facil: 'As partes mais conhecidas.', medio: 'Todas as partes pelo nome geral.', dificil: 'Também nomes específicos, como cada giro do cérebro e a falange de cada dedo.', completo: 'Todas as partes do que você escolheu, uma vez cada.' };
// partes sem outras do mesmo tipo: alternativas escolhidas à mão
const OTHERS = { Orelha: ['Osso temporal', 'Masseter', 'Mandíbula'], Pele: ['Músculo frontal', 'Osso frontal', 'Temporoparietal'], olho: ['Nervo óptico'] };
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const el = (t, p = {}, ...c) => { const e = Object.assign(document.createElement(t), p); e.append(...c); return e; };

export class Quiz {
  constructor(root, onChange) {
    this.root = root; this.change = onChange; this.phase = null; this.item = null; this.items = []; this.cfg = { region: 'ambos', cat: 'tudo', level: 'facil' }; this.best = {};
    try { const o = JSON.parse(localStorage.getItem('raiox-quiz') || '{}'); for (const k in TITLES) if (TITLES[k].some(t => t[0] === o.cfg?.[k])) this.cfg[k] = o.cfg[k]; if (o.best && typeof o.best === 'object') this.best = o.best;
      if (!o.v) { if (o.cfg?.level === 'dificil') this.cfg.level = 'medio'; this.best = Object.fromEntries(Object.entries(this.best).map(([k, b]) => [k.replace(/-dificil$/, '-medio'), b])); } // o antigo difícil é o médio de hoje
      } catch { /* sem dados salvos */ }
  }
  setParts(man) {
    const by = new Map(); const add = (q, i) => { const k = q.where + q.n; if (!by.has(k)) by.set(k, { ...q, ids: [] }); by.get(k).ids.push(i); };
    for (const [where, l] of [['head', man.parts], ['hand', man.hand.parts]]) l.forEach((p, i) => { if (!VIEW[p.g] || SKIP.has(p.name)) return; add({ n: p.name, g: p.g, where }, i); if (p.d) add({ n: p.d, base: p.name, g: p.g, where }, i); });
    const teeth = man.parts.flatMap((p, i) => (p.g === 'tooth' ? [i] : []));
    this.items = [...by.values(), ...ZONAS.map(z => ({ ...z, where: 'head', ids: z.g === 'tooth' ? teeth : [], at: anchors(man, z.zone) }))];
  }
  get on() { return !!this.phase; }
  /** O que desenhar agora; null = visão normal do app. */
  view() { return this.item && VIEWS[DEEP.has(this.item.n) || DEEP.has(this.item.base) ? VIEW[this.item.g].replace(/X?$/, 'X') : VIEW[this.item.g]]; }
  get reveal() { return this.phase === 'answer' || this.phase === 'end'; }
  pool(c = this.cfg) { return this.items.filter(q => (c.region === 'ambos' || (c.region === 'maos') === (q.where === 'hand')) && (c.cat === 'tudo' || GROUP[c.cat].includes(q.g)) && (c.level === 'facil' ? EASY.has(q.n) : c.level === 'medio' ? !q.base : true)); }
  key() { return Object.values(this.cfg).join('-'); }
  save() { try { localStorage.setItem('raiox-quiz', JSON.stringify({ v: 2, cfg: this.cfg, best: this.best })); } catch { /* navegação privada */ } }
  open(region) { if (region) this.cfg.region = region; this.phase = 'setup'; this.item = null; this.draw(); }
  close() { this.phase = this.item = null; this.root.hidden = true; this.change(); }
  start() {
    const p = shuffle(this.pool()); if (!p.length) return;
    // a cada dez perguntas, as da mão ficam juntas no fim: varia sem levantar e abaixar o braço toda hora
    this.list = p.slice(0, ROUND[this.cfg.level]).map((q, i) => [q, Math.floor(i / 10) * 2 + (q.where === 'hand')]).sort((a, b) => a[1] - b[1]).map(a => a[0]); this.i = 0; this.score = 0; this.streak = 0; this.top = 0; this.wrong = []; this.cutShort = false; this.ask();
  }
  ask() {
    const q = this.item = this.list[this.i]; this.phase = 'ask'; this.picked = null;
    const lv = this.cfg.level, hard = lv === 'dificil' || lv === 'completo';
    // nunca oferece junto o nome geral e o específico da mesma parte
    const same = this.items.filter(x => x.where === q.where && x.g === q.g && x.set === q.set && x.n !== q.n && x.n !== q.base && x.base !== q.n && (hard || !x.base)), easy = same.filter(x => EASY.has(x.n)), fixed = OTHERS[q.n] ?? OTHERS[q.set] ?? [];
    const near = q.base ? shuffle(same.filter(x => x.base === q.base)).slice(0, 2) : [], rest = shuffle(lv === 'facil' && easy.length >= 5 ? easy : same).filter(x => !near.includes(x)), names = OTHERS[q.n] ?? [...near, ...rest].map(x => x.n).concat(fixed);
    this.options = shuffle([q.n, ...names.slice(0, 3)]); this.draw();
  }
  answer(n) {
    if (this.phase !== 'ask' || !this.options.includes(n)) return; this.phase = 'answer'; this.picked = n;
    if (n === this.item.n) { this.score++; this.streak++; this.top = Math.max(this.top, this.streak); } else { this.streak = 0; this.wrong.push(this.item); } this.draw();
  }
  next() { if (this.phase !== 'answer') return; if (++this.i < this.list.length) this.ask(); else this.end(); }
  /** Encerra antes do fim: conta só o que foi respondido e não vale recorde. */
  stop() { if (this.phase !== 'answer') return; this.list = this.list.slice(0, this.i + 1); this.cutShort = true; this.end(); }
  end() {
    this.phase = 'end'; this.item = null; const k = this.key(), pct = Math.round(this.score / this.list.length * 100), old = this.best[k]; this.record = !this.cutShort && old !== undefined && pct > old; if (!this.cutShort) { this.best[k] = Math.max(old ?? 0, pct); this.save(); } this.draw();
  }
  /** Teclado; devolve true se a tecla foi usada pelo quiz. */
  press(e) {
    if (!this.on) return false; if (e.key === 'Escape') { this.close(); return true; }
    if (this.phase === 'ask' && /^[1-4]$/.test(e.key)) { const n = this.options[e.key - 1]; if (n && !e.repeat) this.answer(n); return true; }
    if (e.key === 'Enter' && e.target.tagName !== 'BUTTON' && !e.repeat) { if (this.phase === 'answer') this.next(); else if (this.phase !== 'ask') this.start(); return true; }
    return !['g', 'f'].includes(e.key.toLowerCase());
  }
  /** Avisa quando a parte perguntada não está na imagem. */
  need(face, hand) { const t = !this.item ? '' : this.item.where === 'hand' ? (hand ? '' : 'Levante a mão para ver a parte acesa.') : face ? '' : 'Fique de frente para a câmera para ver a parte acesa.', d = this.root.querySelector('.need'); if (d && d.textContent !== t) d.textContent = t; }
  draw() {
    const top = t => el('header', {}, el('strong', { textContent: t }), el('button', { textContent: '✕', ariaLabel: 'Sair do quiz', title: 'Esc', onclick: () => this.close() })), out = []; let focus = null;
    const go = t => (focus = el('button', { className: 'go', textContent: t }));
    if (this.phase === 'setup') {
      out.push(top('Quiz de anatomia'), el('p', { textContent: 'Uma parte acende em amarelo no seu corpo. Escolha o nome certo.' }));
      const mix = this.cfg.region === 'ambos' && this.cfg.cat === 'tudo', all = el('button', { className: 'stop', textContent: 'Misturar tudo', title: 'Todas as regiões e todos os assuntos na mesma rodada', ariaPressed: String(mix) }); all.onclick = () => { this.cfg.region = 'ambos'; this.cfg.cat = 'tudo'; this.save(); this.draw(); }; out.push(all);
      for (const [k, t] of [['region', 'Região'], ['cat', 'Assunto'], ['level', 'Nível']]) out.push(el('h3', { textContent: t }), el('div', { className: 'opts', role: 'group', ariaLabel: t }, ...TITLES[k].map(([v, n]) => {
        const b = el('button', { textContent: n, ariaPressed: String(this.cfg[k] === v), disabled: k === 'cat' && !this.pool({ ...this.cfg, cat: v }).length });
        b.onclick = () => { this.cfg[k] = v; if (!this.pool().length) this.cfg.cat = 'tudo'; this.save(); this.draw(); this.root.querySelector(`[data-v=${v}]`)?.focus(); }; b.dataset.v = v; return b; })));
      const n = Math.min(ROUND[this.cfg.level], this.pool().length), b = this.best[this.key()]; out.push(el('small', { textContent: `${ABOUT[this.cfg.level]} ${n} ${n === 1 ? 'pergunta' : 'perguntas'}` + (b === undefined ? '.' : `. Seu recorde: ${b}%.`) })); go('Começar').onclick = () => this.start(); out.push(focus);
    } else if (this.phase === 'ask' || this.phase === 'answer') {
      const done = this.phase === 'answer', ok = this.picked === this.item.n, f = ficha(this.item);
      out.push(top(`Pergunta ${this.i + 1} de ${this.list.length}`), el('div', { className: 'score' }, el('span', { textContent: `Acertos: ${this.score}` }), el('span', { textContent: this.streak > 1 ? `${this.streak} seguidos` : '' })), el('h2', { textContent: `Qual é ${KIND[this.item.set] ?? KIND[this.item.g]}?` }), el('div', { className: 'need', role: 'status' }));
      out.push(el('div', { className: 'answers' }, ...this.options.map((n, i) => { const b = el('button', { disabled: done, className: !done ? '' : n === this.item.n ? 'ok' : n === this.picked ? 'bad' : 'rest' }, el('kbd', { textContent: done && n === this.item.n ? '✓' : done && n === this.picked ? '✕' : i + 1 }), n); b.onclick = () => this.answer(n); return b; })));
      if (done) { out.push(el('div', { className: 'why', role: 'status' }, el('b', { textContent: ok ? 'Certo!' : `Era: ${this.item.n}.` }), el('p', { textContent: f[0] }), el('p', { textContent: f[2] }))); go(this.i + 1 < this.list.length ? 'Próxima' : 'Ver resultado').onclick = () => this.next(); out.push(focus); if (this.list.length > 10 && this.i + 1 < this.list.length) out.push(el('button', { className: 'stop', textContent: 'Terminar agora', onclick: () => this.stop() })); }
    } else if (this.phase === 'end') {
      const n = this.list.length, p = this.score / n; out.push(top('Resultado'), el('div', { className: 'big', textContent: `${this.score} de ${n}` }), el('p', { textContent: (p === 1 ? 'Perfeito, você acertou tudo.' : p >= .7 ? 'Muito bom!' : p >= .4 ? 'Bom começo. Revise as que errou e tente de novo.' : 'Vale revisar as partes abaixo e tentar de novo.') + (this.record ? ' Novo recorde!' : '') + (this.top > 1 ? ` Maior sequência: ${this.top}.` : '') }));
      if (this.wrong.length) { const info = el('div', { className: 'why', hidden: true }); out.push(el('h3', { textContent: 'Para revisar (clique para ver em você)' }), el('div', { className: 'answers' }, ...this.wrong.map(q => { const b = el('button', { textContent: q.n, ariaPressed: 'false' }); b.onclick = () => { this.item = q; this.root.querySelectorAll('.answers button').forEach(x => { x.ariaPressed = String(x === b); }); info.hidden = false; info.replaceChildren(el('p', { textContent: ficha(q)[0] }), el('p', { textContent: ficha(q)[1] })); this.change(); }; return b; })), el('div', { className: 'need', role: 'status' }), info); }
      go('Jogar de novo').onclick = () => this.start(); out.push(el('div', { className: 'two' }, el('button', { textContent: 'Mudar opções', onclick: () => this.open() }), focus));
    }
    this.root.replaceChildren(...out); this.root.hidden = false; this.root.scrollTop = 0; focus?.focus({ preventScroll: true }); this.change();
  }
}
