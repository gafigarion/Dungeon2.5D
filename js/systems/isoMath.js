/**
 * Conversões matemáticas puras entre a grade lógica e o mundo isométrico.
 * Nenhuma função aqui depende do Phaser, então tudo pode ser testado com Node.
 */

import {
  HALF_TILE_HEIGHT,
  HALF_TILE_WIDTH,
  WORLD_ORIGIN,
} from '../config/gridConfig.js';

/**
 * Converte coordenadas fracionárias da grade em coordenadas do mundo.
 *
 * Fórmula da projeção 2:1:
 *   worldX = origem.x + (x - y) * 32
 *   worldY = origem.y + (x + y) * 16
 *
 * @param {number} x Coordenada lógica x (pode ser fracionária).
 * @param {number} y Coordenada lógica y (pode ser fracionária).
 * @param {{x: number, y: number}} [origin] Origem do mundo.
 * @returns {{x: number, y: number}} Ponto no mundo (centro do losango da célula).
 */
export function gridToWorld(x, y, origin = WORLD_ORIGIN) {
  return {
    x: origin.x + (x - y) * HALF_TILE_WIDTH,
    y: origin.y + (x + y) * HALF_TILE_HEIGHT,
  };
}

/**
 * Inverso da projeção: converte um ponto do mundo em coordenadas fracionárias
 * da grade. Um ponto dentro do losango da célula (tx, ty) produz valores entre
 * tx - 0.5 e tx + 0.5 (idem para y).
 *
 * @param {number} worldX Posição horizontal no mundo.
 * @param {number} worldY Posição vertical no mundo.
 * @param {{x: number, y: number}} [origin] Origem do mundo.
 * @returns {{x: number, y: number}} Coordenadas fracionárias da grade.
 */
export function worldToFractionalGrid(worldX, worldY, origin = WORLD_ORIGIN) {
  const dx = (worldX - origin.x) / HALF_TILE_WIDTH; // x - y
  const dy = (worldY - origin.y) / HALF_TILE_HEIGHT; // x + y
  return {
    x: (dx + dy) / 2,
    y: (dy - dx) / 2,
  };
}

/**
 * Descobre a célula da grade sob um ponto do mundo (arredondamento para a
 * célula mais próxima; o losango de cada célula é a região de Voronoi).
 *
 * @param {number} worldX Posição horizontal no mundo.
 * @param {number} worldY Posição vertical no mundo.
 * @param {{x: number, y: number}} [origin] Origem do mundo.
 * @returns {{x: number, y: number}} Célula lógica (inteiros).
 */
export function worldToGrid(worldX, worldY, origin = WORLD_ORIGIN) {
  const fractional = worldToFractionalGrid(worldX, worldY, origin);
  return {
    x: Math.floor(fractional.x + 0.5),
    y: Math.floor(fractional.y + 0.5),
  };
}

/**
 * Verifica se um ponto do mundo está dentro do losango de uma célula.
 *
 * @param {number} worldX Posição horizontal no mundo.
 * @param {number} worldY Posição vertical no mundo.
 * @param {number} tileX Coluna lógica.
 * @param {number} tileY Linha lógica.
 * @param {{x: number, y: number}} [origin] Origem do mundo.
 * @returns {boolean} true se o ponto pertence ao losango da célula.
 */
export function isPointInTile(worldX, worldY, tileX, tileY, origin = WORLD_ORIGIN) {
  const fractional = worldToFractionalGrid(worldX, worldY, origin);
  return (
    Math.abs(fractional.x - tileX) <= 0.5 &&
    Math.abs(fractional.y - tileY) <= 0.5
  );
}

/**
 * Chave de ordenação de profundidade (x + y) de uma célula ou ponto.
 * Quanto maior, mais à frente o objeto deve ser desenhado.
 *
 * @param {number} x Coordenada lógica x.
 * @param {number} y Coordenada lógica y.
 * @returns {number} Valor de profundidade relativo.
 */
export function depthKey(x, y) {
  return x + y;
}

/**
 * Calcula a caixa delimitadora do mundo ocupada por uma grade, incluindo a
 * altura das paredes e uma margem de respiro. Serve para os limites da câmera
 * e para dimensionar o fundo.
 *
 * @param {number} cols Número de colunas da grade.
 * @param {number} rows Número de linhas da grade.
 * @param {number} [paddingX=160] Margem horizontal.
 * @param {number} [paddingY=130] Margem vertical.
 * @param {{x: number, y: number}} [origin] Origem do mundo.
 * @returns {{x: number, y: number, width: number, height: number}} Retângulo do mundo.
 */
export function getGridWorldBounds(
  cols,
  rows,
  paddingX = 160,
  paddingY = 130,
  origin = WORLD_ORIGIN,
) {
  const halfWidth = HALF_TILE_WIDTH;
  const topExtent = 72; // topo da parede acima do centro da célula (56 + 16)
  const bottomExtent = HALF_TILE_HEIGHT;
  const minTileX = -(rows - 1);
  const maxTileX = cols - 1;
  const maxSum = cols + rows - 2;

  const left = origin.x + minTileX * halfWidth - halfWidth - paddingX;
  const right = origin.x + maxTileX * halfWidth + halfWidth + paddingX;
  const top = origin.y - topExtent - paddingY;
  const bottom = origin.y + maxSum * HALF_TILE_HEIGHT + bottomExtent + paddingY;

  return {
    x: left,
    y: top,
    width: right - left,
    height: bottom - top,
  };
}

/**
 * Teste de ponto dentro de um polígono simples (algoritmo ray casting).
 * Usado para a área de clique da mesa, que ocupa duas células.
 *
 * @param {number} px Ponto x.
 * @param {number} py Ponto y.
 * @param {ReadonlyArray<{x: number, y: number}>} polygon Vértices em ordem.
 * @returns {boolean} true se o ponto está dentro (ou sobre a borda) do polígono.
 */
export function isPointInPolygon(px, py, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;
    const intersects =
      yi > py !== yj > py &&
      px < ((xj - xi) * (py - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}
