import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DIRECTION_DELTAS,
  DIRECTION_LABELS,
  DIRECTION_ORDER,
  DIRECTIONS,
  directionBetween,
  directionFromDelta,
  oppositeDirection,
  rowForDirection,
} from '../js/systems/directions.js';

test('as quatro direções mapeiam os vizinhos ortogonais isométricos', () => {
  assert.deepEqual(DIRECTION_DELTAS[DIRECTIONS.SE], { x: 1, y: 0 });
  assert.deepEqual(DIRECTION_DELTAS[DIRECTIONS.SW], { x: 0, y: 1 });
  assert.deepEqual(DIRECTION_DELTAS[DIRECTIONS.NE], { x: 0, y: -1 });
  assert.deepEqual(DIRECTION_DELTAS[DIRECTIONS.NW], { x: -1, y: 0 });

  assert.equal(directionFromDelta(1, 0), DIRECTIONS.SE);
  assert.equal(directionFromDelta(0, 1), DIRECTIONS.SW);
  assert.equal(directionFromDelta(0, -1), DIRECTIONS.NE);
  assert.equal(directionFromDelta(-1, 0), DIRECTIONS.NW);
});

test('movimentos diagonais, nulos ou distantes não têm direção', () => {
  assert.equal(directionFromDelta(1, 1), null);
  assert.equal(directionFromDelta(-1, -1), null);
  assert.equal(directionFromDelta(0, 0), null);
  assert.equal(directionFromDelta(2, 0), null);
});

test('directionBetween liga células vizinhas e rejeita não vizinhas', () => {
  const origin = { x: 5, y: 5 };
  assert.equal(directionBetween(origin, { x: 6, y: 5 }), DIRECTIONS.SE);
  assert.equal(directionBetween(origin, { x: 5, y: 6 }), DIRECTIONS.SW);
  assert.equal(directionBetween(origin, { x: 5, y: 4 }), DIRECTIONS.NE);
  assert.equal(directionBetween(origin, { x: 4, y: 5 }), DIRECTIONS.NW);
  assert.equal(directionBetween(origin, { x: 6, y: 6 }), null);
  assert.equal(directionBetween(origin, origin), null);
});

test('a ordem das linhas do spritesheet segue SE, SW, NE, NW', () => {
  assert.deepEqual(DIRECTION_ORDER, ['se', 'sw', 'ne', 'nw']);
  assert.equal(rowForDirection(DIRECTIONS.SE), 0);
  assert.equal(rowForDirection(DIRECTIONS.SW), 1);
  assert.equal(rowForDirection(DIRECTIONS.NE), 2);
  assert.equal(rowForDirection(DIRECTIONS.NW), 3);
  assert.equal(rowForDirection('invalida'), -1);
});

test('direções opostas e rótulos em português', () => {
  assert.equal(oppositeDirection(DIRECTIONS.SE), DIRECTIONS.NW);
  assert.equal(oppositeDirection(DIRECTIONS.NW), DIRECTIONS.SE);
  assert.equal(oppositeDirection(DIRECTIONS.SW), DIRECTIONS.NE);
  assert.equal(oppositeDirection(DIRECTIONS.NE), DIRECTIONS.SW);
  assert.equal(oppositeDirection('x'), null);

  assert.equal(DIRECTION_LABELS.se, 'Sudeste');
  assert.equal(DIRECTION_LABELS.sw, 'Sudoeste');
  assert.equal(DIRECTION_LABELS.ne, 'Nordeste');
  assert.equal(DIRECTION_LABELS.nw, 'Noroeste');
});
