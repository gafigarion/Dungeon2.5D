import test from 'node:test';
import assert from 'node:assert/strict';

import {
  depthKey,
  getGridWorldBounds,
  gridToWorld,
  isPointInPolygon,
  isPointInTile,
  worldToFractionalGrid,
  worldToGrid,
} from '../js/systems/isoMath.js';

test('gridToWorld projeta a grade em losangos 2:1', () => {
  assert.deepEqual(gridToWorld(0, 0), { x: 0, y: 0 });
  assert.deepEqual(gridToWorld(1, 0), { x: 32, y: 16 });
  assert.deepEqual(gridToWorld(0, 1), { x: -32, y: 16 });
  assert.deepEqual(gridToWorld(2, 3), { x: -32, y: 80 });
  assert.deepEqual(gridToWorld(2, 3, { x: 100, y: 50 }), { x: 68, y: 130 });
});

test('worldToFractionalGrid é o inverso exato de gridToWorld', () => {
  for (const [x, y] of [[0, 0], [1, 0], [0, 1], [7, 12], [24, 18], [3.25, 9.75]]) {
    const world = gridToWorld(x, y);
    const back = worldToFractionalGrid(world.x, world.y);
    assert.ok(Math.abs(back.x - x) < 1e-9, `x de (${x}, ${y})`);
    assert.ok(Math.abs(back.y - y) < 1e-9, `y de (${x}, ${y})`);
  }
});

test('worldToGrid devolve a célula correta para centros e pontos internos', () => {
  for (const [x, y] of [[0, 0], [5, 9], [17, 4], [22, 16]]) {
    const center = gridToWorld(x, y);
    assert.deepEqual(worldToGrid(center.x, center.y), { x, y });
    // Pontos próximos das bordas do losango ainda pertencem à mesma célula.
    assert.deepEqual(worldToGrid(center.x + 28, center.y), { x, y });
    assert.deepEqual(worldToGrid(center.x - 28, center.y), { x, y });
    assert.deepEqual(worldToGrid(center.x, center.y + 12), { x, y });
    assert.deepEqual(worldToGrid(center.x, center.y - 12), { x, y });
  }
});

test('isPointInTile reconhece o losango e rejeita células vizinhas', () => {
  const center = gridToWorld(3, 4);
  assert.equal(isPointInTile(center.x, center.y, 3, 4), true);
  assert.equal(isPointInTile(center.x + 30, center.y, 3, 4), true);
  assert.equal(isPointInTile(center.x + 34, center.y, 3, 4), false);
  assert.equal(isPointInTile(center.x, center.y + 14, 3, 4), true);
  assert.equal(isPointInTile(center.x, center.y + 18, 3, 4), false);
});

test('depthKey cresce no sentido da câmera', () => {
  assert.equal(depthKey(1, 0), 1);
  assert.equal(depthKey(0, 1), 1);
  assert.ok(depthKey(2, 2) > depthKey(1, 2));
});

test('getGridWorldBounds cobre toda a grade e a altura das paredes', () => {
  const bounds = getGridWorldBounds(3, 2, 0, 0);
  assert.deepEqual(bounds, { x: -64, y: -72, width: 160, height: 136 });

  // Contém os centros e as extremidades superiores/inferiores das paredes.
  const topWall = gridToWorld(0, 0);
  assert.ok(topWall.y - 72 >= bounds.y);
  const rightWallCorner = gridToWorld(2, 0);
  assert.ok(rightWallCorner.x + 32 <= bounds.x + bounds.width);
  const bottomCell = gridToWorld(2, 1);
  assert.ok(bottomCell.y + 16 <= bounds.y + bounds.height);
});

test('isPointInPolygon cobre a área da mesa', () => {
  const square = [
    { x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 },
  ];
  assert.equal(isPointInPolygon(5, 5, square), true);
  assert.equal(isPointInPolygon(15, 5, square), false);
  assert.equal(isPointInPolygon(-1, 5, square), false);

  const triangle = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 }];
  assert.equal(isPointInPolygon(2, 2, triangle), true);
  assert.equal(isPointInPolygon(8, 8, triangle), false);
});

test('geometria: bordas, cantos, células adjacentes, negativas e limites', () => {
  const center = gridToWorld(5, 7);

  // Pontos 1 px dentro dos vértices do losango continuam na célula (5,7).
  for (const [dx, dy] of [[31, 0], [-31, 0], [0, 15], [0, -15], [29, 1], [-29, -1]]) {
    assert.equal(isPointInTile(center.x + dx, center.y + dy, 5, 7), true, `${dx},${dy}`);
    assert.deepEqual(worldToGrid(center.x + dx, center.y + dy), { x: 5, y: 7 });
  }

  // Pontos 1 px além dos vértices caem nas células vizinhas corretas.
  assert.deepEqual(worldToGrid(center.x + 33, center.y), { x: 6, y: 6 });
  assert.deepEqual(worldToGrid(center.x - 33, center.y), { x: 4, y: 8 });
  assert.deepEqual(worldToGrid(center.x, center.y + 17), { x: 6, y: 8 });
  assert.deepEqual(worldToGrid(center.x, center.y - 17), { x: 4, y: 6 });

  // Coordenadas negativas: inverso exato e mesmo arredondamento determinístico.
  for (const [x, y] of [[-1, -1], [-12, -7], [-24, -18], [-0.25, -0.75], [-3.5, -2.25]]) {
    const world = gridToWorld(x, y);
    const back = worldToFractionalGrid(world.x, world.y);
    assert.ok(Math.abs(back.x - x) < 1e-9, `x negativo de (${x}, ${y})`);
    assert.ok(Math.abs(back.y - y) < 1e-9, `y negativo de (${x}, ${y})`);
    assert.deepEqual(worldToGrid(world.x, world.y), {
      x: Math.floor(x + 0.5),
      y: Math.floor(y + 0.5),
    });
  }

  // Limites do mapa 25x19: centros dos quatro cantos e fora das bordas.
  for (const [x, y] of [[0, 0], [24, 0], [0, 18], [24, 18]]) {
    const corner = gridToWorld(x, y);
    assert.deepEqual(worldToGrid(corner.x, corner.y), { x, y });
    assert.equal(isPointInTile(corner.x, corner.y, x, y), true);
  }
  const topLeft = gridToWorld(0, 0);
  assert.deepEqual(worldToGrid(topLeft.x - 40, topLeft.y - 20), { x: -1, y: 0 });
  assert.equal(isPointInTile(topLeft.x - 40, topLeft.y - 20, 0, 0), false);
});

test('isPointInPolygon cobre cantos do hexágono de parede e rejeita os de fora', () => {
  const wallHexagon = [
    { x: 0, y: -72 }, { x: 32, y: -56 }, { x: 32, y: 1 },
    { x: 0, y: 16 }, { x: -32, y: 1 }, { x: -32, y: -56 },
  ];
  // Interior 1–2 px antes de cada vértice/aresta.
  for (const [x, y] of [[0, -70], [30, -55], [31, 0], [0, 14], [-31, 0], [-30, -55], [16, -62]]) {
    assert.equal(isPointInPolygon(x, y, wallHexagon), true, `dentro (${x}, ${y})`);
  }
  // A 1–2 px fora das arestas e cantos.
  for (const [x, y] of [[0, -74], [33, -56], [33, 2], [0, 18], [-33, 2], [-33, -56], [16, -66]]) {
    assert.equal(isPointInPolygon(x, y, wallHexagon), false, `fora (${x}, ${y})`);
  }
});
