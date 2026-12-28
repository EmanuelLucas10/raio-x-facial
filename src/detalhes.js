// Nomes específicos das peças que o app mostra agrupadas, usados no quiz difícil e completo.
// [códigos do BodyParts3D, nome, o que é, para que serve, curiosidade]
const D = [
  // músculos da cabeça
  ['FMA46782 FMA46783', 'Orbicular do olho (parte orbital)', 'O anel externo do músculo em volta do olho, sobre a borda da órbita.', 'Fecha os olhos com força.', 'É ele que forma as ruguinhas ao lado dos olhos num sorriso sincero.'],
  ['FMA46785 FMA46786', 'Orbicular do olho (parte palpebral)', 'A parte do músculo que fica dentro das pálpebras.', 'Fecha os olhos com suavidade, como ao piscar.', 'Trabalha o dia todo: piscamos muitas vezes por minuto sem perceber.'],
  // no arquivo original os códigos das duas partes do masseter estão trocados: a peça de fora, maior e mais à frente, é a superficial
  ['FMA49004 FMA49005', 'Masseter (parte superficial)', 'A camada de fora do masseter, a maior delas.', 'Fecha a boca com força e leva a mandíbula um pouco para a frente.', 'Você a sente endurecer na bochecha ao apertar os dentes.'],
  ['FMA49001 FMA49002', 'Masseter (parte profunda)', 'A camada de dentro do masseter, perto da articulação da mandíbula.', 'Fecha a boca e ajuda a puxar a mandíbula para trás.', 'Suas fibras descem quase na vertical, enquanto as da superfície são inclinadas.'],
  ['FMA49012 FMA49013', 'Pterigóideo medial', 'Músculo da mastigação do lado de dentro da mandíbula.', 'Fecha a boca e ajuda a mover a mandíbula para os lados.', 'Forma com o masseter uma espécie de alça que abraça o ângulo da mandíbula.'],
  ['FMA49022 FMA49023', 'Pterigóideo lateral (cabeça inferior)', 'A porção maior e mais baixa do pterigóideo lateral.', 'Leva a mandíbula para a frente e ajuda a abrir a boca.', 'Quando só um lado age, o queixo vai para o lado oposto.'],
  ['FMA49024 FMA49025', 'Pterigóideo lateral (cabeça superior)', 'A porção menor e mais alta do pterigóideo lateral, junto à articulação da mandíbula.', 'Ajuda a estabilizar a articulação quando a boca se fecha.', 'Parte de suas fibras costuma chegar ao disco da articulação da mandíbula.'],
  // cérebro
  ['BP49 BP50', 'Lóbulo parietal superior e pré-cúneo', 'A parte de cima do lobo parietal e a sua face interna.', 'Participa da noção de espaço e da posição do próprio corpo.', 'O pré-cúneo fica escondido entre os dois hemisférios.'],
  ['BP51', 'Giros orbitais e giro reto', 'A face de baixo do lobo frontal, logo acima das órbitas.', 'Participa das decisões, das emoções e da avaliação de recompensas.', 'O nome vem da posição: eles se apoiam sobre o teto das órbitas.'],
  ['FMA62045', 'Quiasma óptico', 'O ponto em que os dois nervos ópticos se encontram.', 'Cruza parte das fibras da visão para o outro lado do cérebro.', 'O nome vem da letra grega qui, que tem a forma de um X.'],
  ['FMA62394', 'Pedúnculo do mesencéfalo', 'As colunas de fibras na frente do mesencéfalo.', 'Leva comandos de movimento do cérebro para baixo.', 'Também é chamado de pedúnculo cerebral.'],
  ['FMA72653 FMA72654', 'Giro frontal superior', 'A dobra mais alta do lobo frontal, ao lado da linha do meio.', 'Participa do planejamento e da memória de trabalho.', 'Continua pela face interna do hemisfério.'],
  ['FMA72655 FMA72656', 'Giro frontal médio', 'A dobra do meio do lobo frontal.', 'Participa da atenção e do planejamento.', 'Fica entre os giros frontais superior e inferior.'],
  ['FMA72661 FMA72662', 'Giro pré-central', 'A última dobra do lobo frontal, na frente do sulco central.', 'Comanda os movimentos voluntários.', 'Mãos e rosto ocupam nele uma área enorme, por causa dos movimentos finos.'],
  ['FMA72665 FMA72666', 'Giro pós-central', 'A primeira dobra do lobo parietal, atrás do sulco central.', 'Recebe as sensações de toque do corpo.', 'Lábios e dedos ocupam nele áreas grandes, porque são muito sensíveis.'],
  ['FMA72667 FMA72668', 'Giro supramarginal', 'Dobra do lobo parietal, no fim do sulco lateral.', 'Participa da linguagem e da percepção do toque.', 'Junto com o giro angular, forma o lóbulo parietal inferior.'],
  ['FMA72669 FMA72670', 'Giro angular', 'Dobra do lobo parietal, atrás do giro supramarginal.', 'Participa da leitura, dos números e da linguagem.', 'Fica no encontro dos lobos parietal, temporal e occipital.'],
  ['FMA72800 FMA72801 FMA72804 FMA72805', 'Giro temporal superior', 'A dobra de cima do lobo temporal.', 'Participa da audição e da compreensão da fala.', 'A área de Wernicke, ligada à compreensão da linguagem, costuma ficar na sua parte de trás.'],
  ['FMA72685 FMA72686', 'Giro temporal médio', 'A dobra do meio do lobo temporal.', 'Participa do significado das palavras.', 'Fica mais ou menos na altura da orelha.'],
  ['FMA72687 FMA72688', 'Giro temporal inferior', 'A dobra de baixo na face lateral do lobo temporal.', 'Participa do reconhecimento de objetos pela visão.', 'Continua por baixo do cérebro.'],
  ['FMA72689 FMA72690', 'Giro fusiforme', 'Dobra comprida na face de baixo do lobo temporal.', 'Participa do reconhecimento de rostos.', 'O nome quer dizer "em forma de fuso", mais largo no meio.'],
  ['FMA72705 FMA72706', 'Giro para-hipocampal', 'Dobra na face interna e de baixo do lobo temporal.', 'Participa da memória e do reconhecimento de lugares.', 'Envolve o hipocampo, estrutura importante para formar memórias.'],
  // músculos da mão
  ['FMA46110', 'Flexor curto do polegar (cabeça profunda)', 'A parte de dentro do flexor curto do polegar.', 'Ajuda a dobrar a base do polegar.', 'Varia de pessoa para pessoa e às vezes é bem pequena.'],
  ['FMA65198', 'Flexor curto do polegar (cabeça superficial)', 'A parte de fora do flexor curto do polegar.', 'Dobra a base do polegar.', 'Faz parte da região carnuda na base do polegar, a eminência tenar.'],
  ['FMA46121', 'Adutor do polegar (cabeça oblíqua)', 'A parte inclinada do adutor, que vem do punho.', 'Aproxima o polegar da palma.', 'É muito usada na pinça, como ao segurar uma chave.'],
  ['FMA46123', 'Adutor do polegar (cabeça transversa)', 'A parte em leque do adutor, que vem do terceiro metacarpo.', 'Aproxima o polegar da palma.', 'Suas fibras atravessam a palma quase na horizontal.'],
];
const DEDO = ['polegar', 'indicador', 'dedo médio', 'dedo anelar', 'dedo mínimo'];
['FMA24464', 'FMA24466', 'FMA24468', 'FMA24470', 'FMA24472'].forEach((id, i) => D.push([id, `${i + 1}º metacarpo (${DEDO[i].replace('dedo ', '')})`]));
['FMA24450', 'FMA24451', 'FMA24452', 'FMA24453', 'FMA24454'].forEach((id, i) => D.push([id, 'Falange proximal do ' + DEDO[i]]));
['FMA24455', 'FMA24456', 'FMA24457', 'FMA24458'].forEach((id, i) => D.push([id, 'Falange média do ' + DEDO[i + 1]]));
['FMA24459', 'FMA24460', 'FMA24461', 'FMA24462', 'FMA24463'].forEach((id, i) => D.push([id, 'Falange distal do ' + DEDO[i]]));
const NOME = new Map(D.flatMap(d => d[0].split(' ').map(id => [id, d[1]])));
/** Põe em cada peça o nome específico (d), quando houver. */
export function detail(man) { for (const p of [...man.parts, ...man.hand.parts]) { const d = NOME.get(p.id); if (d) p.d = d; } }

/** Partes que não são peças separadas: regiões do dente e do olho. zone é o número usado na pintura. */
export const ZONAS = [
  { n: 'Coroa (esmalte)', g: 'tooth', set: 'dente', zone: 1 }, { n: 'Raiz (cemento)', g: 'tooth', set: 'dente', zone: 2 }, { n: 'Polpa e canais', g: 'tooth', set: 'dente', zone: 3 }, { n: 'Colo do dente', g: 'tooth', set: 'dente', zone: 4 },
  { n: 'Íris', g: 'eye', set: 'olho', zone: 5 }, { n: 'Pupila', g: 'eye', set: 'olho', zone: 6 }, { n: 'Esclera (branco do olho)', g: 'eye', set: 'olho', zone: 7 },
];
/** Pontos (cm) onde o nome de cada região aparece. */
export function anchors(man, zone) {
  if (zone > 4) return man.eyes.map(({ c, r }) => { const s = Math.sign(c[0]), k = zone === 5 ? .34 : zone === 6 ? 0 : .72; return { a: [c[0] + s * k * r, c[1], c[2] + r * .92 * Math.sqrt(1 - k * k)], g: 'eye', jaw: 0, i: -1 }; });
  const y = { 1: -.95, 2: .6, 3: 0, 4: -.39 }[zone]; return man.parts.filter(p => p.name === 'Canino superior').map(p => ({ a: [p.c[0], p.c[1] + y, p.c[2]], g: 'tooth', jaw: 0, i: -1 }));
}
export const FICHAS_EXTRA = {
  ...Object.fromEntries(D.filter(d => d[2]).map(d => [d[1], d.slice(2)])),
  'Coroa (esmalte)': ['A parte do dente que aparece na boca, coberta de esmalte.', 'Corta, rasga e tritura os alimentos.', 'O esmalte é o tecido mais duro do corpo, mas não se refaz depois de perdido.'],
  'Raiz (cemento)': ['A parte do dente presa dentro do osso, coberta de cemento.', 'Ancora o dente no osso.', 'Entre a raiz e o osso há um ligamento fino que amortece a mordida.'],
  'Polpa e canais': ['O miolo vivo do dente, com nervos e vasos. No modelo, a forma foi calculada a partir da espessura de cada dente.', 'Nutre o dente e percebe dor e temperatura.', 'É a parte tratada no "tratamento de canal".'],
  'Colo do dente': ['A linha onde o esmalte da coroa encontra o cemento da raiz.', 'Marca a passagem da coroa para a raiz, perto da gengiva.', 'Quando a gengiva se retrai, essa região fica exposta e pode doer com o frio.'],
  'Íris': ['A parte colorida do olho.', 'Abre e fecha a pupila para controlar a entrada de luz.', 'Seu desenho é tão próprio de cada pessoa que serve para identificação.'],
  'Pupila': ['A abertura no centro da íris.', 'Deixa a luz entrar no olho.', 'Parece preta porque quase toda a luz que entra é absorvida lá dentro.'],
  'Esclera (branco do olho)': ['A camada branca e resistente que envolve o olho.', 'Protege o olho e mantém a sua forma.', 'Os músculos que movem o olho se prendem nela.'],
};
