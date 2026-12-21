import test from 'node:test';
import assert from 'node:assert/strict';

import {
  angleBetweenDegrees,
  canSeeTarget,
  hasLineOfSight,
  isWithinVisionCone,
} from '../js/systems/vision.js';
import { ENEMY_TYPES } from '../js/config/enemyConfig.js';

const VISION = ENEMY_TYPES.skeleton.vision; // alcance 8, cone 120°

function mapFromLayout(layout) {
  const rows = layout.length;
  const cols = layout[0].length;
  return {
    cols,
    rows,
    isWalkable(x, y) {
      if (x < 0 || y < 0 || x >= cols || y >= rows) return false;
      return layout[y][x] !== '#';
    },
  };
}

const OPEN = mapFromLayout([
  '...........',
  '...........',
  '...........',
  '...........',
  '...........',
  '...........',
  '...........',
  '...........',
  '...........',
  '...........',
]);

test('angleBetweenDegrees cobre 0, 45, 90 e 180 graus', () => {
  assert.ok(Math.abs(angleBetweenDegrees(1, 0, 1, 0) - 0) < 1e-9);
  assert.ok(Math.abs(angleBetweenDegrees(1, 0, 1, 1) - 45) < 1e-9);
  assert.ok(Math.abs(angleBetweenDegrees(1, 0, 0, 1) - 90) < 1e-9);
  assert.ok(Math.abs(angleBetweenDegrees(1, 0, -1, 0) - 180) < 1e-9);
  assert.equal(angleBetweenDegrees(0, 0, 1, 0), 0, 'vetor nulo não gera NaN');
});

test('cone de visão: frente e laterais até 60° entram; costas e fora do alcance não', () => {
  const origin = { x: 5, y: 5 };
  assert.equal(isWithinVisionCone(origin, 'se', { x: 8, y: 5 }, VISION), true, 'frente');
  assert.equal(isWithinVisionCone(origin, 'se', { x: 13, y: 5 }, VISION), true, 'alcance 8');
  assert.equal(isWithinVisionCone(origin, 'se', { x: 14, y: 5 }, VISION), false, 'alcance 9');
  assert.equal(isWithinVisionCone(origin, 'se', { x: 8, y: 10 }, VISION), true, '≈59° dentro do cone');
  assert.equal(isWithinVisionCone(origin, 'se', { x: 8, y: 11 }, VISION), false, '≈63° fora do cone');
  assert.equal(isWithinVisionCone(origin, 'se', { x: 2, y: 5 }, VISION), false, 'atrás');
  assert.equal(isWithinVisionCone(origin, 'se', { x: 5, y: 8 }, VISION), false, '90° fora do cone');
  assert.equal(isWithinVisionCone(origin, 'se', origin, VISION), true, 'mesma célula');

  // Gira o cone para as outras três direções.
  assert.equal(isWithinVisionCone(origin, 'sw', { x: 5, y: 8 }, VISION), true);
  assert.equal(isWithinVisionCone(origin, 'ne', { x: 5, y: 2 }, VISION), true);
  assert.equal(isWithinVisionCone(origin, 'nw', { x: 2, y: 5 }, VISION), true);
  assert.equal(isWithinVisionCone(origin, 'x', { x: 8, y: 5 }, VISION), false);
  assert.equal(isWithinVisionCone(origin, 'se', { x: 8, y: 5 }, { range: -1, fovDegrees: 120 }), false);
});

test('linha de visão é bloqueada por paredes e obstáculos entre origem e alvo', () => {
  const corridor = mapFromLayout([
    '.....',
    '..#..',
    '.....',
  ]);
  assert.equal(hasLineOfSight(corridor, { x: 0, y: 1 }, { x: 4, y: 1 }), false, 'parede no meio');
  assert.equal(hasLineOfSight(corridor, { x: 0, y: 0 }, { x: 4, y: 0 }), true, 'parede fora da linha');
  assert.equal(hasLineOfSight(corridor, { x: 1, y: 1 }, { x: 2, y: 1 }), true, 'parede é o destino: não bloqueia');
  assert.equal(hasLineOfSight(corridor, { x: 2, y: 1 }, { x: 3, y: 1 }), true, 'parede é a origem: não bloqueia');

  const diagonal = mapFromLayout([
    '...',
    '.#.',
    '...',
  ]);
  assert.equal(hasLineOfSight(diagonal, { x: 0, y: 0 }, { x: 2, y: 2 }), false, 'parede no meio da diagonal');
  assert.equal(hasLineOfSight(OPEN, { x: 0, y: 0 }, { x: 4, y: 4 }), true);
});

test('canSeeTarget exige cone e linha de visão livres', () => {
  const blocked = mapFromLayout([
    '...#...',
    '.......',
    '.......',
  ]);
  assert.equal(canSeeTarget(OPEN, { x: 1, y: 0 }, 'se', { x: 4, y: 0 }, VISION), true);
  assert.equal(canSeeTarget(blocked, { x: 1, y: 0 }, 'se', { x: 5, y: 0 }, VISION), false, 'parede bloqueia');
  assert.equal(canSeeTarget(blocked, { x: 1, y: 1 }, 'se', { x: 5, y: 1 }, VISION), true);
  assert.equal(canSeeTarget(OPEN, { x: 1, y: 0 }, 'nw', { x: 4, y: 0 }, VISION), false, 'fora do cone');

  // Objetos do mapa (isWalkable false) também bloqueiam a visão.
  const withCrate = { cols: 7, rows: 3, isWalkable: (x, y) => !(x === 3 && y === 1) };
  assert.equal(canSeeTarget(withCrate, { x: 1, y: 1 }, 'se', { x: 5, y: 1 }, VISION), false);
});

test('hasLineOfSight valida o mapa', () => {
  assert.throws(() => hasLineOfSight({}, { x: 0, y: 0 }, { x: 1, y: 0 }), TypeError);
  assert.equal(hasLineOfSight(OPEN, null, { x: 1, y: 0 }), false);
});
