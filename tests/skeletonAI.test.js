import test from 'node:test';
import assert from 'node:assert/strict';

import {
  AI_EVENTS,
  AI_STATE_LABELS,
  AI_STATES,
  SkeletonAI,
  facingToward,
} from '../js/systems/skeletonAI.js';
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

function openGrid(cols = 9, rows = 7) {
  return gridFromLayout(Array.from({ length: rows }, () => '.'.repeat(cols)));
}

function makeConfig({ vision = {}, ai = {}, tileDurationSeconds = 0.1 } = {}) {
  const base = ENEMY_TYPES.skeleton;
  return {
    ...base,
    tileDurationSeconds,
    vision: { range: 4, fovDegrees: 120, ...vision },
    ai: {
      ...base.ai,
      initialWaitSeconds: 0,
      alertSeconds: 0.05,
      patrolPauseSeconds: 0.05,
      attackCooldownSeconds: 0.2,
      memorySeconds: 3,
      searchPauseSeconds: 0.1,
      repathSeconds: 0.05,
      patrolRetrySeconds: 0.1,
      ...ai,
    },
  };
}

function run(ai, seconds, context = { hero: null }, dt = 0.05) {
  const events = [];
  let elapsed = 0;
  while (elapsed < seconds - 1e-9) {
    const step = Math.min(dt, seconds - elapsed);
    events.push(...ai.update(step, typeof context === 'function' ? context() : context));
    elapsed += step;
  }
  return events;
}

test('facingToward escolhe a direção ortogonal dominante', () => {
  assert.equal(facingToward({ x: 0, y: 0 }, { x: 3, y: 0 }), 'se');
  assert.equal(facingToward({ x: 0, y: 0 }, { x: 0, y: 3 }), 'sw');
  assert.equal(facingToward({ x: 0, y: 0 }, { x: 0, y: -3 }), 'ne');
  assert.equal(facingToward({ x: 0, y: 0 }, { x: -3, y: 0 }), 'nw');
  assert.equal(facingToward({ x: 2, y: 2 }, { x: 2, y: 2 }), null);
  assert.equal(facingToward(null, { x: 0, y: 0 }), null);
});

test('patrulha percorre os waypoints em ciclo com pausas', () => {
  const map = openGrid(5, 3);
  const ai = new SkeletonAI({
    x: 1,
    y: 1,
    facing: 'se',
    patrol: [{ x: 3, y: 1 }, { x: 1, y: 1 }],
    map,
    config: makeConfig(),
  });
  assert.equal(ai.state, AI_STATES.PATROL);
  assert.equal(ai.alive, true);
  assert.equal(ai.pauseTimer, 0);

  const visited = new Set();
  let sawPause = false;
  for (let i = 0; i < 40; i += 1) {
    ai.update(0.02, { hero: null });
    visited.add(`${ai.cell.x},${ai.cell.y}`);
    if (!ai.movement.isMoving && ai.pauseTimer > 0) sawPause = true;
    assert.equal(ai.state, AI_STATES.PATROL);
  }
  assert.equal(visited.has('3,1'), true, 'alcança o primeiro waypoint');
  assert.equal(visited.has('1,1'), true, 'retorna ao segundo waypoint');
  assert.equal(sawPause, true, 'faz pausa entre trechos');
});

test('visão: só alerta quando o herói está no cone, no alcance e sem obstáculo', () => {
  const map = openGrid(9, 3);
  const behind = new SkeletonAI({
    x: 4,
    y: 1,
    facing: 'se',
    map,
    config: makeConfig(),
  });
  run(behind, 1, { hero: { x: 1, y: 1 } });
  assert.equal(behind.state, AI_STATES.PATROL, 'herói nas costas não é visto');
  assert.equal(behind.seesHero, false);

  const blockedMap = gridFromLayout([
    '.......',
    '...#...',
    '.......',
  ]);
  const blocked = new SkeletonAI({
    x: 1,
    y: 1,
    facing: 'se',
    map: blockedMap,
    config: makeConfig(),
  });
  run(blocked, 1, { hero: { x: 5, y: 1 } });
  assert.equal(blocked.state, AI_STATES.PATROL, 'parede bloqueia a linha de visão');
  assert.equal(blocked.seesHero, false);

  const seen = new SkeletonAI({
    x: 1,
    y: 1,
    facing: 'se',
    map,
    config: makeConfig(),
  });
  seen.update(0.05, { hero: { x: 4, y: 1 } });
  assert.equal(seen.seesHero, true);
  assert.equal(seen.state, AI_STATES.ALERT);
});

test('persegue o herói, para adjacente e ataca respeitando a recarga', () => {
  const map = openGrid(9, 3);
  const ai = new SkeletonAI({
    id: 'esqueleto-teste',
    x: 1,
    y: 1,
    facing: 'se',
    map,
    config: makeConfig(),
  });
  const hero = { x: 5, y: 1 };

  // Dois primeiros passos: alerta e decisão de perseguição.
  const first = run(ai, 0.1, { hero });
  assert.equal(first.length, 0);
  assert.equal(ai.state, AI_STATES.CHASE);

  const events = run(ai, 1.2, { hero });
  const attacks = events.filter((event) => event.type === AI_EVENTS.ATTACK);
  assert.ok(attacks.length >= 2, 'deve atacar mais de uma vez após a recarga');
  for (const attack of attacks) {
    assert.equal(attack.enemyId, 'esqueleto-teste');
    assert.equal(attack.direction, 'se');
    assert.deepEqual(attack.target, hero);
    assert.equal(Object.isFrozen(attack), true);
  }
  assert.equal(manhattanDistance(ai.cell, hero), 1, 'para em uma célula adjacente');
  assert.deepEqual(ai.cell, { x: 4, y: 1 });
  assert.equal(ai.state, AI_STATES.CHASE);
  assert.equal(ai.seesHero, true);
});

test('ao parar adjacente durante a perseguição, vira-se para o herói e ataca', () => {
  // O último passo da rota é para noroeste; o herói fica ao norte da célula
  // final (90° da direção do passo, fora do cone de 120°). Ao parar, o
  // esqueleto precisa encarar o herói para não perder o alvo adjacente.
  const map = gridFromLayout([
    '.......',
    '...#...',
    '.......',
    '.......',
    '.......',
    '.......',
    '.......',
  ]);
  const ai = new SkeletonAI({
    x: 4,
    y: 2,
    facing: 'nw',
    map,
    config: makeConfig({ vision: { range: 4, fovDegrees: 120 } }),
  });
  const hero = { x: 2, y: 1 };

  const events = run(ai, 1.2, { hero });
  const attacks = events.filter((event) => event.type === AI_EVENTS.ATTACK);
  assert.ok(attacks.length >= 1, 'deve atacar mesmo com o herói fora do cone do último passo');
  assert.deepEqual(ai.cell, { x: 2, y: 2 });
  assert.equal(ai.movement.direction, 'ne');
  assert.equal(attacks[0].direction, 'ne');
  assert.equal(ai.state, AI_STATES.CHASE);
  assert.equal(ai.seesHero, true);
});

test('perde de vista, investiga a última posição e retorna à patrulha', () => {
  const map = openGrid(12, 3);
  const ai = new SkeletonAI({
    x: 1,
    y: 1,
    facing: 'se',
    patrol: [{ x: 1, y: 1 }],
    map,
    config: makeConfig({ vision: { range: 4 } }),
  });
  let hero = { x: 3, y: 1 };
  let movedHero = false;
  const states = [ai.state];
  const events = [];

  for (let i = 0; i < 300; i += 1) {
    events.push(...ai.update(0.05, { hero }));
    if (states.at(-1) !== ai.state) states.push(ai.state);
    if (ai.state === AI_STATES.CHASE && !movedHero) {
      movedHero = true;
      hero = { x: 11, y: 1 };
    }
    if (movedHero && ai.state === AI_STATES.PATROL && states.includes(AI_STATES.RETURN)) break;
  }

  assert.equal(events.some((event) => event.type === AI_EVENTS.ATTACK), false);
  assert.deepEqual(states, [
    AI_STATES.PATROL,
    AI_STATES.ALERT,
    AI_STATES.CHASE,
    AI_STATES.SEARCH,
    AI_STATES.RETURN,
    AI_STATES.PATROL,
  ]);
  assert.equal(ai.lastKnownHero, null, 'esquece a última posição ao encerrar a busca');
  assert.deepEqual(ai.cell, { x: 1, y: 1 });
});

test('ser atacado por trás alerta, investiga a origem e depois volta', () => {
  const map = openGrid(12, 12);
  const ai = new SkeletonAI({
    x: 5,
    y: 5,
    facing: 'se',
    patrol: [{ x: 5, y: 5 }],
    map,
    config: makeConfig({ vision: { range: 2 } }),
  });
  const attacker = { x: 3, y: 5 };
  ai.onAttacked(attacker);
  assert.equal(ai.state, AI_STATES.ALERT);
  assert.deepEqual(ai.lastKnownHero, attacker);

  const states = [];
  const hero = { x: 11, y: 11 };
  for (let i = 0; i < 300; i += 1) {
    ai.update(0.05, { hero });
    if (states.at(-1) !== ai.state) states.push(ai.state);
    if (states.includes(AI_STATES.RETURN) && ai.state === AI_STATES.PATROL) break;
  }
  assert.ok(states.includes(AI_STATES.SEARCH));
  assert.ok(states.includes(AI_STATES.RETURN));
  assert.equal(ai.state, AI_STATES.PATROL);
  assert.deepEqual(ai.cell, { x: 5, y: 5 });
});

test('kill interrompe imediatamente a IA e não emite mais eventos', () => {
  const map = openGrid(9, 3);
  const ai = new SkeletonAI({
    x: 1,
    y: 1,
    facing: 'se',
    map,
    config: makeConfig(),
  });
  run(ai, 0.2, { hero: { x: 5, y: 1 } });
  assert.equal(ai.state, AI_STATES.CHASE);

  ai.kill();
  assert.equal(ai.alive, false);
  assert.equal(ai.state, AI_STATES.DEAD);
  assert.equal(ai.movement.isMoving, false);
  assert.equal(ai.lastKnownHero, null);
  assert.deepEqual(ai.update(10, { hero: { x: 5, y: 1 } }), []);
  ai.onAttacked({ x: 5, y: 1 });
  assert.equal(ai.state, AI_STATES.DEAD);
  assert.equal(ai.kill(), undefined, 'kill repetido é seguro');
});

test('herói morto/ausente faz o esqueleto voltar à patrulha sem atacar', () => {
  const map = openGrid(9, 3);
  const ai = new SkeletonAI({
    x: 1,
    y: 1,
    facing: 'se',
    patrol: [{ x: 3, y: 1 }],
    map,
    config: makeConfig(),
  });
  run(ai, 0.05, { hero: { x: 2, y: 1 } });
  assert.equal(ai.state, AI_STATES.ALERT);

  const events = run(ai, 1, { hero: { x: 2, y: 1, alive: false } });
  assert.equal(events.some((event) => event.type === AI_EVENTS.ATTACK), false);
  assert.notEqual(ai.state, AI_STATES.CHASE);
  assert.equal(ai.seesHero, false);
  assert.ok(
    ai.state === AI_STATES.RETURN || ai.state === AI_STATES.PATROL,
    `deveria voltar/patrulhar, mas está em ${ai.state}`,
  );
});

test('rótulos de estado e validações do construtor', () => {
  for (const value of Object.values(AI_STATES)) {
    assert.equal(typeof AI_STATE_LABELS[value], 'string', `rótulo de ${value}`);
  }
  const map = openGrid();
  assert.throws(() => new SkeletonAI({ x: 0.5, y: 1, map, config: makeConfig() }), TypeError);
  assert.throws(() => new SkeletonAI({ x: 1, y: 1, map: null, config: makeConfig() }), TypeError);
  assert.throws(() => new SkeletonAI({ x: 1, y: 1, facing: 'norte', map, config: makeConfig() }), RangeError);
  assert.throws(() => new SkeletonAI({ x: 1, y: 1, map, config: null }), TypeError);
  assert.throws(
    () => new SkeletonAI({ x: 1, y: 1, map, config: makeConfig({ tileDurationSeconds: 0 }) }),
    RangeError,
  );
  assert.throws(
    () => new SkeletonAI({ x: 1, y: 1, map, patrol: [{ x: 0.5, y: 0 }], config: makeConfig() }),
    TypeError,
  );
});
