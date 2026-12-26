import test from 'node:test';
import assert from 'node:assert/strict';

import { SkeletonAI, AI_EVENTS, AI_STATES } from '../js/systems/skeletonAI.js';
import {
  TURN_ACTIONS,
  TURN_PHASES,
  WAIT_DECISIONS,
  resolveWaitRequest,
  runEnemyMoveTurn,
  runHeroAttackTurn,
  runWaitTurn,
  shouldConsumeQueuedWait,
} from '../js/systems/turns.js';
import { ENEMY_TYPES } from '../js/config/enemyConfig.js';
import { manhattanDistance } from '../js/systems/pathfinder.js';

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

function openGrid(cols = 9, rows = 3) {
  return gridFromLayout(Array.from({ length: rows }, () => '.'.repeat(cols)));
}

function makeConfig({ vision = {}, ai = {}, tileDurationSeconds = 0.1 } = {}) {
  const base = ENEMY_TYPES.skeleton;
  return {
    ...base,
    tileDurationSeconds,
    vision: { range: 4, fovDegrees: 120, ...vision },
    ai: { ...base.ai, ...ai },
  };
}

function createEnemy(id, map, { x, y, facing = 'se', patrol = [], config = makeConfig() }) {
  const ai = new SkeletonAI({ id, x, y, facing, patrol, map, config });
  return { id, ai };
}

function finishMovement(enemy) {
  if (enemy.ai.movement.isMoving) {
    enemy.ai.movement.update(enemy.ai.movement.tileDuration + 1e-6);
  }
}

test('turno de movimento dá no máximo um passo a cada inimigo vivo', () => {
  const map = openGrid(8, 3);
  const a = createEnemy('a', map, { x: 1, y: 1, patrol: [{ x: 3, y: 1 }] });
  const b = createEnemy('b', map, { x: 5, y: 1, patrol: [{ x: 5, y: 2 }] });
  const dead = createEnemy('morto', map, { x: 7, y: 1, patrol: [{ x: 7, y: 2 }] });
  dead.ai.kill();

  const results = runEnemyMoveTurn({ enemies: [a, b, dead], hero: null });

  assert.deepEqual(results.map((result) => result.enemyId), ['a', 'b']);
  for (const result of results) {
    assert.equal(result.action, TURN_ACTIONS.MOVE);
    assert.equal(result.moved, true);
    assert.equal(result.events.length, 0);
    assert.equal(Object.isFrozen(result), true);
  }

  // Cada um avança exatamente uma célula na direção do waypoint, sem pular.
  assert.deepEqual(a.ai.cell, { x: 2, y: 1 });
  assert.deepEqual(a.ai.movement.remainingCells, [{ x: 2, y: 1 }]);
  assert.equal(manhattanDistance(a.ai.cell, { x: 1, y: 1 }), 1);
  assert.deepEqual(b.ai.cell, { x: 5, y: 2 });
  assert.equal(manhattanDistance(b.ai.cell, { x: 5, y: 1 }), 1);

  finishMovement(a);
  finishMovement(b);
  assert.deepEqual(a.ai.movement.position, { x: 2, y: 1 });
  assert.deepEqual(b.ai.movement.position, { x: 5, y: 2 });
  assert.deepEqual(dead.ai.cell, { x: 7, y: 1 }, 'inimigo morto não age');
});

test('inimigos vivos bloqueiam a célula de destino uns dos outros no mesmo turno', () => {
  const map = openGrid(5, 1);
  const a = createEnemy('a', map, { x: 1, y: 0, patrol: [{ x: 2, y: 0 }] });
  const b = createEnemy('b', map, { x: 3, y: 0, patrol: [{ x: 2, y: 0 }] });

  const results = runEnemyMoveTurn({ enemies: [a, b], hero: null });

  assert.deepEqual(a.ai.cell, { x: 2, y: 0 });
  assert.equal(results[0].moved, true);
  assert.equal(b.ai.movement.isMoving, false, 'segundo inimigo não ocupa o destino do primeiro');
  assert.deepEqual(b.ai.cell, { x: 3, y: 0 });
  assert.equal(results[1].moved, false);
});

test('turno de ataque: alvo vivo revida e os demais inimigos dão um passo', () => {
  const map = openGrid(9, 3);
  const target = createEnemy('alvo', map, {
    x: 2,
    y: 1,
    patrol: [{ x: 2, y: 2 }],
  });
  const other = createEnemy('outro', map, {
    x: 6,
    y: 1,
    patrol: [{ x: 8, y: 1 }],
  });
  const hero = { x: 1, y: 1, alive: true };

  const results = runHeroAttackTurn({
    enemies: [target, other],
    hero,
    targetId: 'alvo',
  });

  assert.equal(results.length, 2);
  const targetResult = results.find((result) => result.enemyId === 'alvo');
  const otherResult = results.find((result) => result.enemyId === 'outro');

  assert.equal(targetResult.action, TURN_ACTIONS.RETALIATE);
  assert.equal(targetResult.moved, false);
  assert.equal(targetResult.events.length, 1);
  assert.equal(targetResult.events[0].type, AI_EVENTS.ATTACK);
  assert.equal(targetResult.events[0].enemyId, 'alvo');
  assert.equal(targetResult.events[0].direction, 'nw');
  assert.deepEqual(targetResult.events[0].target, { x: 1, y: 1 });
  assert.deepEqual(target.ai.cell, { x: 2, y: 1 }, 'alvo não anda no turno de ataque');
  assert.equal(target.ai.movement.isMoving, false);

  assert.equal(otherResult.action, TURN_ACTIONS.MOVE);
  assert.equal(otherResult.moved, true);
  assert.equal(otherResult.events.length, 0);
  assert.deepEqual(other.ai.cell, { x: 7, y: 1 });
  assert.equal(manhattanDistance(other.ai.cell, { x: 6, y: 1 }), 1);
});

test('turno de ataque: alvo morto não revida e os demais continuam agindo', () => {
  const map = openGrid(9, 3);
  const target = createEnemy('alvo', map, {
    x: 2,
    y: 1,
    patrol: [{ x: 2, y: 2 }],
  });
  const other = createEnemy('outro', map, {
    x: 6,
    y: 1,
    patrol: [{ x: 8, y: 1 }],
  });
  target.ai.kill();

  const results = runHeroAttackTurn({
    enemies: [target, other],
    hero: { x: 1, y: 1 },
    targetId: 'alvo',
  });

  assert.equal(results.length, 1);
  assert.equal(results[0].enemyId, 'outro');
  assert.equal(results[0].action, TURN_ACTIONS.MOVE);
  assert.equal(results[0].events.length, 0);
  assert.equal(other.ai.movement.isMoving, true);
  assert.deepEqual(other.ai.cell, { x: 7, y: 1 });
});

test('turno de ataque: alvo vivo fora de alcance não emite ataque', () => {
  const map = openGrid(9, 3);
  const target = createEnemy('alvo', map, { x: 2, y: 1 });
  const results = runHeroAttackTurn({
    enemies: [target],
    hero: { x: 5, y: 1 },
    targetId: 'alvo',
  });
  assert.equal(results.length, 1);
  assert.equal(results[0].action, TURN_ACTIONS.RETALIATE);
  assert.equal(results[0].events.length, 0);
  assert.equal(results[0].moved, false);
  assert.deepEqual(target.ai.cell, { x: 2, y: 1 });
});

test('turno de movimento não ataca mesmo com o herói adjacente em perseguição', () => {
  const map = openGrid(5, 3);
  const enemy = createEnemy('perseguidor', map, { x: 2, y: 1 });
  const hero = { x: 4, y: 1, alive: true };

  // Leva até o estado de perseguição e para adjacente ao herói.
  enemy.ai.takeTurn({ hero });
  enemy.ai.takeTurn({ hero });
  finishMovement(enemy);
  assert.equal(enemy.ai.state, AI_STATES.CHASE);
  assert.deepEqual(enemy.ai.cell, { x: 3, y: 1 });

  const results = runEnemyMoveTurn({
    enemies: [enemy],
    hero: { x: 4, y: 1, alive: true },
  });
  assert.equal(results.length, 1);
  assert.equal(results[0].action, TURN_ACTIONS.MOVE);
  assert.equal(results[0].events.length, 0);
  assert.equal(results[0].moved, false);
  assert.equal(enemy.ai.movement.isMoving, false);
  assert.deepEqual(enemy.ai.cell, { x: 3, y: 1 });
  assert.equal(enemy.ai.movement.direction, 'se');
});

test('turnos respeitam células reservadas pela rota do herói (blockedCells)', () => {
  const map = openGrid(5, 1);
  const enemy = createEnemy('a', map, { x: 1, y: 0, patrol: [{ x: 4, y: 0 }] });

  const results = runEnemyMoveTurn({
    enemies: [enemy],
    hero: { x: 0, y: 0, alive: true },
    blockedCells: [{ x: 2, y: 0 }],
  });

  assert.equal(results[0].moved, false);
  assert.deepEqual(enemy.ai.cell, { x: 1, y: 0 });
  assert.equal(enemy.ai.movement.isMoving, false);

  // Sem o bloqueio extra, um inimigo equivalente avança para (2, 0).
  const openEnemy = createEnemy('b', map, { x: 1, y: 0, patrol: [{ x: 4, y: 0 }] });
  const openResults = runEnemyMoveTurn({
    enemies: [openEnemy],
    hero: { x: 0, y: 0, alive: true },
  });
  assert.equal(openResults[0].moved, true);
  assert.deepEqual(openEnemy.ai.cell, { x: 2, y: 0 });
});

test('turno de ataque: alvo revida e demais respeitam as células reservadas', () => {
  const map = openGrid(7, 1);
  const target = createEnemy('alvo', map, { x: 1, y: 0, patrol: [{ x: 1, y: 0 }] });
  const other = createEnemy('outro', map, { x: 3, y: 0, patrol: [{ x: 6, y: 0 }] });

  const results = runHeroAttackTurn({
    enemies: [target, other],
    hero: { x: 0, y: 0, alive: true },
    targetId: 'alvo',
    blockedCells: [{ x: 4, y: 0 }],
  });

  const targetResult = results.find((result) => result.enemyId === 'alvo');
  const otherResult = results.find((result) => result.enemyId === 'outro');
  assert.equal(targetResult.action, TURN_ACTIONS.RETALIATE);
  assert.equal(targetResult.events.length, 1);
  assert.equal(targetResult.events[0].type, AI_EVENTS.ATTACK);
  assert.equal(otherResult.moved, false);
  assert.deepEqual(other.ai.cell, { x: 3, y: 0 });
});

test('turno de espera dá no máximo um passo por inimigo vivo, sem ataques', () => {
  const map = openGrid(8, 3);
  const chaser = createEnemy('perseguidor', map, { x: 2, y: 1 });
  const patroller = createEnemy('patrulha', map, {
    x: 6,
    y: 1,
    patrol: [{ x: 6, y: 2 }],
  });
  const dead = createEnemy('morto', map, { x: 7, y: 2, patrol: [{ x: 7, y: 1 }] });
  dead.ai.kill();
  const hero = { x: 4, y: 1, alive: true };

  // Levado até a perseguição, colado no herói.
  chaser.ai.takeTurn({ hero });
  chaser.ai.takeTurn({ hero });
  finishMovement(chaser);
  assert.equal(chaser.ai.state, AI_STATES.CHASE);
  assert.deepEqual(chaser.ai.cell, { x: 3, y: 1 });

  const results = runWaitTurn({ enemies: [chaser, patroller, dead], hero });

  assert.deepEqual(results.map((result) => result.enemyId), ['perseguidor', 'patrulha']);
  for (const result of results) {
    assert.equal(result.action, TURN_ACTIONS.MOVE);
    assert.equal(result.events.length, 0, 'espera nunca gera ataque');
    assert.equal(Object.isFrozen(result), true);
  }

  assert.equal(results[0].moved, false, 'adjacente ao herói, apenas encara sem atacar');
  assert.deepEqual(chaser.ai.cell, { x: 3, y: 1 });
  assert.equal(chaser.ai.movement.isMoving, false);
  assert.equal(chaser.ai.movement.direction, 'se');

  assert.equal(results[1].moved, true, 'demais inimigos dão um passo de patrulha');
  assert.deepEqual(patroller.ai.cell, { x: 6, y: 2 });
  assert.deepEqual(patroller.ai.movement.remainingCells, [{ x: 6, y: 2 }]);

  assert.deepEqual(dead.ai.cell, { x: 7, y: 2 }, 'inimigo morto não age');
});

test('resolveWaitRequest decide entre consumir, agendar e ignorar a espera', () => {
  assert.equal(resolveWaitRequest(), WAIT_DECISIONS.START);
  assert.equal(
    resolveWaitRequest({ phase: TURN_PHASES.HERO, moving: false }),
    WAIT_DECISIONS.START,
  );
  assert.equal(
    resolveWaitRequest({ phase: TURN_PHASES.HERO, moving: true }),
    WAIT_DECISIONS.QUEUE,
    'em passo no turno do herói fica agendada',
  );
  assert.equal(
    resolveWaitRequest({ phase: TURN_PHASES.ENEMIES, moving: false }),
    WAIT_DECISIONS.QUEUE,
  );
  assert.equal(
    resolveWaitRequest({ phase: TURN_PHASES.ENEMIES, moving: true }),
    WAIT_DECISIONS.QUEUE,
  );
  assert.equal(
    resolveWaitRequest({ waitQueued: true }),
    WAIT_DECISIONS.ALREADY_QUEUED,
    'no máximo uma espera agendada',
  );
  assert.equal(
    resolveWaitRequest({ waitQueued: true, phase: TURN_PHASES.ENEMIES, moving: true }),
    WAIT_DECISIONS.ALREADY_QUEUED,
  );
  assert.equal(
    resolveWaitRequest({ defeated: true, waitQueued: true }),
    WAIT_DECISIONS.IGNORE,
  );
  assert.equal(
    resolveWaitRequest({ inventoryOpen: true, moving: true }),
    WAIT_DECISIONS.IGNORE,
  );
});

test('shouldConsumeQueuedWait só consome na fase do herói, parado e sem bloqueios', () => {
  assert.equal(shouldConsumeQueuedWait({ waitQueued: true }), true);
  assert.equal(shouldConsumeQueuedWait({ waitQueued: false }), false);
  assert.equal(shouldConsumeQueuedWait({ waitQueued: true, moving: true }), false);
  assert.equal(
    shouldConsumeQueuedWait({ waitQueued: true, phase: TURN_PHASES.ENEMIES }),
    false,
  );
  assert.equal(shouldConsumeQueuedWait({ waitQueued: true, defeated: true }), false);
  assert.equal(shouldConsumeQueuedWait({ waitQueued: true, inventoryOpen: true }), false);
});
