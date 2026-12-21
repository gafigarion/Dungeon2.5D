/**
 * Catálogo dos objetos de cenário posicionáveis no mapa.
 *
 * Cada tipo descreve:
 * - texture: chave da imagem carregada pelo Phaser;
 * - originX/originY: ponto da imagem alinhado ao centro da célula-âncora;
 * - footprint: células ocupadas (relativas à âncora) que bloqueiam movimento;
 * - depthOffset: ajuste na ordenação de profundidade (a mesa usa a célula da frente);
 * - pick: área aproximada de clique em pixels do mundo, relativa ao centro da âncora;
 * - label: nome exibido no HUD.
 */

export const PROP_TYPES = Object.freeze({
  barrel: Object.freeze({
    texture: 'prop_barrel',
    originX: 0.5,
    originY: 86 / 96,
    footprint: Object.freeze([Object.freeze({ dx: 0, dy: 0 })]),
    depthOffset: 0,
    pick: Object.freeze({ shape: 'rect', halfWidth: 17, top: 44, bottom: 4 }),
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
    // A imagem 160x112 é ancorada de modo que o tampo fique sobre as duas células.
    originX: 64 / 160,
    originY: 64 / 112,
    footprint: Object.freeze([
      Object.freeze({ dx: 0, dy: 0 }),
      Object.freeze({ dx: 1, dy: 0 }),
    ]),
    depthOffset: 1,
    // Polígono do tampo + espessura frontal, em coordenadas do mundo relativas
    // ao centro da célula-âncora (0,0).
    pick: Object.freeze({
      shape: 'polygon',
      points: Object.freeze([
        Object.freeze({ x: -6.4, y: -17.6 }),
        Object.freeze({ x: 67.2, y: 19.2 }),
        Object.freeze({ x: 67.2, y: 27.2 }),
        Object.freeze({ x: 38.4, y: 41.6 }),
        Object.freeze({ x: -35.2, y: 4.8 }),
        Object.freeze({ x: -35.2, y: -3.2 }),
      ]),
    }),
    label: 'Mesa',
  }),
});
