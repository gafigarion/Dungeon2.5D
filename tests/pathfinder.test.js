import test from 'node:test';
import assert from 'node:assert/strict';

import { findPath, findPathToAdjacent, manhattanDistance } from '../js/systems/pathfinder.js';
import { directionBetween } from '../js/systems/directions.js';

/**
 * Cria uma grade de teste a partir de um desenho em texto.
 * '#' = bloqueado; qualquer outro caractere = livre.
 */
function gridFromLayout(layout) {
  const rows = layout.length;
  const cols = layout[0].length;
  return {
    cols,
    rows,
    layout,
    isWalkable(x, y) {
      if (x < 0 || y < 0 || x >= cols || y >= rows) return false;
      return layout[y][x] !== '#';
    },
  };
}

function assertValidPath(grid, path, start, goal) {
  assert.ok(Array.isArray(path), 'caminho deveria existir');
  assert.deepEqual(path[0], start);
  assert.deepEqual(path[path.length - 1], goal);
  for (let i = 0; i < path.length; i += 1) {
    assert.equal(grid.isWalkable(path[i].x, path[i].y), true, `célula ${i} bloqueada`);
    if (i > 0) {
      assert.ok(directionBetween(path[i - 1], path[i]), 'passo deve ser ortogonal e adjacente');
    }
  }
}

test('manhattanDistance mede a distância ortogonal', () => {
  assert.equal(manhattanDistance({ x: 1, y: 2 }, { x: 4, y: 0 }), 5);
  assert.equal(manhattanDistance({ x: 3, y: 3 }, { x: 3, y: 3 }), 0);
});

test('retorna o caminho mais curto em campo aberto', () => {
  const grid = gridFromLayout([
    '.....',
    '.....',
    '.....',
  ]);
  const start = { x: 0, y: 0 };
  const goal = { x: 4, y: 2 };
  const path = findPath(grid, start, goal);
  assertValidPath(grid, path, start, goal);
  assert.equal(path.length - 1, 6, '6 passos é o mínimo possível');
});

test('start igual a goal devolve um caminho de uma célula', () => {
  const grid = gridFromLayout(['...', '...']);
  assert.deepEqual(findPath(grid, { x: 1, y: 1 }, { x: 1, y: 1 }), [{ x: 1, y: 1 }]);
});

test('contorna obstáculos e não atravessa células bloqueadas', () => {
  const grid = gridFromLayout([
    '.....',
    '.###.',
    '.#.#.',
    '.#...',
    '.....',
  ]);
  const start = { x: 0, y: 1 };
  const goal = { x: 3, y: 3 };
  const path = findPath(grid, start, goal);
  assertValidPath(grid, path, start, goal);
  // A rota precisa sair pelo corredor de baixo ou de cima; nunca pelo muro.
  assert.ok(path.every((cell) => !(cell.y === 1 && cell.x >= 1 && cell.x <= 3)));
});

test('encontra a única passagem de um labirinto', () => {
  const grid = gridFromLayout([
    '#######',
    '#.....#',
    '#.###.#',
    '#.#...#',
    '#.#.###',
    '#...#.#',
    '###.#.#',
    '#.....#',
    '#######',
  ]);
  const start = { x: 1, y: 1 };
  const goal = { x: 5, y: 7 };
  const path = findPath(grid, start, goal);
  assertValidPath(grid, path, start, goal);
});

test('retorna null quando não existe rota', () => {
  const grid = gridFromLayout([
    '..#..',
    '..#..',
    '..#..',
  ]);
  assert.equal(findPath(grid, { x: 0, y: 0 }, { x: 4, y: 0 }), null);
});

test('retorna null para origem, destino ou coordenadas inválidas', () => {
  const grid = gridFromLayout([
    '.#.',
    '...',
  ]);
  assert.equal(findPath(grid, { x: 0, y: 0 }, { x: 1, y: 0 }), null, 'destino bloqueado');
  assert.equal(findPath(grid, { x: 1, y: 0 }, { x: 2, y: 1 }), null, 'origem bloqueada');
  assert.equal(findPath(grid, { x: 0, y: 0 }, { x: 9, y: 9 }), null, 'fora do mapa');
  assert.equal(findPath(grid, { x: -1, y: 0 }, { x: 0, y: 0 }), null, 'origem negativa');
  assert.equal(findPath(grid, { x: 0, y: 1 }, { x: 1.5, y: 0 }), null, 'coordenada fracionária');
  assert.equal(findPath(grid, null, { x: 0, y: 0 }), null);
});

test('é determinístico: duas execuções devolvem o mesmo caminho', () => {
  const grid = gridFromLayout([
    '.....',
    '.#.#.',
    '.....',
    '.#.#.',
    '.....',
  ]);
  const first = findPath(grid, { x: 0, y: 0 }, { x: 4, y: 4 });
  const second = findPath(grid, { x: 0, y: 0 }, { x: 4, y: 4 });
  assert.deepEqual(first, second);
  assertValidPath(grid, first, { x: 0, y: 0 }, { x: 4, y: 4 });
});

test('exige uma grade com isWalkable', () => {
  assert.throws(() => findPath({}, { x: 0, y: 0 }, { x: 0, y: 0 }), TypeError);
  assert.throws(() => findPathToAdjacent({}, { x: 0, y: 0 }, { x: 0, y: 0 }), TypeError);
});

test('findPathToAdjacent para em um vizinho ortogonal livre do alvo', () => {
  const grid = gridFromLayout([
    '.....',
    '.....',
    '.....',
  ]);
  const start = { x: 0, y: 0 };
  const target = { x: 3, y: 0 };
  const path = findPathToAdjacent(grid, start, target);
  assert.ok(path);
  assert.deepEqual(path[0], start);
  assert.equal(manhattanDistance(path.at(-1), target), 1, 'termina adjacente ao alvo');
  assert.equal(path.length, 3, 'rota mais curta possível');
  for (const cell of path) assert.equal(grid.isWalkable(cell.x, cell.y), true);
});

test('findPathToAdjacent devolve só a origem quando já está adjacente', () => {
  const grid = gridFromLayout([
    '...',
    '...',
    '...',
  ]);
  assert.deepEqual(findPathToAdjacent(grid, { x: 1, y: 0 }, { x: 0, y: 0 }), [{ x: 1, y: 0 }]);
  // Alvo ocupando a própria célula: o A* não precisa visitá-la.
  const occupied = {
    cols: 3,
    rows: 3,
    isWalkable: (x, y) => !(x === 2 && y === 2),
  };
  const path = findPathToAdjacent(occupied, { x: 0, y: 0 }, { x: 2, y: 2 });
  assert.ok(path);
  assert.equal(manhattanDistance(path.at(-1), { x: 2, y: 2 }), 1);
  assert.ok(path.every((cell) => !(cell.x === 2 && cell.y === 2)));
});

test('findPathToAdjacent contorna obstáculos e escolhe o único vizinho acessível', () => {
  const enclosed = gridFromLayout([
    '.....',
    '..#..',
    '.#...',
    '..#..',
    '.....',
  ]);
  // Alvo em (2,2); vizinhos (2,1), (1,2) e (2,3) são paredes; só (3,2) é livre.
  const path = findPathToAdjacent(enclosed, { x: 0, y: 0 }, { x: 2, y: 2 });
  assert.ok(path);
  assert.deepEqual(path.at(-1), { x: 3, y: 2 });
  for (const cell of path) assert.equal(enclosed.isWalkable(cell.x, cell.y), true);

  const walled = gridFromLayout([
    '.....',
    '..#..',
    '.###.',
    '..#..',
    '.....',
  ]);
  assert.equal(findPathToAdjacent(walled, { x: 0, y: 0 }, { x: 2, y: 2 }), null);
});

test('findPathToAdjacent é determinístico em empates e valida entradas', () => {
  const grid = gridFromLayout([
    '.....',
    '.....',
    '.....',
    '.....',
    '.....',
  ]);
  const first = findPathToAdjacent(grid, { x: 2, y: 2 }, { x: 0, y: 0 });
  const second = findPathToAdjacent(grid, { x: 2, y: 2 }, { x: 0, y: 0 });
  assert.deepEqual(first, second);
  assert.equal(manhattanDistance(first.at(-1), { x: 0, y: 0 }), 1);
  assert.deepEqual(first.at(-1), { x: 1, y: 0 }, 'primeiro vizinho na ordem SE, SW, NE, NW');

  assert.equal(findPathToAdjacent(grid, null, { x: 0, y: 0 }), null);
  assert.equal(findPathToAdjacent(grid, { x: 0, y: 0 }, { x: 9, y: 0 }), null);
  assert.equal(findPathToAdjacent(grid, { x: 0.5, y: 0 }, { x: 0, y: 0 }), null);
});
