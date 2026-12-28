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
  id: "cripta-do-portal",
  name: "Cripta do Portal",
  cols: 25,
  rows: 19,
  heroStart: Object.freeze({ x: 4, y: 15, facing: "se" }),
  layout: Object.freeze([
    "#########################", // 0
    "#........................", // 1
    "#........................", // 2
    "#,..........############.", // 3
    "##########..#####.%...##.", // 4
    "###P######..####G....~##.", // 5
    "##.S..,###..#####..b..##.", // 6
    "##..%..#......,.......##.", // 7
    "##..............########.", // 8
    "##~..b.#,.......########.", // 9
    "########........########.", // 10
    "########.....%...#######.", // 11
    "################...b..r..", // 12
    "#,..,...#.......#........", // 13
    "#...ww..#.......#..%.....", // 14
    "#.....%.#.......#........", // 15
    "#..~...b####.####~,r..b..", // 16
    "#.......#................", // 17
    "#........................", // 18
  ]),
  /**
   * Salas e corredores usados pela visão do herói (estilo Stoneshard): cada
   * célula de piso pertence a exatamente uma sala; paredes não pertencem a
   * salas e são exibidas como contorno das salas visíveis.
   *
   * `rects` usa coordenadas base 0 com largura/altura em células
   * (`x..x+w-1`, `y..y+h-1`). Os corredores longos foram divididos em trechos
   * para que a revelação do mapa aconteça aos poucos, sem iluminar o mapa
   * inteiro de uma vez.
   */
  rooms: Object.freeze([
    Object.freeze({
      id: "entrada",
      name: "Salão de Entrada",
      rects: Object.freeze([Object.freeze({ x: 1, y: 13, w: 7, h: 6 })]),
    }),
    Object.freeze({
      id: "camara_portal",
      name: "Câmara do Portal",
      rects: Object.freeze([
        Object.freeze({ x: 2, y: 6, w: 5, h: 4 }),
        Object.freeze({ x: 7, y: 8, w: 1, h: 1 }),
      ]),
    }),
    Object.freeze({
      id: "salao_principal",
      name: "Salão Principal",
      rects: Object.freeze([
        Object.freeze({ x: 8, y: 7, w: 8, h: 5 }),
        Object.freeze({ x: 16, y: 7, w: 1, h: 1 }),
        Object.freeze({ x: 16, y: 11, w: 1, h: 1 }),
      ]),
    }),
    Object.freeze({
      id: "salao_da_grade",
      name: "Sala da Grade",
      rects: Object.freeze([Object.freeze({ x: 17, y: 4, w: 5, h: 4 })]),
    }),
    Object.freeze({
      id: "cripta",
      name: "Cripta",
      rects: Object.freeze([
        Object.freeze({ x: 16, y: 12, w: 9, h: 1 }),
        Object.freeze({ x: 17, y: 13, w: 8, h: 6 }),
      ]),
    }),
    Object.freeze({
      id: "camara_sul",
      name: "Câmara Sul",
      rects: Object.freeze([
        Object.freeze({ x: 9, y: 13, w: 7, h: 3 }),
        Object.freeze({ x: 12, y: 16, w: 1, h: 1 }),
      ]),
    }),
    Object.freeze({
      id: "corredor_sul",
      name: "Corredor Sul",
      rects: Object.freeze([
        Object.freeze({ x: 9, y: 17, w: 8, h: 1 }),
        Object.freeze({ x: 8, y: 18, w: 9, h: 1 }),
      ]),
    }),
    Object.freeze({
      id: "corredor_norte",
      name: "Corredor Norte",
      rects: Object.freeze([
        Object.freeze({ x: 1, y: 1, w: 11, h: 3 }),
        Object.freeze({ x: 10, y: 4, w: 2, h: 3 }),
      ]),
    }),
    Object.freeze({
      id: "corredor_nordeste",
      name: "Corredor Nordeste",
      rects: Object.freeze([Object.freeze({ x: 12, y: 1, w: 13, h: 2 })]),
    }),
    Object.freeze({
      id: "corredor_leste",
      name: "Corredor Leste",
      rects: Object.freeze([Object.freeze({ x: 24, y: 3, w: 1, h: 9 })]),
    }),
  ]),
  objects: Object.freeze([
    // Salão de Entrada
    Object.freeze({ type: "barrel", x: 2, y: 13 }),
    Object.freeze({ type: "crate", x: 7, y: 15 }),
    Object.freeze({ type: "table", x: 3, y: 17 }),
    Object.freeze({ type: "crystals_violet", x: 5, y: 13 }),
    Object.freeze({ type: "glowing_mushrooms", x: 5, y: 14 }),
    // Câmara do Portal
    Object.freeze({ type: "barrel", x: 2, y: 8 }),
    Object.freeze({ type: "keg_rack", x: 3, y: 8 }),
    Object.freeze({ type: "chest_wood", x: 2, y: 6 }),
    Object.freeze({ type: "crate", x: 5, y: 6 }),
    // Salão Principal
    Object.freeze({ type: "pillar", x: 8, y: 7 }),
    Object.freeze({ type: "pillar", x: 15, y: 8 }),
    Object.freeze({ type: "table", x: 10, y: 8 }),
    Object.freeze({ type: "barrel", x: 15, y: 9 }),
    Object.freeze({ type: "minecart_gold", x: 10, y: 9 }),
    Object.freeze({ type: "crate", x: 15, y: 10 }),
    // Sala da Grade
    Object.freeze({ type: "barrel", x: 17, y: 4 }),
    Object.freeze({ type: "crate", x: 20, y: 5 }),
    Object.freeze({ type: "barrel", x: 21, y: 6 }),
    // Cripta
    Object.freeze({ type: "pillar", x: 18, y: 13 }),
    Object.freeze({ type: "pillar", x: 21, y: 13 }),
    Object.freeze({ type: "pillar", x: 18, y: 15 }),
    Object.freeze({ type: "pillar_broken", x: 21, y: 15 }),
    Object.freeze({ type: "stalagmite_large", x: 19, y: 12 }),
    Object.freeze({ type: "crate", x: 22, y: 14 }),
  ]),
  /**
   * Trilhos puramente visuais sobre o piso (não bloqueiam movimento nem
   * clique). As peças 01..15 são escolhidas pelo bitmask de conexões dos
   * vizinhos; o carrinho de mina em (10, 9) fica sobre os trilhos.
   */
  rails: Object.freeze([
    Object.freeze({ x: 8, y: 9 }),
    Object.freeze({ x: 9, y: 9 }),
    Object.freeze({ x: 10, y: 9 }),
    Object.freeze({ x: 11, y: 9 }),
    Object.freeze({ x: 12, y: 9 }),
    Object.freeze({ x: 13, y: 9 }),
    Object.freeze({ x: 12, y: 8 }),
    Object.freeze({ x: 12, y: 7 }),
  ]),
  /**
   * Tochas presas em paredes. O lado (esquerdo/direito) é resolvido pela
   * DungeonMap conforme o piso vizinho visível; `side` é opcional.
   */
  torches: Object.freeze([
    // Salão de Entrada
    Object.freeze({ x: 3, y: 12 }),
    Object.freeze({ x: 6, y: 12 }),
    Object.freeze({ x: 0, y: 15 }),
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
   * Lanternas de parede animadas (pacote Gridwright). Seguem a mesma regra
   * das tochas: parede simples com piso visível na face; o lado é resolvido
   * automaticamente por `DungeonMap` se omitido.
   */
  lanterns: Object.freeze([
    Object.freeze({ x: 2, y: 12 }),
    Object.freeze({ x: 7, y: 11 }),
    Object.freeze({ x: 19, y: 3 }),
    Object.freeze({ x: 17, y: 11 }),
  ]),
  /**
   * Inimigos da Cripta do Portal. Cada tipo vive em `ENEMY_TYPES`; o id é
   * derivado de `<tipo>-<índice>`. `facing` define a direção inicial do campo
   * de visão e `patrol` os pontos visitados em ciclo (todos em piso livre).
   */
  enemies: Object.freeze([
    // Esqueleto original: guarda a Cripta (sudeste).
    Object.freeze({
      type: "skeleton",
      x: 20,
      y: 14,
      facing: "nw",
      patrol: Object.freeze([
        Object.freeze({ x: 20, y: 15 }),
        Object.freeze({ x: 17, y: 14 }),
        Object.freeze({ x: 20, y: 12 }),
        Object.freeze({ x: 22, y: 13 }),
      ]),
    }),
    // Goblin Batedor: vigia o corredor superior (topo do Salão Principal).
    Object.freeze({
      type: "goblin_scout",
      x: 9,
      y: 2,
      facing: "sw",
      patrol: Object.freeze([
        Object.freeze({ x: 8, y: 2 }),
        Object.freeze({ x: 11, y: 3 }),
        Object.freeze({ x: 10, y: 6 }),
      ]),
    }),
    // Lobo Corrompido: ronda o Salão Principal entre a mesa e os pilares.
    Object.freeze({
      type: "corrupted_forest_wolf",
      x: 13,
      y: 7,
      facing: "nw",
      patrol: Object.freeze([
        Object.freeze({ x: 9, y: 7 }),
        Object.freeze({ x: 12, y: 11 }),
        Object.freeze({ x: 16, y: 7 }),
        Object.freeze({ x: 14, y: 10 }),
      ]),
    }),
    // Zumbi Errante: perambula pela Câmara do Portal.
    Object.freeze({
      type: "wandering_zombie",
      x: 6,
      y: 9,
      facing: "nw",
      patrol: Object.freeze([
        Object.freeze({ x: 2, y: 9 }),
        Object.freeze({ x: 2, y: 7 }),
        Object.freeze({ x: 6, y: 7 }),
        Object.freeze({ x: 4, y: 9 }),
      ]),
    }),
    // Guarda Esqueleto: reforça a Cripta junto ao esqueleto original.
    Object.freeze({
      type: "skeleton_guard",
      x: 22,
      y: 16,
      facing: "nw",
      patrol: Object.freeze([
        Object.freeze({ x: 22, y: 12 }),
        Object.freeze({ x: 17, y: 16 }),
        Object.freeze({ x: 17, y: 12 }),
        Object.freeze({ x: 21, y: 14 }),
      ]),
    }),
    // Ogro Pele-de-Pedra: monta guarda na Sala da Grade (nordeste).
    Object.freeze({
      type: "stonehide_ogre",
      x: 20,
      y: 4,
      facing: "sw",
      patrol: Object.freeze([
        Object.freeze({ x: 21, y: 4 }),
        Object.freeze({ x: 17, y: 6 }),
        Object.freeze({ x: 19, y: 5 }),
        Object.freeze({ x: 17, y: 5 }),
      ]),
    }),
  ]),
});
