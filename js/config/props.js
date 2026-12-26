/**
 * Catálogo dos objetos de cenário posicionáveis no mapa.
 *
 * Cada tipo descreve:
 * - texture: chave da imagem carregada pelo Phaser;
 * - originX/originY: ponto da imagem alinhado ao centro da célula-âncora;
 * - footprint: células ocupadas (relativas à âncora) que bloqueiam movimento;
 * - depthOffset: ajuste na ordenação de profundidade (a mesa usa a célula da frente);
 * - pick: área aproximada de clique em pixels do mundo, relativa ao centro da âncora;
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
  return `prop_rail_${String(assertRailJoins(joins)).padStart(2, '0')}`;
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

export const PROP_TYPES = Object.freeze({
  barrel: Object.freeze({
    texture: 'prop_barrel',
    // Barril de armazenamento do pacote Village Tavern (42x56); base 6 px abaixo da âncora.
    originX: 0.5,
    originY: 50 / 56,
    footprint: Object.freeze([Object.freeze({ dx: 0, dy: 0 })]),
    depthOffset: 0,
    pick: Object.freeze({ shape: 'rect', halfWidth: 18, top: 47, bottom: 6 }),
    label: 'Barril',
  }),
  crate: Object.freeze({
    texture: 'prop_crate',
    originX: 0.5,
    originY: 87 / 96,
    footprint: Object.freeze([Object.freeze({ dx: 0, dy: 0 })]),
    depthOffset: 0,
    pick: Object.freeze({ shape: 'rect', halfWidth: 23, top: 43, bottom: 4 }),
    label: 'Caixote',
  }),
  pillar: Object.freeze({
    texture: 'prop_pillar',
    originX: 0.5,
    originY: 86 / 96,
    footprint: Object.freeze([Object.freeze({ dx: 0, dy: 0 })]),
    depthOffset: 0,
    pick: Object.freeze({ shape: 'rect', halfWidth: 18, top: 74, bottom: 4 }),
    label: 'Pilar',
  }),
  pillar_broken: Object.freeze({
    texture: 'prop_pillar_broken',
    originX: 0.5,
    originY: 86 / 96,
    footprint: Object.freeze([Object.freeze({ dx: 0, dy: 0 })]),
    depthOffset: 0,
    pick: Object.freeze({ shape: 'rect', halfWidth: 19, top: 46, bottom: 5 }),
    label: 'Pilar quebrado',
  }),
  table: Object.freeze({
    texture: 'prop_table',
    // Mesa de carvalho do pacote Village Tavern (112x95) centrada nas duas células.
    originX: 40 / 112,
    originY: 59 / 95,
    footprint: Object.freeze([
      Object.freeze({ dx: 0, dy: 0 }),
      Object.freeze({ dx: 1, dy: 0 }),
    ]),
    depthOffset: 1,
    // Polígono do tampo + pernas, em coordenadas do mundo relativas à âncora.
    pick: Object.freeze({
      shape: 'polygon',
      points: Object.freeze([
        Object.freeze({ x: -40, y: -25 }),
        Object.freeze({ x: 6, y: -59 }),
        Object.freeze({ x: 72, y: -28 }),
        Object.freeze({ x: 72, y: 4 }),
        Object.freeze({ x: 40, y: 36 }),
        Object.freeze({ x: 18, y: 36 }),
        Object.freeze({ x: -40, y: -8 }),
      ]),
    }),
    label: 'Mesa',
  }),
  bench: Object.freeze({
    texture: 'prop_bench',
    // Banco de madeira do pacote Village Tavern (96x78) sobre duas células.
    originX: 32 / 96,
    originY: 48 / 78,
    footprint: Object.freeze([
      Object.freeze({ dx: 0, dy: 0 }),
      Object.freeze({ dx: 1, dy: 0 }),
    ]),
    depthOffset: 1,
    pick: Object.freeze({
      shape: 'polygon',
      points: Object.freeze([
        Object.freeze({ x: -32, y: -8 }),
        Object.freeze({ x: 10, y: -48 }),
        Object.freeze({ x: 64, y: -26 }),
        Object.freeze({ x: 64, y: -8 }),
        Object.freeze({ x: 46, y: 8 }),
        Object.freeze({ x: 42, y: 30 }),
        Object.freeze({ x: 2, y: 30 }),
        Object.freeze({ x: -32, y: 2 }),
      ]),
    }),
    label: 'Banco',
  }),
  keg_rack: Object.freeze({
    texture: 'prop_keg_rack',
    // Suporte de três barris do pacote Village Tavern (52x59).
    originX: 0.5,
    originY: 54 / 59,
    footprint: Object.freeze([Object.freeze({ dx: 0, dy: 0 })]),
    depthOffset: 0,
    pick: Object.freeze({ shape: 'rect', halfWidth: 22, top: 52, bottom: 6 }),
    label: 'Suporte de barris',
  }),
  minecart_gold: Object.freeze({
    texture: 'prop_minecart_gold',
    originX: 0.5,
    originY: 0.5,
    footprint: Object.freeze([Object.freeze({ dx: 0, dy: 0 })]),
    depthOffset: 0,
    pick: Object.freeze({ shape: 'rect', halfWidth: 23, top: 22, bottom: 24 }),
    label: 'Carrinho de mina',
  }),
  chest_wood: Object.freeze({
    texture: 'prop_chest_wood',
    originX: 0.5,
    originY: 0.5,
    footprint: Object.freeze([Object.freeze({ dx: 0, dy: 0 })]),
    depthOffset: 0,
    pick: Object.freeze({ shape: 'rect', halfWidth: 19, top: 16, bottom: 26 }),
    label: 'Baú de madeira',
  }),
  stalagmite_large: Object.freeze({
    texture: 'prop_stalagmite_large',
    originX: 0.5,
    originY: 64 / 96,
    footprint: Object.freeze([Object.freeze({ dx: 0, dy: 0 })]),
    depthOffset: 0,
    pick: Object.freeze({ shape: 'rect', halfWidth: 16, top: 48, bottom: 26 }),
    label: 'Estalagmite',
  }),
  crystals_violet: Object.freeze({
    texture: 'prop_crystals_violet',
    originX: 0.5,
    originY: 0.5,
    footprint: Object.freeze([Object.freeze({ dx: 0, dy: 0 })]),
    depthOffset: 0,
    pick: Object.freeze({ shape: 'rect', halfWidth: 24, top: 26, bottom: 26 }),
    label: 'Cristais violetas',
  }),
  glowing_mushrooms: Object.freeze({
    texture: 'prop_mushrooms_glowing',
    originX: 0.5,
    originY: 0.5,
    footprint: Object.freeze([Object.freeze({ dx: 0, dy: 0 })]),
    depthOffset: 0,
    pick: Object.freeze({ shape: 'rect', halfWidth: 15, top: 10, bottom: 24 }),
    label: 'Cogumelos brilhantes',
  }),
  cave_water: Object.freeze({
    texture: 'prop_cavewater',
    animation: 'prop_cavewater_flow',
    originX: 0.5,
    originY: 0.5,
    footprint: Object.freeze([Object.freeze({ dx: 0, dy: 0 })]),
    depthOffset: 0,
    pick: Object.freeze({ shape: 'rect', halfWidth: 30, top: 26, bottom: 30 }),
    label: 'Água da caverna',
  }),
});
