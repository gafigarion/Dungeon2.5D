/**
 * Campo de visão puro para inimigos.
 *
 * Um alvo é visível quando:
 * 1. está dentro do alcance (`range`, em células euclidianas);
 * 2. está dentro do cone de visão (`fovDegrees`, centrado na direção encarada);
 * 3. existe linha de visão livre (paredes e objetos bloqueiam).
 *
 * Nenhuma função depende de Phaser ou DOM; tudo pode ser testado com Node.
 */

import { DIRECTION_DELTAS } from './directions.js';

const EPSILON = 1e-9;

/**
 * Ângulo entre dois vetores, em graus (0..180).
 *
 * @param {number} ax
 * @param {number} ay
 * @param {number} bx
 * @param {number} by
 * @returns {number}
 */
export function angleBetweenDegrees(ax, ay, bx, by) {
  const lengthA = Math.hypot(ax, ay);
  const lengthB = Math.hypot(bx, by);
  if (lengthA <= EPSILON || lengthB <= EPSILON) return 0;
  const dot = (ax * bx + ay * by) / (lengthA * lengthB);
  const clamped = Math.max(-1, Math.min(1, dot));
  return (Math.acos(clamped) * 180) / Math.PI;
}

/**
 * Testa alcance e cone de visão, sem considerar obstáculos.
 *
 * @param {{x: number, y: number}} origin Célula do observador.
 * @param {string} facing Direção encarada (SE/SW/NE/NW).
 * @param {{x: number, y: number}} target Célula do alvo.
 * @param {{range: number, fovDegrees: number}} vision Configuração do campo de visão.
 * @returns {boolean}
 */
export function isWithinVisionCone(origin, facing, target, vision) {
  if (!origin || !target || !vision) return false;
  const facingDelta = DIRECTION_DELTAS[facing];
  if (!facingDelta) return false;
  if (!Number.isFinite(vision.range) || !Number.isFinite(vision.fovDegrees)) return false;

  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const distance = Math.hypot(dx, dy);
  if (distance <= EPSILON) return true;
  if (distance > vision.range + EPSILON) return false;

  const angle = angleBetweenDegrees(facingDelta.x, facingDelta.y, dx, dy);
  return angle <= vision.fovDegrees / 2 + EPSILON;
}

/**
 * Linha de visão em grade usando o algoritmo de Bresenham.
 *
 * As células de origem e destino são ignoradas; qualquer célula intermediária
 * não transitável (parede ou objeto) bloqueia a visão.
 *
 * @param {{isWalkable: (x: number, y: number) => boolean}} map
 * @param {{x: number, y: number}} from
 * @param {{x: number, y: number}} to
 * @returns {boolean}
 */
export function hasLineOfSight(map, from, to) {
  if (!map || typeof map.isWalkable !== 'function') {
    throw new TypeError('hasLineOfSight: mapa precisa implementar isWalkable(x, y).');
  }
  if (!from || !to) return false;
  if (!Number.isInteger(from.x) || !Number.isInteger(from.y)) return false;
  if (!Number.isInteger(to.x) || !Number.isInteger(to.y)) return false;

  let x = from.x;
  let y = from.y;
  const dx = Math.abs(to.x - from.x);
  const dy = Math.abs(to.y - from.y);
  const stepX = from.x < to.x ? 1 : -1;
  const stepY = from.y < to.y ? 1 : -1;
  let error = dx - dy;

  while (x !== to.x || y !== to.y) {
    const doubled = 2 * error;
    if (doubled > -dy) {
      error -= dy;
      x += stepX;
    }
    if (doubled < dx) {
      error += dx;
      y += stepY;
    }
    if (x === to.x && y === to.y) break;
    if (!map.isWalkable(x, y)) return false;
  }
  return true;
}

/**
 * Campo de visão completo: cone + alcance + linha de visão.
 *
 * @param {{isWalkable: (x: number, y: number) => boolean}} map
 * @param {{x: number, y: number}} origin
 * @param {string} facing
 * @param {{x: number, y: number}} target
 * @param {{range: number, fovDegrees: number}} vision
 * @returns {boolean}
 */
export function canSeeTarget(map, origin, facing, target, vision) {
  if (!isWithinVisionCone(origin, facing, target, vision)) return false;
  return hasLineOfSight(map, origin, target);
}
