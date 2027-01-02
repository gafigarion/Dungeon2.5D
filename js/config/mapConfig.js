/**
 * Semântica dos símbolos usados no mapa em texto (dados separados da lógica).
 *
 * - type 'floor': piso; `walkable: false` marca piso decorativo não transitável
 *   (ex.: a água animada `w`). Pode ter um decalque puramente visual.
 * - type 'wall': bloco de pedra que bloqueia movimento; pode ter uma feição
 *   especifica (grade de ferro ou portal).
 *
 * O símbolo 'S' marca o selo de saída/reserva da Etapa 1. Nesta etapa ele é
 * apenas um piso especial: o bloqueio da saída entra nas etapas futuras.
 */

export const MAP_LEGEND = Object.freeze({
  "#": Object.freeze({ type: "wall", walkable: false }),
  G: Object.freeze({ type: "wall", walkable: false, wallFeature: "gate" }),
  P: Object.freeze({ type: "wall", walkable: false, wallFeature: "portal" }),
  ".": Object.freeze({ type: "floor", walkable: true }),
  ",": Object.freeze({ type: "floor", walkable: true, decal: "moss" }),
  "~": Object.freeze({ type: "floor", walkable: true, decal: "puddle" }),
  "%": Object.freeze({ type: "floor", walkable: true, decal: "crack" }),
  w: Object.freeze({ type: "floor", walkable: false, decal: "cave_water" }),
  r: Object.freeze({ type: "floor", walkable: true, decal: "rubble" }),
  b: Object.freeze({ type: "floor", walkable: true, decal: "bones" }),
  S: Object.freeze({
    type: "floor",
    walkable: true,
    decal: "exit_sigil",
    isExit: true,
  }),
});

/** Rótulos exibidos no HUD para cada tipo de célula ou obstáculo. */
export const TILE_LABELS = Object.freeze({
  wall: "Parede de pedra",
  gate: "Grade de ferro",
  portal: "Portal antigo",
  barrel: "Barril",
  crate: "Caixote",
  pillar: "Pilar",
  pillar_broken: "Pilar quebrado",
  table: "Mesa",
  bench: "Banco",
  keg_rack: "Suporte de barris",
  minecart_gold: "Carrinho de mina",
  chest_wood: "Baú de madeira",
  stalagmite_large: "Estalagmite",
  crystals_violet: "Cristais violetas",
  glowing_mushrooms: "Cogumelos brilhantes",
  cave_water: "Água da caverna",
  exit: "Selo da saída",
  floor: "Piso livre",
  door: "Porta",
});

/** Quantidade de variações visuais geradas para pisos e paredes. */
export const FLOOR_VARIANT_COUNT = 6;
export const WALL_VARIANT_COUNT = 3;
