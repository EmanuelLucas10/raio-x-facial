# Raio-X Facial

Dê dois cliques em `Iniciar Raio-X.bat` e permita a webcam. É preciso ter o Node.js instalado (já está neste computador).

- **Modos:** Raio-X, Ossos, Músculos, Cérebro (teclas 1 a 4). `N` alterna os nomes, `F` tela cheia.
- **Região:** Cabeça, Mãos ou Os dois.
- **Escolher partes** (tecla `P`): liga e desliga cada osso, músculo e demais estruturas.
- **Ocultar interface** (tecla `H`): deixa só a imagem; `H` de novo traz de volta.
- **Camadas** (setas `←` e `→`): o controle deslizante retira aos poucos a pele, os músculos e os ossos, até o cérebro.
- **Lente** (tecla `L`): a anatomia só aparece dentro de um círculo. Arraste para mover; rodinha do mouse ou dois dedos mudam o tamanho.
- **Quiz** (tecla `Q`): uma parte acende em você e você escolhe o nome. Níveis: Fácil (10 perguntas), Médio (20), Difícil (40, com nomes específicos) e Completo (todas as partes do que você escolheu, até 136). **Misturar tudo** junta todas as regiões e assuntos. Responda com o mouse ou com `1` a `4`; `Enter` avança e `Esc` sai.
- **Modo leve** (em **Mais**): deixa o app mais fluido em celulares e computadores simples, com menos detalhe. A escolha fica salva no aparelho.
- **Gravar vídeo** (tecla `G`): salva em Downloads a imagem com ossos e nomes, sem os botões. Marque "Com som" para usar o microfone.
- **Clique em um nome** (ou no `i` do painel de partes) para abrir a ficha. `Esc` fecha.
- **Passe o mouse em um nome** para destacar a estrutura.
- **Recalibrar:** olhe de frente, com a boca fechada, para ajustar o formato ao seu rosto.

É uma visualização: um modelo anatômico real ajustado ao seu rosto e às suas mãos. Não é um exame e não mostra os seus próprios ossos.

## Desenvolvimento
`npm run dev` abre a versão de edição; `npm run build` gera `dist/`, usada pelo `.bat`.
`tools/build-models.mjs` gera `public/models` a partir dos STL do BodyParts3D.

## Créditos

Criado por **Emanuel Lucas Lima Xavier Pereira**.

BodyParts3D, © The Database Center for Life Science, CC Attribution-Share Alike 2.1 Japan. Malhas simplificadas e ajustadas; os arquivos em `public/models` seguem a mesma licença.
Rastreamento: MediaPipe (Google, Apache 2.0). Renderização: three.js (MIT).
