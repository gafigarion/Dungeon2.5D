/**
 * Dados do mapa da Etapa 1 — "Cripta do Portal".
 *
 * Mapa lógico 25x19. Cada caractere das linhas é interpretado por MAP_LEGEND.
 * O mapa é formado por quatro ambientes conectados por corredores:
 * - Salão de Entrada (sudoeste): início do herói;
 * - Câmara do Portal (noroeste): portal antigo e selo de saída (reservado);
 * - Salão Principal (centro): mesa comprida, pilares e suprimentos;
 * - Sala da Grade (nordeste): grade de ferro decorativa;
 * - Cripta (sudeste): pilares e ossadas.
 *
 * Coordenadas são base 0 (x = coluna, y = linha). O HUD exibe +1 ao jogador.
 */

export const DUNGEON_ONE = Object.freeze({
  id: 'cripta-do-portal',
  name: 'Cripta do Portal',
  cols: 25,
  rows: 19,
  heroStart: Object.freeze({ x: 4, y: 15, facing: 'se' }),
  layout: Object.freeze([
    '#########################', // 0
    '#########################', // 1
    '#########################', // 2
    '#########################', // 3
    '#################.%...###', // 4
    '###P############G....~###', // 5
    '##.S..,##########..b..###', // 6
    '##..%..#......,.......###', // 7
    '##..............#########', // 8
    '##~..b.#,.......#########', // 9
    '########........#########', // 10
    '########.....%...########', // 11
    '########.#######...b..r##', // 12
    '##,.,....########......##', // 13
    '##......#########..%...##', // 14
    '##....%.#########......##', // 15
    '##.~...b#########~,r..b##', // 16
    '#########################', // 17
    '#########################', // 18
  ]),
  objects: Object.freeze([
    // Salão de Entrada
    Object.freeze({ type: 'barrel', x: 2, y: 14 }),
    Object.freeze({ type: 'crate', x: 7, y: 15 }),
    // Câmara do Portal
    Object.freeze({ type: 'barrel', x: 2, y: 8 }),
    Object.freeze({ type: 'crate', x: 5, y: 6 }),
    // Salão Principal
    Object.freeze({ type: 'pillar', x: 8, y: 7 }),
    Object.freeze({ type: 'pillar', x: 15, y: 8 }),
    Object.freeze({ type: 'table', x: 10, y: 8 }),
    Object.freeze({ type: 'barrel', x: 15, y: 9 }),
    Object.freeze({ type: 'crate', x: 15, y: 10 }),
    // Sala da Grade
    Object.freeze({ type: 'barrel', x: 17, y: 4 }),
    Object.freeze({ type: 'crate', x: 20, y: 5 }),
    Object.freeze({ type: 'barrel', x: 21, y: 6 }),
    // Cripta
    Object.freeze({ type: 'pillar', x: 18, y: 13 }),
    Object.freeze({ type: 'pillar', x: 21, y: 13 }),
    Object.freeze({ type: 'pillar', x: 18, y: 15 }),
    Object.freeze({ type: 'pillar_broken', x: 21, y: 15 }),
    Object.freeze({ type: 'crate', x: 22, y: 14 }),
  ]),
  /**
   * Tochas presas em paredes. O lado (esquerdo/direito) é resolvido pela
   * DungeonMap conforme o piso vizinho visível; `side` é opcional.
   */
  torches: Object.freeze([
    // Salão de Entrada
    Object.freeze({ x: 3, y: 12 }),
    Object.freeze({ x: 6, y: 12 }),
    Object.freeze({ x: 1, y: 15 }),
    // Câmara do Portal
    Object.freeze({ x: 2, y: 5 }),
    Object.freeze({ x: 6, y: 5 }),
    Object.freeze({ x: 1, y: 7 }),
    Object.freeze({ x: 7, y: 7 }),
    // Salão Principal
    Object.freeze({ x: 9, y: 6 }),
    Object.freeze({ x: 14, y: 6 }),
    Object.freeze({ x: 7, y: 10 }),
    Object.freeze({ x: 16, y: 10 }),
    // Sala da Grade
    Object.freeze({ x: 16, y: 4 }),
    Object.freeze({ x: 16, y: 6 }),
    Object.freeze({ x: 20, y: 3 }),
    // Cripta
    Object.freeze({ x: 18, y: 11 }),
    Object.freeze({ x: 22, y: 11 }),
    Object.freeze({ x: 16, y: 14 }),
    Object.freeze({ x: 16, y: 16 }),
  ]),
  /**
   * Inimigos da Etapa 2. O esqueleto guarda a Cripta (sudeste) e patrulha
   * entre os pontos informados; `facing` é a direção inicial do campo de visão.
   */
  enemies: Object.freeze([
    Object.freeze({
      type: 'skeleton',
      x: 20,
      y: 14,
      facing: 'nw',
      patrol: Object.freeze([
        Object.freeze({ x: 20, y: 15 }),
        Object.freeze({ x: 17, y: 14 }),
        Object.freeze({ x: 20, y: 12 }),
        Object.freeze({ x: 22, y: 13 }),
      ]),
    }),
  ]),
});
