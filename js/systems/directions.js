/**
 * Direções isométricas cardeais da Etapa 1.
 *
 * Cada direção corresponde a um vizinho ortogonal na grade lógica:
 * - SE (sudeste):  x + 1  → direita/baixo na tela
 * - SW (sudoeste): y + 1  → esquerda/baixo na tela
 * - NE (nordeste): y - 1  → direita/cima na tela
 * - NW (noroeste): x - 1  → esquerda/cima na tela
 *
 * A ordem de `DIRECTION_ORDER` é a mesma das linhas dos spritesheets do
 * herói (idle e walk), o que mantém dados e renderização alinhados.
 */

export const DIRECTIONS = Object.freeze({
  SE: 'se',
  SW: 'sw',
  NE: 'ne',
  NW: 'nw',
});

/** Ordem das linhas nos spritesheets do herói. */
export const DIRECTION_ORDER = Object.freeze([
  DIRECTIONS.SE,
  DIRECTIONS.SW,
  DIRECTIONS.NE,
  DIRECTIONS.NW,
]);

/** Deslocamento lógico (dx, dy) de cada direção. */
export const DIRECTION_DELTAS = Object.freeze({
  [DIRECTIONS.SE]: Object.freeze({ x: 1, y: 0 }),
  [DIRECTIONS.SW]: Object.freeze({ x: 0, y: 1 }),
  [DIRECTIONS.NE]: Object.freeze({ x: 0, y: -1 }),
  [DIRECTIONS.NW]: Object.freeze({ x: -1, y: 0 }),
});

/** Direção oposta, útil para orientar ataques e campos de visão no futuro. */
export const OPPOSITE_DIRECTION = Object.freeze({
  [DIRECTIONS.SE]: DIRECTIONS.NW,
  [DIRECTIONS.NW]: DIRECTIONS.SE,
  [DIRECTIONS.SW]: DIRECTIONS.NE,
  [DIRECTIONS.NE]: DIRECTIONS.SW,
});

/** Rótulos em português para a interface. */
export const DIRECTION_LABELS = Object.freeze({
  [DIRECTIONS.SE]: 'Sudeste',
  [DIRECTIONS.SW]: 'Sudoeste',
  [DIRECTIONS.NE]: 'Nordeste',
  [DIRECTIONS.NW]: 'Noroeste',
});

/**
 * Descobre a direção de um deslocamento de uma célula.
 *
 * @param {number} dx Variação em x (-1, 0 ou 1).
 * @param {number} dy Variação em y (-1, 0 ou 1).
 * @returns {string | null} Uma das constantes de `DIRECTIONS` ou null se não for ortogonal.
 */
export function directionFromDelta(dx, dy) {
  if (dx === 1 && dy === 0) return DIRECTIONS.SE;
  if (dx === 0 && dy === 1) return DIRECTIONS.SW;
  if (dx === 0 && dy === -1) return DIRECTIONS.NE;
  if (dx === -1 && dy === 0) return DIRECTIONS.NW;
  return null;
}

/**
 * Direção para ir de uma célula a outra (apenas vizinhos ortogonais).
 *
 * @param {{x: number, y: number}} from Célula de origem.
 * @param {{x: number, y: number}} to Célula de destino.
 * @returns {string | null} Direção ou null quando as células não são vizinhas ortogonais.
 */
export function directionBetween(from, to) {
  return directionFromDelta(to.x - from.x, to.y - from.y);
}

/**
 * Índice da linha da direção no spritesheet do herói.
 *
 * @param {string} direction Constante de `DIRECTIONS`.
 * @returns {number} Índice 0..3 (ou -1 se inválida).
 */
export function rowForDirection(direction) {
  return DIRECTION_ORDER.indexOf(direction);
}

/**
 * Retorna o oposto de uma direção.
 *
 * @param {string} direction Constante de `DIRECTIONS`.
 * @returns {string | null} Direção oposta ou null se inválida.
 */
export function oppositeDirection(direction) {
  return OPPOSITE_DIRECTION[direction] ?? null;
}
