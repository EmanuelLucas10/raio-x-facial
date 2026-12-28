// Controle de camadas: 0 pele, 1 músculos, 2 ossos, 3 cérebro. Entre dois pontos, a camada
// de fora é retirada de cima para baixo (na mão, da ponta dos dedos ao punho ou ao ombro).
export const STEPS = ['Pele', 'Músculos', 'Ossos', 'Cérebro'];
const FAR = 1e3, PAD = .9; // PAD: folga da borda irregular (cm)
// alturas do modelo (cm) percorridas em cada etapa
const HEAD = [[14.4, -9.6], [11.6, -8.2], [14.4, -8.4]], HAND = [[15.5, 0], [12.3, 0]], ARM = [[15.5, -54.5], [14.5, -54.5]]; // com o braço à vista, vai até o ombro
const at = ([a, b], t) => (t <= 0 ? FAR : t >= 1 ? -FAR : a + PAD + (b - a - 2 * PAD) * t);
/** Corte [de, até]: só aparece o que está entre as duas alturas; null = peça inteira. */
const cut = (lo, hi) => (lo === FAR || hi === -FAR ? undefined : lo === -FAR && hi === FAR ? null : [lo, hi]);
/** p: 0 a 3; on(camada): se a pessoa deixou a camada ligada. */
export function peel(p, on, power = 1, arm = false) {
  const [a, b, c] = [0, 1, 2].map(i => Math.min(1, Math.max(0, p - i))), A = at(HEAD[0], a), B = at(HEAD[1], b), C = at(HEAD[2], c), H = arm ? ARM : HAND, hA = at(H[0], a), hB = at(H[1], b), L = {}, ghost = {};
  const put = (o, g, m, gain, k) => { if (k !== undefined) o[g] = [m, gain, k]; };
  if (on('muscle')) { put(L, 'muscle', 's', 1, cut(A, B)); put(L, 'handMuscle', 's', 1, cut(hA, hB)); }
  if (on('bone')) { put(L, 'bone', 's', 1, cut(A, C)); put(L, 'handBone', 's', 1, cut(hA, FAR)); put(ghost, 'bone', 'x', .5 * power, cut(C, FAR)); }
  if (on('tooth')) { put(L, 'tooth', 's', 1, cut(A, C)); put(ghost, 'tooth', 'x', .6 * power, cut(C, FAR)); }
  if (on('brain') && c > 0) L.brain = ['s', 1, null];
  if (on('eye')) { const g = Math.min(1, Math.max(0, (2.5 + PAD - A) / 1.2)); if (g > 0) L.eye = ['s', g]; }
  if (on('skin')) put(ghost, 'skin', 'x', .8 * power, cut(C, FAR));
  return { L, ghost, mask: cut(A, FAR), dark: .82 - .22 * c, dim: 1 - .14 * c,
    /** O ponto (cm, na posição original do modelo) está visível nesta camada? */
    seen: (g, y) => { const k = (L[g] ?? [])[2]; return k === undefined ? !!L[g] : !k || (y > k[0] && y < k[1]); } };
}
