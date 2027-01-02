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
  cols: 30,
  rows: 30,
  heroStart: Object.freeze({ x: 2, y: 27, facing: "se" }),
  layout: Object.freeze([
    "##############################", // 0
    "##############################", // 1
    "##############################", // 2
    "##############################", // 3
    "##############################", // 4
    "##############################", // 5
    "##############################", // 6
    "##############################", // 7
    "##############################", // 8
    "##############################", // 9
    "##############################", // 10
    "##############################", // 11
    "##############################", // 12
    "##############################", // 13
    "##############################", // 14
    "##############################", // 15
    "##############################", // 16
    "##############################", // 17
    "##############################", // 18
    "#.....########################", // 19
    "#.....########################", // 20
    "#.....########################", // 21
    "#.....########################", // 22
    "#.....########################", // 23
    "##############################", // 24
    "#.....########################", // 25
    "#.....########################", // 26
    "#.....########################", // 27
    "#.....########################", // 28
    "##############################", // 29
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
      id: "area_inicio",
      name: "Área de inicio",
      rects: Object.freeze([Object.freeze({ x: 1, y: 25, w: 5, h: 4 })]),
    }),
    Object.freeze({
      id: "area_norte",
      name: "Câmara Norte",
      rects: Object.freeze([Object.freeze({ x: 1, y: 19, w: 5, h: 5 })]),
    }),
  ]),
  /**
   * Portas interativas posicionadas sobre paredes `#`. A travessia é validada
   * pelo sistema puro `doors.js` e ocorre apenas após confirmação do jogador.
   */
  doors: Object.freeze([
    Object.freeze({
      id: "porta-norte",
      label: "Porta da Câmara Norte",
      x: 3,
      y: 24,
      side: "left",
      sprite: "wall_porta_0",
      enabled: true,
      allowReturn: true,
    }),
  ]),
  objects: Object.freeze([]),
  /**
   * Trilhos puramente visuais sobre o piso (não bloqueiam movimento nem
   * clique). As peças 01..15 são escolhidas pelo bitmask de conexões dos
   * vizinhos; o carrinho de mina em (10, 9) fica sobre os trilhos.
   */
  rails: Object.freeze([]),
  /**
   * Tochas presas em paredes. O lado (esquerdo/direito) é resolvido pela
   * DungeonMap conforme o piso vizinho visível; `side` é opcional.
   */
  torches: Object.freeze([]),
  /**
   * Lanternas de parede animadas (pacote Gridwright). Seguem a mesma regra
   * das tochas: parede simples com piso visível na face; o lado é resolvido
   * automaticamente por `DungeonMap` se omitido.
   */
  lanterns: Object.freeze([]),
  /**
   * Inimigos da Cripta do Portal. Cada tipo vive em `ENEMY_TYPES`; o id é
   * derivado de `<tipo>-<índice>`. `facing` define a direção inicial do campo
   * de visão e `patrol` os pontos visitados em ciclo (todos em piso livre).
   */
  enemies: Object.freeze([]),
});
