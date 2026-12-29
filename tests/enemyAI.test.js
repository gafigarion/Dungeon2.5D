import test from 'node:test';
import assert from 'node:assert/strict';

import {
  AI_EVENTS,
  AI_STATE_LABELS,
  AI_STATES,
  EnemyAI,
  facingToward,
} from '../js/systems/enemyAI.js';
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
    ai: { ...base.ai, ...ai },
  };
}

function finishMovement(ai) {
  if (ai.movement.isMoving) ai.movement.update(ai.movement.tileDuration + 1e-6);
}

function turn(ai, hero = null, extra = {}) {
  return ai.takeTurn({ hero, ...extra });
}

function turnAndFinish(ai, hero = null, extra = {}) {
  const events = turn(ai, hero, extra);
  finishMovement(ai);
  return events;
}

function assertAttackEvent(event, { enemyId, direction, target }) {
  assert.equal(event.type, AI_EVENTS.ATTACK);
  if (enemyId !== undefined) assert.equal(event.enemyId, enemyId);
  if (direction !== undefined) assert.equal(event.direction, direction);
  if (target !== undefined) assert.deepEqual(event.target, target);
  assert.equal(Object.isFrozen(event), true);
  assert.equal(Object.isFrozen(event.target), true);
}

test('facingToward escolhe a direção ortogonal dominante', () => {
  assert.equal(facingToward({ x: 0, y: 0 }, { x: 3, y: 0 }), 'se');
  assert.equal(facingToward({ x: 0, y: 0 }, { x: 0, y: 3 }), 'sw');
  assert.equal(facingToward({ x: 0, y: 0 }, { x: 0, y: -3 }), 'ne');
  assert.equal(facingToward({ x: 0, y: 0 }, { x: -3, y: 0 }), 'nw');
  assert.equal(facingToward({ x: 2, y: 2 }, { x: 2, y: 2 }), null);
  assert.equal(facingToward(null, { x: 0, y: 0 }), null);
});

test('patrulha anda somente um passo por turno e pausa em turnos ao chegar', () => {
  const map = openGrid(5, 3);
  const ai = new EnemyAI({
    x: 1,
    y: 1,
    facing: 'se',
    patrol: [{ x: 3, y: 1 }, { x: 1, y: 1 }],
    map,
    config: makeConfig(),
  });
  assert.equal(ai.state, AI_STATES.PATROL);
  assert.equal(ai.alive, true);
  assert.equal(ai.waitTurns, 0);

  // Primeiro turno: avança exatamente uma célula.
  assert.deepEqual(turn(ai), []);
  assert.equal(ai.movement.isMoving, true);
  assert.deepEqual(ai.movement.remainingCells, [{ x: 2, y: 1 }]);
  // Enquanto o passo anima, o turno é ignorado (não pula célula).
  assert.deepEqual(turn(ai), []);
  assert.deepEqual(ai.movement.remainingCells, [{ x: 2, y: 1 }]);
  finishMovement(ai);
  assert.deepEqual(ai.cell, { x: 2, y: 1 });

  // Segundo turno: chega ao waypoint (3,1).
  turn(ai);
  assert.equal(ai.movement.isMoving, true);
  finishMovement(ai);
  assert.deepEqual(ai.cell, { x: 3, y: 1 });

  // Terceiro turno: reconhece a chegada, avança o índice e inicia a pausa.
  turn(ai);
  assert.equal(ai.patrolIndex, 1);
  assert.equal(ai.waitTurns, 1);
  assert.equal(ai.movement.isMoving, false);

  // Quarto turno: pausa; quinto turno: volta a andar.
  turn(ai);
  assert.equal(ai.waitTurns, 0);
  assert.equal(ai.movement.isMoving, false);
  turn(ai);
  assert.equal(ai.movement.isMoving, true);
  finishMovement(ai);
  assert.deepEqual(ai.cell, { x: 2, y: 1 });
});

test('visão: só alerta quando o herói está no cone, no alcance e sem obstáculo', () => {
  const map = openGrid(9, 3);
  const behind = new EnemyAI({
    x: 4,
    y: 1,
    facing: 'se',
    map,
    config: makeConfig(),
  });
  assert.deepEqual(turn(behind, { x: 1, y: 1 }), []);
  assert.equal(behind.state, AI_STATES.PATROL, 'herói nas costas não é visto');
  assert.equal(behind.seesHero, false);

  const blockedMap = gridFromLayout([
    '.......',
    '...#...',
    '.......',
  ]);
  const blocked = new EnemyAI({
    x: 1,
    y: 1,
    facing: 'se',
    map: blockedMap,
    config: makeConfig(),
  });
  assert.deepEqual(turn(blocked, { x: 5, y: 1 }), []);
  assert.equal(blocked.state, AI_STATES.PATROL, 'parede bloqueia a linha de visão');
  assert.equal(blocked.seesHero, false);

  const seen = new EnemyAI({
    x: 1,
    y: 1,
    facing: 'se',
    map,
    config: makeConfig(),
  });
  assert.deepEqual(turn(seen, { x: 4, y: 1 }), []);
  assert.equal(seen.seesHero, true);
  assert.equal(seen.state, AI_STATES.ALERT);
  assert.equal(seen.movement.isMoving, false, 'entrar em alerta consome o turno');
});

test('persegue um passo por turno e ataca por iniciativa ao ficar ao alcance', () => {
  const map = openGrid(9, 3);
  const ai = new EnemyAI({
    id: 'esqueleto-teste',
    x: 1,
    y: 1,
    facing: 'se',
    map,
    config: makeConfig(),
  });
  const hero = { x: 5, y: 1 };

  // Turno 1: avista e entra em alerta sem andar nem atacar.
  assert.deepEqual(turn(ai, hero), []);
  assert.equal(ai.state, AI_STATES.ALERT);
  assert.equal(ai.movement.isMoving, false);

  // Turno 2: alerta termina, entra em perseguição e dá um passo até (2,1).
  assert.deepEqual(turn(ai, hero), []);
  assert.equal(ai.state, AI_STATES.CHASE);
  assert.equal(ai.movement.isMoving, true);
  assert.deepEqual(ai.cell, { x: 2, y: 1 });
  finishMovement(ai);

  assert.deepEqual(turnAndFinish(ai, hero), []);
  assert.deepEqual(ai.cell, { x: 3, y: 1 });
  assert.deepEqual(turnAndFinish(ai, hero), []);
  assert.deepEqual(ai.cell, { x: 4, y: 1 });
  assert.equal(manhattanDistance(ai.cell, hero), 1, 'para em uma célula adjacente');

  // Adjacente: no turno seguinte ataca por iniciativa, sem precisar ser atacado.
  const attacks = turn(ai, hero);
  assert.equal(attacks.length, 1, 'no máximo um ataque por turno');
  assertAttackEvent(attacks[0], {
    enemyId: 'esqueleto-teste',
    direction: 'se',
    target: hero,
  });
  assert.equal(ai.state, AI_STATES.CHASE);
  assert.equal(ai.seesHero, true);
  assert.equal(ai.movement.isMoving, false, 'não se move no turno em que ataca');
  assert.equal(ai.movement.direction, 'se');
  assert.deepEqual(ai.cell, { x: 4, y: 1 }, 'permanece na célula ao atacar');

  // Um novo turno concede exatamente um novo ataque (sem duplicar no mesmo turno).
  const nextAttacks = turn(ai, hero);
  assert.equal(nextAttacks.length, 1);
  assertAttackEvent(nextAttacks[0], {
    enemyId: 'esqueleto-teste',
    direction: 'se',
    target: hero,
  });
  assert.equal(ai.movement.isMoving, false);
});

test('ao parar adjacente durante a perseguição, vira-se para o herói fora do cone e ataca', () => {
  // O último passo da rota deixa o herói ao norte, 90° fora do cone de 120°
  // centrado em noroeste; em perseguição o adjacente continua visível.
  const map = gridFromLayout([
    '.......',
    '...#...',
    '.......',
    '.......',
    '.......',
    '.......',
    '.......',
  ]);
  const ai = new EnemyAI({
    x: 4,
    y: 2,
    facing: 'nw',
    map,
    config: makeConfig({ vision: { range: 4, fovDegrees: 120 } }),
  });
  const hero = { x: 2, y: 1 };

  turn(ai, hero); // avista -> alerta
  assert.equal(ai.state, AI_STATES.ALERT);
  turnAndFinish(ai, hero); // persegue -> (3,2)
  assert.equal(ai.state, AI_STATES.CHASE);
  assert.deepEqual(ai.cell, { x: 3, y: 2 });
  turnAndFinish(ai, hero); // persegue -> (2,2), adjacente ao herói
  assert.deepEqual(ai.cell, { x: 2, y: 2 });

  // Adjacente e fora do cone: ataca encarando o herói (nordeste).
  const attacks = turn(ai, hero);
  assert.equal(attacks.length, 1);
  assertAttackEvent(attacks[0], { direction: 'ne', target: hero });
  assert.equal(ai.state, AI_STATES.CHASE);
  assert.equal(ai.movement.direction, 'ne');
  assert.equal(ai.seesHero, true);
  assert.equal(ai.movement.isMoving, false);
  assert.deepEqual(ai.cell, { x: 2, y: 2 });
});

test('perde de vista, investiga a última posição e retorna à patrulha', () => {
  const map = openGrid(12, 3);
  const ai = new EnemyAI({
    x: 1,
    y: 1,
    facing: 'se',
    patrol: [{ x: 1, y: 1 }],
    map,
    config: makeConfig({ vision: { range: 4 } }),
  });
  const states = [ai.state];
  const record = () => {
    if (states.at(-1) !== ai.state) states.push(ai.state);
  };

  let hero = { x: 3, y: 1 };
  turnAndFinish(ai, hero); // alerta
  record();
  turnAndFinish(ai, hero); // passo até (2,1), adjacente
  record();
  assert.deepEqual(ai.cell, { x: 2, y: 1 });

  hero = { x: 11, y: 1 }; // some do alcance
  for (let i = 0; i < 80; i += 1) {
    const events = turnAndFinish(ai, hero);
    assert.equal(events.length, 0, 'fora de vista/alcance não ataca');
    record();
    if (states.includes(AI_STATES.RETURN) && ai.state === AI_STATES.PATROL) break;
  }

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

test('ser atacado por trás alerta, vira para o agressor, investiga e depois volta', () => {
  const map = openGrid(12, 12);
  const ai = new EnemyAI({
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
  assert.equal(ai.movement.direction, 'nw', 'vira-se para o agressor');
  assert.deepEqual(ai.lastKnownHero, attacker);

  const states = [];
  const hero = { x: 11, y: 11 };
  for (let i = 0; i < 100; i += 1) {
    const events = turnAndFinish(ai, hero);
    assert.equal(events.length, 0, 'agressor fora de alcance não é atacado');
    if (states.at(-1) !== ai.state) states.push(ai.state);
    if (states.includes(AI_STATES.RETURN) && ai.state === AI_STATES.PATROL) break;
  }
  assert.ok(states.includes(AI_STATES.SEARCH));
  assert.ok(states.includes(AI_STATES.RETURN));
  assert.equal(ai.state, AI_STATES.PATROL);
  assert.deepEqual(ai.cell, { x: 5, y: 5 });
});

test('ataque por iniciativa depois de ser atacado ocorre no turno normal e uma única vez', () => {
  const map = openGrid(7, 5);
  const ai = new EnemyAI({
    id: 'alvo',
    x: 3,
    y: 3,
    facing: 'se',
    map,
    config: makeConfig(),
  });
  const hero = { x: 2, y: 3 };
  assert.equal(typeof ai.retaliate, 'undefined', 'não há caminho de retaliação separado');

  ai.onAttacked(hero);
  assert.equal(ai.state, AI_STATES.ALERT);
  assert.equal(ai.movement.direction, 'nw', 'fica de frente para quem o atacou');
  assert.deepEqual(ai.lastKnownHero, hero);

  // O contra-ataque acontece no turno normal da IA (ALERTA sem espera -> CHASE).
  const events = ai.takeTurn({ hero });
  assert.equal(events.length, 1);
  assertAttackEvent(events[0], { enemyId: 'alvo', direction: 'nw', target: hero });
  assert.equal(ai.state, AI_STATES.CHASE);
  assert.equal(ai.movement.isMoving, false);
  assert.deepEqual(ai.cell, { x: 3, y: 3 });

  // Cada novo turno gera no máximo um evento, nunca dois pelo mesmo turno.
  const next = ai.takeTurn({ hero });
  assert.equal(next.length, 1);
  assert.equal(ai.movement.isMoving, false);
});

test('estado ALERTA respeita alertWaitTurns antes de atacar por iniciativa', () => {
  const map = openGrid(7, 5);
  const ai = new EnemyAI({
    id: 'alerta',
    x: 3,
    y: 3,
    facing: 'se',
    map,
    config: makeConfig({ ai: { alertWaitTurns: 2 } }),
  });
  const hero = { x: 2, y: 3 };
  ai.onAttacked(hero);
  assert.equal(ai.waitTurns, 2);

  assert.deepEqual(ai.takeTurn({ hero }), []);
  assert.equal(ai.state, AI_STATES.ALERT);
  assert.equal(ai.waitTurns, 1);
  assert.equal(ai.movement.isMoving, false);

  assert.deepEqual(ai.takeTurn({ hero }), []);
  assert.equal(ai.state, AI_STATES.ALERT);
  assert.equal(ai.waitTurns, 0);
  assert.equal(ai.movement.isMoving, false);

  const events = ai.takeTurn({ hero });
  assert.equal(events.length, 1);
  assertAttackEvent(events[0], { enemyId: 'alerta', direction: 'nw', target: hero });
  assert.equal(ai.state, AI_STATES.CHASE);
  assert.equal(ai.movement.isMoving, false);
});

test('kill interrompe imediatamente a IA e não emite mais eventos', () => {
  const map = openGrid(9, 3);
  const ai = new EnemyAI({
    x: 1,
    y: 1,
    facing: 'se',
    map,
    config: makeConfig(),
  });
  const hero = { x: 5, y: 1 };
  turn(ai, hero);
  turn(ai, hero);
  assert.equal(ai.state, AI_STATES.CHASE);
  assert.equal(ai.movement.isMoving, true);

  ai.kill();
  assert.equal(ai.alive, false);
  assert.equal(ai.state, AI_STATES.DEAD);
  assert.equal(ai.movement.isMoving, false);
  assert.equal(ai.lastKnownHero, null);
  assert.deepEqual(ai.takeTurn({ hero: { x: 2, y: 1 } }), []);
  ai.onAttacked({ x: 5, y: 1 });
  assert.equal(ai.state, AI_STATES.DEAD);
  assert.equal(ai.kill(), undefined, 'kill repetido é seguro');
});

test('herói morto/ausente faz o inimigo voltar à patrulha sem atacar', () => {
  const map = openGrid(9, 3);
  const ai = new EnemyAI({
    x: 1,
    y: 1,
    facing: 'se',
    patrol: [{ x: 3, y: 1 }],
    map,
    config: makeConfig(),
  });
  assert.deepEqual(turn(ai, { x: 2, y: 1 }), []);
  assert.equal(ai.state, AI_STATES.ALERT);

  const deadHero = { x: 2, y: 1, alive: false };
  assert.deepEqual(turn(ai, deadHero), []);
  assert.equal(ai.seesHero, false);
  assert.ok(
    ai.state === AI_STATES.RETURN || ai.state === AI_STATES.PATROL,
    `deveria voltar/patrulhar, mas está em ${ai.state}`,
  );
  finishMovement(ai);

  for (let i = 0; i < 20 && ai.state !== AI_STATES.PATROL; i += 1) {
    assert.deepEqual(turnAndFinish(ai, deadHero), []);
  }
  assert.equal(ai.state, AI_STATES.PATROL);
  assert.deepEqual(ai.takeTurn({ hero: null }), []);
});

test('ataque por iniciativa respeita alcance configurável, LOS, herói e estado da IA', () => {
  // Adjacente, dentro do alcance 1 padrão.
  const map = openGrid(5, 3);
  const adjacent = new EnemyAI({
    id: 'adjacente',
    x: 0,
    y: 0,
    facing: 'se',
    map,
    config: makeConfig(),
  });
  adjacent.onAttacked({ x: 1, y: 0 });
  const closeHits = adjacent.takeTurn({ hero: { x: 1, y: 0 } });
  assert.equal(closeHits.length, 1);
  assertAttackEvent(closeHits[0], { enemyId: 'adjacente', direction: 'se', target: { x: 1, y: 0 } });
  assert.equal(adjacent.movement.isMoving, false);

  // Alcance configurável 2: ataca a duas células com linha de visão livre.
  const longRange = new EnemyAI({
    id: 'alcance-2',
    x: 0,
    y: 0,
    facing: 'se',
    map,
    config: makeConfig({ ai: { attackRangeCells: 2 } }),
  });
  longRange.onAttacked({ x: 2, y: 0 });
  const ranged = longRange.takeTurn({ hero: { x: 2, y: 0 } });
  assert.equal(ranged.length, 1);
  assertAttackEvent(ranged[0], { enemyId: 'alcance-2', direction: 'se', target: { x: 2, y: 0 } });
  assert.equal(longRange.movement.isMoving, false);

  // Fora do alcance 2: não ataca e dá no máximo um passo em direção ao herói.
  const far = new EnemyAI({
    id: 'longe',
    x: 0,
    y: 0,
    facing: 'se',
    map: openGrid(6, 3),
    config: makeConfig({ ai: { attackRangeCells: 2 } }),
  });
  far.onAttacked({ x: 3, y: 0 });
  const farEvents = far.takeTurn({ hero: { x: 3, y: 0 } });
  assert.deepEqual(farEvents, [], 'fora do alcance não emite ataque');
  assert.equal(far.state, AI_STATES.CHASE);
  assert.equal(far.movement.isMoving, true, 'aproxima-se em vez de atacar');

  // Parede no caminho bloqueia a linha de visão: não ataca.
  const walledMap = gridFromLayout([
    '.#...',
    '.....',
    '.....',
  ]);
  const walled = new EnemyAI({
    id: 'parede',
    x: 0,
    y: 0,
    facing: 'se',
    map: walledMap,
    config: makeConfig({ ai: { attackRangeCells: 2 } }),
  });
  walled.onAttacked({ x: 2, y: 0 });
  assert.deepEqual(walled.takeTurn({ hero: { x: 2, y: 0 } }), []);
  assert.notEqual(walled.state, AI_STATES.CHASE);
  assert.equal(walled.movement.isMoving, true, 'investiga/contorna sem atacar');

  // Herói morto, ausente ou com célula inválida nunca gera ataque.
  const invalidTarget = new EnemyAI({
    id: 'invalido',
    x: 2,
    y: 2,
    facing: 'se',
    map: openGrid(5, 5),
    config: makeConfig(),
  });
  invalidTarget.onAttacked({ x: 3, y: 2 });
  assert.deepEqual(invalidTarget.takeTurn({ hero: null }), []);
  assert.deepEqual(invalidTarget.takeTurn({ hero: { x: 3, y: 2, alive: false } }), []);
  assert.deepEqual(invalidTarget.takeTurn({ hero: { x: 3.5, y: 2 } }), []);

  // Em SEARCH (sem ver o herói), mesmo adjacente, não ataca.
  const searchMap = openGrid(5, 1);
  const searcher = new EnemyAI({
    id: 'busca',
    x: 0,
    y: 0,
    facing: 'se',
    map: searchMap,
    config: makeConfig({ vision: { range: 0.5 } }),
  });
  searcher.onAttacked({ x: 4, y: 0 });
  assert.deepEqual(searcher.takeTurn({ hero: { x: 1, y: 0 } }), []);
  assert.equal(searcher.state, AI_STATES.SEARCH);
  assert.deepEqual(searcher.cell, { x: 0, y: 0 });
  assert.equal(searcher.movement.isMoving, false);

  // Inimigo morto não age nem ataca.
  adjacent.kill();
  assert.deepEqual(adjacent.takeTurn({ hero: { x: 1, y: 0 } }), []);
});

test('takeTurn respeita bloqueios extras de células e encerra alerta em turnos', () => {
  const map = gridFromLayout([
    '######',
    '......',
    '######',
  ]);
  const ai = new EnemyAI({
    x: 1,
    y: 1,
    facing: 'se',
    map,
    config: makeConfig({ ai: { alertWaitTurns: 2 } }),
  });
  const hero = { x: 4, y: 1 };
  assert.deepEqual(turn(ai, hero), []); // alerta
  assert.equal(ai.state, AI_STATES.ALERT);
  assert.equal(ai.waitTurns, 2);

  // Dois turnos extras parado em alerta (encarando o herói).
  assert.deepEqual(turn(ai, hero), []);
  assert.equal(ai.state, AI_STATES.ALERT);
  assert.equal(ai.waitTurns, 1);
  assert.deepEqual(turn(ai, hero), []);
  assert.equal(ai.state, AI_STATES.ALERT);
  assert.equal(ai.waitTurns, 0);

  // Terceiro turno em alerta: muda para perseguição, mas pode ser bloqueado.
  assert.deepEqual(
    turn(ai, hero, { isCellBlocked: (x, y) => x === 2 && y === 1 }),
    [],
  );
  assert.equal(ai.movement.isMoving, false, 'célula bloqueada impede o passo');
  assert.deepEqual(ai.cell, { x: 1, y: 1 });
  assert.equal(ai.state, AI_STATES.SEARCH, 'sem rota na perseguição, investiga');
});

test('rótulos de estado e validações do construtor', () => {
  for (const value of Object.values(AI_STATES)) {
    assert.equal(typeof AI_STATE_LABELS[value], 'string', `rótulo de ${value}`);
  }
  const map = openGrid();
  assert.throws(() => new EnemyAI({ x: 0.5, y: 1, map, config: makeConfig() }), TypeError);
  assert.throws(() => new EnemyAI({ x: 1, y: 1, map: null, config: makeConfig() }), TypeError);
  assert.throws(() => new EnemyAI({ x: 1, y: 1, facing: 'norte', map, config: makeConfig() }), RangeError);
  assert.throws(() => new EnemyAI({ x: 1, y: 1, map, config: null }), TypeError);
  assert.throws(
    () => new EnemyAI({ x: 1, y: 1, map, config: makeConfig({ tileDurationSeconds: 0 }) }),
    RangeError,
  );
  assert.throws(
    () => new EnemyAI({ x: 1, y: 1, map, patrol: [{ x: 0.5, y: 0 }], config: makeConfig() }),
    TypeError,
  );
  assert.throws(
    () => new EnemyAI({ x: 1, y: 1, map, config: makeConfig({ ai: { memoryTurns: -1 } }) }),
    RangeError,
  );
  assert.throws(
    () => new EnemyAI({ x: 1, y: 1, map, config: makeConfig({ ai: { attackRangeCells: 0 } }) }),
    RangeError,
  );
});
