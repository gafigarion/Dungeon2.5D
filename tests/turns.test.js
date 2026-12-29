import test from 'node:test';
import assert from 'node:assert/strict';

import { EnemyAI, AI_EVENTS, AI_STATES } from '../js/systems/enemyAI.js';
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
import { HERO_COMBAT_STATS } from '../js/config/combatConfig.js';
import { resolveAttack } from '../js/systems/combat.js';
import { createStats } from '../js/systems/stats.js';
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
  const ai = new EnemyAI({ id, x, y, facing, patrol, map, config });
  return { id, ai };
}

function finishMovement(enemy) {
  if (enemy.ai.movement.isMoving) {
    enemy.ai.movement.update(enemy.ai.movement.tileDuration + 1e-6);
  }
}

function assertAttackEvent(event, { enemyId, direction, target }) {
  assert.equal(event.type, AI_EVENTS.ATTACK);
  if (enemyId !== undefined) assert.equal(event.enemyId, enemyId);
  if (direction !== undefined) assert.equal(event.direction, direction);
  if (target !== undefined) {
    assert.deepEqual(event.target, { x: target.x, y: target.y });
  }
  assert.equal(Object.isFrozen(event), true);
  assert.equal(Object.isFrozen(event.target), true);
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
  assert.equal(results[0].action, TURN_ACTIONS.MOVE);
  assert.equal(results[0].moved, true);
  assert.equal(b.ai.movement.isMoving, false, 'segundo inimigo não ocupa o destino do primeiro');
  assert.equal(results[1].action, TURN_ACTIONS.WAIT);
  assert.deepEqual(b.ai.cell, { x: 3, y: 0 });
  assert.equal(results[1].moved, false);
});

test('turno de ataque do herói: alvo vivo revida pelo turno normal da IA, uma única vez', () => {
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
  // A cena notifica o alvo atingido antes de abrir o turno (onAttacked).
  target.ai.onAttacked(hero);

  const results = runHeroAttackTurn({
    enemies: [target, other],
    hero,
    targetId: 'alvo',
  });

  assert.equal(results.length, 2);
  assert.equal(
    results.filter((result) => result.enemyId === 'alvo').length,
    1,
    'o alvo recebe um único turno por ataque do herói',
  );
  const targetResult = results.find((result) => result.enemyId === 'alvo');
  const otherResult = results.find((result) => result.enemyId === 'outro');

  assert.equal(targetResult.action, TURN_ACTIONS.ATTACK);
  assert.equal(targetResult.moved, false);
  assert.equal(targetResult.events.length, 1, 'sem retaliação duplicada');
  assertAttackEvent(targetResult.events[0], {
    enemyId: 'alvo',
    direction: 'nw',
    target: hero,
  });
  assert.deepEqual(target.ai.cell, { x: 2, y: 1 }, 'alvo não anda no turno em que ataca');
  assert.equal(target.ai.movement.isMoving, false);
  assert.equal(target.ai.state, AI_STATES.CHASE);

  assert.equal(otherResult.action, TURN_ACTIONS.MOVE);
  assert.equal(otherResult.moved, true);
  assert.equal(otherResult.events.length, 0);
  assert.deepEqual(other.ai.cell, { x: 7, y: 1 });
  assert.equal(manhattanDistance(other.ai.cell, { x: 6, y: 1 }), 1);
});

test('turno de ataque: alvo morto não age e os demais continuam agindo', () => {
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

test('turno de ataque: alvo vivo fora de alcance não ataca e age uma única vez', () => {
  const map = openGrid(9, 3);
  const target = createEnemy('alvo', map, { x: 2, y: 1 });
  const hero = { x: 5, y: 1, alive: true };
  target.ai.onAttacked(hero);

  const results = runHeroAttackTurn({
    enemies: [target],
    hero,
    targetId: 'alvo',
  });

  assert.equal(results.length, 1);
  assert.equal(results[0].action, TURN_ACTIONS.MOVE);
  assert.equal(results[0].events.length, 0, 'fora do alcance não emite ataque');
  assert.equal(results[0].moved, true, 'aproxima-se como ação única do turno');
  assert.equal(target.ai.state, AI_STATES.CHASE);
  assert.equal(target.ai.movement.isMoving, true);
  assert.equal(manhattanDistance(target.ai.cell, { x: 2, y: 1 }), 1);
});

test('turno de movimento: inimigo hostil adjacente ataca por iniciativa', () => {
  const map = openGrid(5, 3);
  const enemy = createEnemy('perseguidor', map, { x: 2, y: 1 });
  const hero = { x: 4, y: 1, alive: true };

  // Avista o herói, persegue e para adjacente sem nunca ter sido atacado.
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
  assert.equal(results[0].action, TURN_ACTIONS.ATTACK);
  assert.equal(results[0].moved, false);
  assert.equal(results[0].events.length, 1);
  assertAttackEvent(results[0].events[0], {
    enemyId: 'perseguidor',
    direction: 'se',
    target: { x: 4, y: 1 },
  });
  assert.equal(enemy.ai.movement.isMoving, false, 'não move e ataca no mesmo turno');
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

  assert.equal(results[0].action, TURN_ACTIONS.WAIT);
  assert.equal(results[0].moved, false);
  assert.deepEqual(enemy.ai.cell, { x: 1, y: 0 });
  assert.equal(enemy.ai.movement.isMoving, false);

  // Sem o bloqueio extra, um inimigo equivalente avança para (2, 0).
  const openEnemy = createEnemy('b', map, { x: 1, y: 0, patrol: [{ x: 4, y: 0 }] });
  const openResults = runEnemyMoveTurn({
    enemies: [openEnemy],
    hero: { x: 0, y: 0, alive: true },
  });
  assert.equal(openResults[0].action, TURN_ACTIONS.MOVE);
  assert.equal(openResults[0].moved, true);
  assert.deepEqual(openEnemy.ai.cell, { x: 2, y: 0 });
});

test('turno de ataque: alvo revida e demais respeitam as células reservadas', () => {
  const map = openGrid(7, 1);
  const target = createEnemy('alvo', map, { x: 1, y: 0, patrol: [{ x: 1, y: 0 }] });
  const other = createEnemy('outro', map, { x: 3, y: 0, patrol: [{ x: 6, y: 0 }] });
  const hero = { x: 0, y: 0, alive: true };
  target.ai.onAttacked(hero);

  const results = runHeroAttackTurn({
    enemies: [target, other],
    hero,
    targetId: 'alvo',
    blockedCells: [{ x: 4, y: 0 }],
  });

  const targetResult = results.find((result) => result.enemyId === 'alvo');
  const otherResult = results.find((result) => result.enemyId === 'outro');
  assert.equal(targetResult.action, TURN_ACTIONS.ATTACK);
  assert.equal(targetResult.events.length, 1);
  assertAttackEvent(targetResult.events[0], { enemyId: 'alvo', direction: 'nw', target: hero });
  assert.equal(otherResult.action, TURN_ACTIONS.WAIT);
  assert.equal(otherResult.moved, false);
  assert.deepEqual(other.ai.cell, { x: 3, y: 0 });
});

test('turno de espera: inimigos hostis adjacentes atacam por iniciativa; demais movem', () => {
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

  // Levado até a perseguição, colado no herói, sem ter sido atacado.
  chaser.ai.takeTurn({ hero });
  chaser.ai.takeTurn({ hero });
  finishMovement(chaser);
  assert.equal(chaser.ai.state, AI_STATES.CHASE);
  assert.deepEqual(chaser.ai.cell, { x: 3, y: 1 });

  const results = runWaitTurn({ enemies: [chaser, patroller, dead], hero });

  assert.deepEqual(results.map((result) => result.enemyId), ['perseguidor', 'patrulha']);
  assert.equal(Object.isFrozen(results[0]), true);

  assert.equal(results[0].action, TURN_ACTIONS.ATTACK);
  assert.equal(results[0].moved, false);
  assert.equal(results[0].events.length, 1);
  assertAttackEvent(results[0].events[0], {
    enemyId: 'perseguidor',
    direction: 'se',
    target: { x: 4, y: 1 },
  });
  assert.equal(chaser.ai.movement.isMoving, false);
  assert.deepEqual(chaser.ai.cell, { x: 3, y: 1 });
  assert.equal(chaser.ai.movement.direction, 'se');

  assert.equal(results[1].action, TURN_ACTIONS.MOVE);
  assert.equal(results[1].events.length, 0);
  assert.equal(results[1].moved, true);
  assert.deepEqual(patroller.ai.cell, { x: 6, y: 2 });
  assert.deepEqual(patroller.ai.movement.remainingCells, [{ x: 6, y: 2 }]);

  assert.deepEqual(dead.ai.cell, { x: 7, y: 2 }, 'inimigo morto não age');
});

test('múltiplos inimigos hostis atacam cada um uma vez por turno, sem duplicar', () => {
  const map = openGrid(7, 3);
  const left = createEnemy('esquerda', map, { x: 2, y: 1, facing: 'se' });
  const right = createEnemy('direita', map, { x: 4, y: 1, facing: 'nw' });
  const hero = { x: 3, y: 1, alive: true };

  // Os dois avistam o herói (alerta consome o turno de percepção).
  assert.deepEqual(left.ai.takeTurn({ hero }), []);
  assert.deepEqual(right.ai.takeTurn({ hero }), []);
  assert.equal(left.ai.state, AI_STATES.ALERT);
  assert.equal(right.ai.state, AI_STATES.ALERT);

  // No turno seguinte (espera), ambos atacam por iniciativa.
  const results = runWaitTurn({ enemies: [left, right], hero });
  assert.equal(results.length, 2);
  for (const [index, result] of results.entries()) {
    assert.equal(result.action, TURN_ACTIONS.ATTACK);
    assert.equal(result.moved, false);
    assert.equal(result.events.length, 1, 'cada inimigo emite um único ataque');
    const expected = index === 0
      ? { enemyId: 'esquerda', direction: 'se', target: hero }
      : { enemyId: 'direita', direction: 'nw', target: hero };
    assertAttackEvent(result.events[0], expected);
  }
  assert.deepEqual(left.ai.cell, { x: 2, y: 1 });
  assert.deepEqual(right.ai.cell, { x: 4, y: 1 });
  assert.equal(left.ai.movement.isMoving, false);
  assert.equal(right.ai.movement.isMoving, false);

  // Um novo turno gera no máximo um novo ataque de cada um.
  const next = runWaitTurn({ enemies: [left, right], hero });
  assert.equal(next.length, 2);
  assert.equal(next.every((result) => result.events.length === 1), true);
  assert.equal(
    next.reduce((total, result) => total + result.events.length, 0),
    2,
  );
});

test('inimigo morto e herói morto não geram ataques no turno', () => {
  const map = openGrid(7, 3);
  const enemy = createEnemy('vivo', map, { x: 2, y: 1, facing: 'se' });
  const dead = createEnemy('morto', map, { x: 4, y: 1, facing: 'nw' });
  dead.ai.kill();

  // O inimigo vivo avista o herói, mas o herói morre antes do turno seguinte.
  enemy.ai.takeTurn({ hero: { x: 3, y: 1, alive: true } });
  const results = runWaitTurn({
    enemies: [enemy, dead],
    hero: { x: 3, y: 1, alive: false },
  });
  assert.equal(results.length, 1);
  assert.equal(results[0].enemyId, 'vivo');
  assert.equal(results[0].action, TURN_ACTIONS.WAIT);
  assert.equal(results[0].events.length, 0);
  assert.equal(results[0].moved, false);
  assert.notEqual(enemy.ai.state, AI_STATES.DEAD);
});

test('ataques por iniciativa alimentam o combate central (ACC/EVA/DEF/PV)', () => {
  const map = openGrid(5, 3);
  const enemy = createEnemy('esqueleto', map, { x: 2, y: 1, facing: 'se' });
  const heroCell = { x: 3, y: 1, alive: true };

  // Primeiro turno: avista e entra em alerta. Segundo (espera): ataca sozinho.
  assert.deepEqual(enemy.ai.takeTurn({ hero: heroCell }), []);
  const results = runWaitTurn({ enemies: [enemy], hero: heroCell });
  assert.equal(results.length, 1);
  assert.equal(results[0].action, TURN_ACTIONS.ATTACK);
  assert.equal(results[0].events.length, 1);
  const attackEvent = results[0].events[0];
  assertAttackEvent(attackEvent, { enemyId: 'esqueleto', direction: 'se', target: heroCell });

  // A cena resolve o evento pelo sistema central de combate (stats/combat).
  const enemyStats = createStats(ENEMY_TYPES.skeleton.stats);
  const heroStats = createStats(HERO_COMBAT_STATS);
  const hit = resolveAttack(enemyStats, heroStats, () => 0.5);
  assert.equal(hit.hit, true);
  assert.equal(hit.critical, false);
  // 80 + ACC 10 - EVA 10 = 80% de acerto; dano = max(1, ATK 10 - DEF 5) = 5.
  assert.equal(hit.chance, 80);
  assert.equal(hit.damage, 5);
  assert.equal(hit.hpBefore, 100);
  assert.equal(hit.hpAfter, 95);
  assert.equal(hit.defender.hp, 95);

  const miss = resolveAttack(enemyStats, heroStats, () => 0.99);
  assert.equal(miss.hit, false);
  assert.equal(miss.damage, 0);
  assert.equal(miss.hpAfter, 100);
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
