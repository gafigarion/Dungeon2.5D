/**
 * Catálogo dos objetos de cenário posicionáveis no mapa.
 *
 * Cada tipo descreve:
 * - texture: chave da imagem carregada pelo Phaser;
 * - originX/originY: ponto da imagem alinhado ao centro da célula-âncora;
 * - footprint: células ocupadas (relativas à âncora) que bloqueiam movimento;
 * - depthOffset: ajuste na ordenação de profundidade (a mesa usa a célula da frente);
 * - pick: silhueta de clique em pixels do mundo, relativa ao centro da âncora;
 * - label: nome exibido no HUD;
 * - animation (opcional): chave da animação de um spritesheet tocado pela cena.
 */

/** Bits de conexão dos trilhos, iguais aos do pacote Gridwright (NE/SE/SW/NW). */
export const RAIL_JOIN_BITS = Object.freeze({
  ne: 1,
  se: 2,
  sw: 4,
  nw: 8,
});

/**
 * Cria uma área de clique poligonal congelada a partir de pares [x, y]
 * relativos ao centro da âncora do objeto.
 *
 * @param {ReadonlyArray<readonly [number, number]>} points Vértices em ordem.
 * @returns {{shape: 'polygon', points: ReadonlyArray<{x: number, y: number}>}}
 */
function polygonPick(points) {
  return Object.freeze({
    shape: "polygon",
    points: Object.freeze(
      points.map(([x, y]) => Object.freeze({ x, y })),
    ),
  });
}

/**
 * Valida o bitmask de conexões de um trilho (1..15).
 * @param {number} joins Soma dos bits NE/SE/SW/NW.
 * @returns {number} O próprio bitmask validado.
 */
function assertRailJoins(joins) {
  if (!Number.isInteger(joins) || joins < 1 || joins > 15) {
    throw new RangeError(`Bitmask de trilho inválido: ${joins}.`);
  }
  return joins;
}

/**
 * Chave da textura de um trilho conforme as conexões NE/SE/SW/NW.
 * @param {number} joins Soma dos bits de `RAIL_JOIN_BITS` (1..15).
 * @returns {string} Chave do manifesto (`prop_rail_01`..`prop_rail_15`).
 */
export function railTextureKey(joins) {
  return `prop_rail_${String(assertRailJoins(joins)).padStart(2, "0")}`;
}

/**
 * Origem vertical de um trilho 2x: as peças que ocupam só a metade inferior
 * da célula (joins 2, 4 e 6, imagens 64x32) usam a âncora no topo (origem 0);
 * as demais (64x64) usam a âncora central do pacote (origem 0,5).
 * @param {number} joins Soma dos bits de `RAIL_JOIN_BITS` (1..15).
 * @returns {number} Fração da altura da imagem alinhada à referência da célula.
 */
export function railOriginY(joins) {
  return joins === 2 || joins === 4 || joins === 6 ? 0 : 0.5;
}

/**
 * Os polígonos de clique acompanham a silhueta opaca de cada sprite já
 * escalada e posicionada pela âncora (`originX/originY`), em vez de um
 * retângulo envolvente. Assim os cantos transparentes do PNG não capturam
 * cliques de pisos vizinhos e toda a área visível do objeto continua clicável.
 */
export const PROP_TYPES = Object.freeze({
  barrel: Object.freeze({
    texture: "prop_barrel",
    // Barril de armazenamento do pacote Village Tavern (42x56); base 6 px abaixo da âncora.

    // Escala visual do barril
    scale: 0.65,

    // Barril de armazenamento do pacote Village Tavern (42x56)
    originX: 0.5,
    originY: 50 / 56,

    footprint: Object.freeze([Object.freeze({ dx: 0, dy: 0 })]),

    depthOffset: 0,

    pick: polygonPick([
      [3.9, -32.2],
      [10.4, -28.3],
      [13.7, -16.6],
      [11.7, -2.3],
      [9.1, 1.6],
      [4.6, 3.6],
      [-5.2, 3.6],
      [-11.7, -2.3],
      [-13.6, -16.6],
      [-11, -27.6],
      [-3.9, -32.2],
    ]),

    label: "Barril",
  }),
  crate: Object.freeze({
    texture: "prop_crate",
    originX: 0.5,
    originY: 87 / 96,
    footprint: Object.freeze([Object.freeze({ dx: 0, dy: 0 })]),
    depthOffset: 0,
    pick: polygonPick([
      [1, -41.5],
      [25, -28.5],
      [25, -10.5],
      [14, -4.5],
      [19, -2.5],
      [21, 1.5],
      [17, 4.5],
      [8, 6.5],
      [-7, 6.5],
      [-16, 4.5],
      [-20, 1.5],
      [-18, -2.5],
      [-13, -4.5],
      [-23, -10.5],
      [-23, -29.5],
      [0, -41.5],
    ]),
    label: "Caixote",
  }),
  pillar: Object.freeze({
    texture: "prop_pillar",
    originX: 0.5,
    originY: 86 / 96,
    footprint: Object.freeze([Object.freeze({ dx: 0, dy: 0 })]),
    depthOffset: 0,
    pick: polygonPick([
      [2, -71.5],
      [21, -63.5],
      [21, -56.5],
      [10, -51.5],
      [10, -14.5],
      [21, -9.5],
      [21, -1.5],
      [18, 3.5],
      [8, 6.5],
      [-7, 6.5],
      [-17, 3.5],
      [-20, -1.5],
      [-20, -9.5],
      [-9, -14.5],
      [-9, -51.5],
      [-20, -56.5],
      [-20, -63.5],
      [-1, -71.5],
    ]),
    label: "Pilar",
  }),
  pillar_broken: Object.freeze({
    texture: "prop_pillar_broken",
    originX: 0.5,
    originY: 86 / 96,
    footprint: Object.freeze([Object.freeze({ dx: 0, dy: 0 })]),
    depthOffset: 0,
    pick: polygonPick([
      [8, -41.5],
      [11, -31.5],
      [10, -14.5],
      [21, -9.5],
      [20, 1.5],
      [16, 4.5],
      [8, 6.5],
      [-7, 6.5],
      [-15, 4.5],
      [-19, 1.5],
      [-20, -9.5],
      [-9, -14.5],
      [-9, -39.5],
      [7, -41.5],
    ]),
    label: "Pilar quebrado",
  }),
  table: Object.freeze({
    texture: "prop_table",

    // Tamanho visual da mesa
    scale: 0.5,

    // Mesa de carvalho do pacote Village Tavern (112x95) centrada na célula.
    // Ponto de ancoragem
    originX: 40 / 112,
    originY: 59 / 95,
    //Espaço que ocupa a mesa
    footprint: Object.freeze([
      Object.freeze({ dx: 0, dy: 0 }),
    ]),
    depthOffset: 1,
    // Contorno do tampo + pernas, acompanhando a imagem já escalada.
    pick: polygonPick([
      [5, -29.3],
      [36, -12.8],
      [36, -9.8],
      [32, -7.3],
      [29.5, -2.8],
      [32, 7.2],
      [19, 12.7],
      [19, 15.2],
      [15, 17.7],
      [12.5, 17.7],
      [9.5, 15.7],
      [10, 10.7],
      [8.5, 9.7],
      [-0.5, 5.2],
      [-13, 4.7],
      [-16, 2.7],
      [-14, -8.8],
      [-20, -14.8],
      [-19, -18.8],
      [3, -29.3],
    ]),
    label: "Mesa",
  }),
  bench: Object.freeze({
    texture: "prop_bench",
    // Banco de madeira do pacote Village Tavern (96x78) sobre duas células.
    originX: 32 / 96,
    originY: 48 / 78,
    footprint: Object.freeze([
      Object.freeze({ dx: 0, dy: 0 }),
      Object.freeze({ dx: 1, dy: 0 }),
    ]),
    depthOffset: 1,
    pick: polygonPick([
      [48, -47.5],
      [64, -38.5],
      [64, -32.5],
      [58, -28.5],
      [63, -5.5],
      [58, -2.5],
      [28, -1.5],
      [9, 8.5],
      [0, 13.5],
      [2, 26.5],
      [-2, 29.5],
      [-6, 29.5],
      [-10, 27.5],
      [-11, 22.5],
      [-24, 21.5],
      [-28, 18.5],
      [-25, 2.5],
      [-32, -1.5],
      [-32, -7.5],
      [-29, -10.5],
      [43, -47.5],
    ]),
    label: "Banco",
  }),
  keg_rack: Object.freeze({
    texture: "prop_keg_rack",
    // Suporte de três barris do pacote Village Tavern (52x59).
    originX: 0.5,
    originY: 54 / 59,
    footprint: Object.freeze([Object.freeze({ dx: 0, dy: 0 })]),
    depthOffset: 0,
    pick: polygonPick([
      [7, -53.5],
      [12, -49.5],
      [14, -39.5],
      [25, -37.5],
      [26, -3.5],
      [15, -0.5],
      [14, 3.5],
      [12, 4.5],
      [9, 4.5],
      [6, 1.5],
      [-11, -5.5],
      [-26, -7.5],
      [-25, -40.5],
      [-23, -42.5],
      [-15, -43.5],
      [-10, -49.5],
      [-2, -53.5],
    ]),
    label: "Suporte de barris",
  }),
  minecart_gold: Object.freeze({
    texture: "prop_minecart_gold",
    originX: 0.5,
    originY: 0.5,
    footprint: Object.freeze([Object.freeze({ dx: 0, dy: 0 })]),
    depthOffset: 0,
    pick: polygonPick([
      [-2, -19.5],
      [18, -9.5],
      [22, -5.5],
      [22, 7.5],
      [18, 10.5],
      [20, 13.5],
      [16, 17.5],
      [8, 18.5],
      [6, 23.5],
      [0, 23.5],
      [-4, 19.5],
      [-4, 16.5],
      [-16, 15.5],
      [-18, 13.5],
      [-20, 8.5],
      [-18, 7.5],
      [-18, 4.5],
      [-22, 1.5],
      [-22, -11.5],
      [-8, -19.5],
    ]),
    label: "Carrinho de mina",
  }),
  chest_wood: Object.freeze({
    texture: "prop_chest_wood",
    originX: 0.5,
    originY: 0.5,
    footprint: Object.freeze([Object.freeze({ dx: 0, dy: 0 })]),
    depthOffset: 0,
    pick: polygonPick([
      [-2, -13.5],
      [14, -5.5],
      [18, -1.5],
      [18, 17.5],
      [6, 25.5],
      [2, 25.5],
      [-14, 17.5],
      [-18, 13.5],
      [-18, -5.5],
      [-6, -13.5],
    ]),
    label: "Baú de madeira",
  }),
  stalagmite_large: Object.freeze({
    texture: "prop_stalagmite_large",
    originX: 0.5,
    originY: 64 / 96,
    footprint: Object.freeze([Object.freeze({ dx: 0, dy: 0 })]),
    depthOffset: 0,
    pick: polygonPick([
      [2, -45.5],
      [4, -43.5],
      [4, -28.5],
      [6, -27.5],
      [6, -12.5],
      [8, -11.5],
      [8, -2.5],
      [10, -1.5],
      [10, 5.5],
      [12, 6.5],
      [12, 13.5],
      [14, 14.5],
      [14, 17.5],
      [6, 23.5],
      [-6, 23.5],
      [-14, 17.5],
      [-14, 12.5],
      [-12, 11.5],
      [-12, 6.5],
      [-10, 5.5],
      [-8, -9.5],
      [-6, -10.5],
      [-4, -43.5],
      [-2, -45.5],
    ]),
    label: "Estalagmite",
  }),
  crystals_violet: Object.freeze({
    texture: "prop_crystals_violet",
    originX: 0.5,
    originY: 0.5,
    footprint: Object.freeze([Object.freeze({ dx: 0, dy: 0 })]),
    depthOffset: 0,
    pick: polygonPick([
      [4, -23.5],
      [8, -19.5],
      [8, -10.5],
      [16, -9.5],
      [24, -3.5],
      [24, 3.5],
      [20, 6.5],
      [18, 13.5],
      [6, 25.5],
      [-2, 25.5],
      [-14, 19.5],
      [-14, 16.5],
      [-16, 15.5],
      [-16, 8.5],
      [-22, -0.5],
      [-20, -7.5],
      [-16, -11.5],
      [-8, -12.5],
      [-8, -19.5],
      [-4, -23.5],
    ]),
    label: "Cristais violetas",
  }),
  glowing_mushrooms: Object.freeze({
    texture: "prop_mushrooms_glowing",
    originX: 0.5,
    originY: 0.5,
    footprint: Object.freeze([Object.freeze({ dx: 0, dy: 0 })]),
    depthOffset: 0,
    pick: polygonPick([
      [4, -7.5],
      [8, -3.5],
      [6, 3.5],
      [14, 6.5],
      [12, 15.5],
      [4, 21.5],
      [0, 21.5],
      [-2, 18.5],
      [-10, 17.5],
      [-12, 15.5],
      [-12, 10.5],
      [-14, 9.5],
      [-12, 4.5],
      [-4, 3.5],
      [-8, -0.5],
      [-8, -3.5],
      [-4, -7.5],
    ]),
    label: "Cogumelos brilhantes",
  }),
});
