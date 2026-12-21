/**
 * Busca de caminho A* em grade 2D com movimentos ortogonais (sem diagonais).
 *
 * O algoritmo depende apenas de uma interface de grade:
 *   { cols: number, rows: number, isWalkable(x, y): boolean }
 * Assim pode ser reutilizado pelo herói (Etapa 1) e, no futuro, pela IA dos
 * inimigos, sem acoplamento com o Phaser.
 */

import { DIRECTION_DELTAS, DIRECTION_ORDER } from './directions.js';

/**
 * Fila de prioridade mínima (heap binário) para a lista aberta do A*.
 * Compara por custo total (f), depois por heurística (h) e por ordem de inserção.
 */
class MinHeap {
  constructor() {
    this._items = [];
  }

  get size() {
    return this._items.length;
  }

  /**
   * @param {{id: number, f: number, g: number, h: number, order: number}} node
   */
  push(node) {
    this._items.push(node);
    this._siftUp(this._items.length - 1);
  }

  /** @returns {{id: number, f: number, g: number, h: number, order: number} | undefined} */
  pop() {
    if (this._items.length === 0) return undefined;
    const top = this._items[0];
    const last = this._items.pop();
    if (this._items.length > 0) {
      this._items[0] = last;
      this._siftDown(0);
    }
    return top;
  }

  _less(a, b) {
    if (a.f !== b.f) return a.f < b.f;
    if (a.h !== b.h) return a.h < b.h;
    return a.order < b.order;
  }

  _siftUp(index) {
    let current = index;
    while (current > 0) {
      const parent = (current - 1) >> 1;
      if (!this._less(this._items[current], this._items[parent])) break;
      [this._items[current], this._items[parent]] = [this._items[parent], this._items[current]];
      current = parent;
    }
  }

  _siftDown(index) {
    const length = this._items.length;
    let current = index;
    for (;;) {
      const left = current * 2 + 1;
      const right = left + 1;
      let smallest = current;
      if (left < length && this._less(this._items[left], this._items[smallest])) smallest = left;
      if (right < length && this._less(this._items[right], this._items[smallest])) smallest = right;
      if (smallest === current) break;
      [this._items[current], this._items[smallest]] = [this._items[smallest], this._items[current]];
      current = smallest;
    }
  }
}

/**
 * Heurística admissível para movimentos ortogonais: distância de Manhattan.
 *
 * @param {{x: number, y: number}} a
 * @param {{x: number, y: number}} b
 * @returns {number}
 */
export function manhattanDistance(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

/**
 * Encontra o caminho mais curto entre duas células usando A*.
 *
 * @param {{cols: number, rows: number, isWalkable: (x: number, y: number) => boolean}} grid Grade transitável.
 * @param {{x: number, y: number}} start Célula inicial (deve ser transitável).
 * @param {{x: number, y: number}} goal Célula de destino (deve ser transitável).
 * @returns {Array<{x: number, y: number}> | null} Caminho completo (inclui start e goal) ou null se não houver rota.
 */
export function findPath(grid, start, goal) {
  if (!grid || typeof grid.isWalkable !== 'function') {
    throw new TypeError('findPath: a grade precisa implementar isWalkable(x, y).');
  }
  const { cols, rows } = grid;
  const isIntegerCell = (cell) =>
    cell && Number.isInteger(cell.x) && Number.isInteger(cell.y) && cell.x >= 0 && cell.y >= 0 && cell.x < cols && cell.y < rows;

  if (!isIntegerCell(start) || !isIntegerCell(goal)) return null;
  if (!grid.isWalkable(start.x, start.y) || !grid.isWalkable(goal.x, goal.y)) return null;

  if (start.x === goal.x && start.y === goal.y) {
    return [{ x: start.x, y: start.y }];
  }

  const total = cols * rows;
  const toId = (x, y) => y * cols + x;
  const gScore = new Float64Array(total).fill(Infinity);
  const cameFrom = new Int32Array(total).fill(-1);
  const closed = new Uint8Array(total);

  const startId = toId(start.x, start.y);
  const goalId = toId(goal.x, goal.y);
  const open = new MinHeap();
  let insertionOrder = 0;

  gScore[startId] = 0;
  const startH = manhattanDistance(start, goal);
  open.push({ id: startId, f: startH, g: 0, h: startH, order: insertionOrder++ });

  while (open.size > 0) {
    const current = open.pop();
    if (closed[current.id]) continue;
    closed[current.id] = 1;

    if (current.id === goalId) {
      return reconstructPath(cameFrom, startId, goalId, cols);
    }

    const cx = current.id % cols;
    const cy = Math.floor(current.id / cols);

    for (const direction of DIRECTION_ORDER) {
      const delta = DIRECTION_DELTAS[direction];
      const nx = cx + delta.x;
      const ny = cy + delta.y;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (!grid.isWalkable(nx, ny)) continue;

      const neighborId = toId(nx, ny);
      if (closed[neighborId]) continue;

      const tentativeG = gScore[current.id] + 1;
      if (tentativeG < gScore[neighborId]) {
        gScore[neighborId] = tentativeG;
        cameFrom[neighborId] = current.id;
        const h = Math.abs(nx - goal.x) + Math.abs(ny - goal.y);
        open.push({ id: neighborId, f: tentativeG + h, g: tentativeG, h, order: insertionOrder++ });
      }
    }
  }

  return null;
}

/**
 * Encontra a rota mais curta de `start` até qualquer célula ortogonalmente
 * adjacente e transitável de `target`.
 *
 * Útil para aproximação corpo a corpo: o alvo ocupa a própria célula, então o
 * atacante precisa parar em um vizinho livre. Se já estiver adjacente, devolve
 * apenas `[start]`. Empates são resolvidos pela ordem fixa `DIRECTION_ORDER`
 * ao redor do alvo, preservando o determinismo.
 *
 * @param {{cols: number, rows: number, isWalkable: (x: number, y: number) => boolean}} grid
 * @param {{x: number, y: number}} start Célula inicial (deve ser transitável).
 * @param {{x: number, y: number}} target Célula do alvo.
 * @param {Function} [pathfinder=findPath] Busca usada para cada vizinho.
 * @returns {Array<{x: number, y: number}> | null} Caminho completo (inclui `start`) ou null.
 */
export function findPathToAdjacent(grid, start, target, pathfinder = findPath) {
  if (!grid || typeof grid.isWalkable !== 'function') {
    throw new TypeError('findPathToAdjacent: a grade precisa implementar isWalkable(x, y).');
  }
  const valid = (cell) =>
    cell && Number.isInteger(cell.x) && Number.isInteger(cell.y) &&
    cell.x >= 0 && cell.y >= 0 && cell.x < grid.cols && cell.y < grid.rows;
  if (!valid(start) || !valid(target)) return null;
  if (!grid.isWalkable(start.x, start.y)) return null;

  const distance = manhattanDistance(start, target);
  if (distance <= 1) return [{ x: start.x, y: start.y }];

  let best = null;
  for (const direction of DIRECTION_ORDER) {
    const delta = DIRECTION_DELTAS[direction];
    const neighbor = { x: target.x + delta.x, y: target.y + delta.y };
    if (!valid(neighbor) || !grid.isWalkable(neighbor.x, neighbor.y)) continue;
    if (neighbor.x === start.x && neighbor.y === start.y) {
      return [{ x: start.x, y: start.y }];
    }
    const candidate = pathfinder(grid, start, neighbor);
    if (candidate && (best === null || candidate.length < best.length)) {
      best = candidate;
    }
  }
  return best;
}

/**
 * Reconstrói o caminho a partir dos predecessores.
 *
 * @param {Int32Array} cameFrom Predecessor de cada célula.
 * @param {number} startId Id da célula inicial.
 * @param {number} goalId Id da célula final.
 * @param {number} cols Número de colunas.
 * @returns {Array<{x: number, y: number}>}
 */
function reconstructPath(cameFrom, startId, goalId, cols) {
  const path = [];
  let current = goalId;
  while (current !== -1) {
    path.push({ x: current % cols, y: Math.floor(current / cols) });
    if (current === startId) break;
    current = cameFrom[current];
  }
  return path.reverse();
}
