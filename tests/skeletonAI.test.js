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
    ai: { ...base.ai, ...ai },
  };
}

function finishMovement(ai) {
  if (ai.movement.isMoving) ai.movement.update(ai.movement.tileDuration + 1e-6);
}

function turn(ai, hero = null, extra = {}) {
  const events = ai.takeTurn({ hero, ...extra });
  assert.deepEqual(events, [], 'takeTurn nunca emite ataques');
  return events;
}

function turnAndFinish(ai, hero = null, extra = {}) {
  turn(ai, hero, extra);
  finishMovement(ai);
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
  assert.equal(ai.waitTurns, 0);

  // Primeiro turno: avança exatamente uma célula.
  turn(ai);
  assert.equal(ai.movement.isMoving, true);
  assert.deepEqual(ai.movement.remainingCells, [{ x: 2, y: 1 }]);
  // Enquanto o passo anima, o turno é ignorado (não pula célula).
  turn(ai);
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
  const behind = new SkeletonAI({
    x: 4,
    y: 1,
    facing: 'se',
    map,
    config: makeConfig(),
  });
  turn(behind, { x: 1, y: 1 });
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
  turn(blocked, { x: 5, y: 1 });
  assert.equal(blocked.state, AI_STATES.PATROL, 'parede bloqueia a linha de visão');
  assert.equal(blocked.seesHero, false);

  const seen = new SkeletonAI({
    x: 1,
    y: 1,
    facing: 'se',
    map,
    config: makeConfig(),
  });
  turn(seen, { x: 4, y: 1 });
  assert.equal(seen.seesHero, true);
  assert.equal(seen.state, AI_STATES.ALERT);
  assert.equal(seen.movement.isMoving, false, 'entrar em alerta consome o turno');
});

test('persegue um passo por turno, para adjacente, encara o herói e só ataca ao retaliar', () => {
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

  // Turno 1: avista e entra em alerta sem andar.
  turn(ai, hero);
  assert.equal(ai.state, AI_STATES.ALERT);
  assert.equal(ai.movement.isMoving, false);

  // Turno 2: alerta termina, entra em perseguição e dá um passo até (2,1).
  turn(ai, hero);
  assert.equal(ai.state, AI_STATES.CHASE);
  assert.equal(ai.movement.isMoving, true);
  assert.deepEqual(ai.cell, { x: 2, y: 1 });
  finishMovement(ai);

  turnAndFinish(ai, hero);
  assert.deepEqual(ai.cell, { x: 3, y: 1 });
  turnAndFinish(ai, hero);
  assert.deepEqual(ai.cell, { x: 4, y: 1 });
  assert.equal(manhattanDistance(ai.cell, hero), 1, 'para em uma célula adjacente');

  // Adjacente: em turno de movimento apenas encara o herói; não ataca.
  turn(ai, hero);
  assert.equal(ai.state, AI_STATES.CHASE);
  assert.equal(ai.movement.isMoving, false);
  assert.equal(ai.movement.direction, 'se');
  assert.equal(ai.seesHero, true);

  // A retaliação acontece só no turno de ataque do herói e é única.
  const first = ai.retaliate({ hero });
  assert.equal(first.length, 1);
  assert.equal(first[0].type, AI_EVENTS.ATTACK);
  assert.equal(first[0].enemyId, 'esqueleto-teste');
  assert.equal(first[0].direction, 'se');
  assert.deepEqual(first[0].target, hero);
  assert.equal(Object.isFrozen(first[0]), true);
});

test('ao parar adjacente durante a perseguição, vira-se para o herói mesmo fora do cone', () => {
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
  const ai = new SkeletonAI({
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

  turn(ai, hero); // adjacente: para e encara
  assert.equal(ai.state, AI_STATES.CHASE);
  assert.equal(ai.movement.direction, 'ne');
  assert.equal(ai.seesHero, true);
  const attacks = ai.retaliate({ hero });
  assert.equal(attacks.length, 1);
  assert.equal(attacks[0].direction, 'ne');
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
    turnAndFinish(ai, hero);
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
  for (let i = 0; i < 100; i += 1) {
    turnAndFinish(ai, hero);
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
  assert.deepEqual(ai.takeTurn({ hero }), []);
  assert.deepEqual(ai.retaliate({ hero }), []);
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
  turn(ai, { x: 2, y: 1 });
  assert.equal(ai.state, AI_STATES.ALERT);

  const deadHero = { x: 2, y: 1, alive: false };
  turn(ai, deadHero);
  assert.equal(ai.seesHero, false);
  assert.ok(
    ai.state === AI_STATES.RETURN || ai.state === AI_STATES.PATROL,
    `deveria voltar/patrulhar, mas está em ${ai.state}`,
  );
  assert.deepEqual(ai.retaliate({ hero: deadHero }), []);
  assert.deepEqual(ai.retaliate({ hero: null }), []);
  finishMovement(ai);

  for (let i = 0; i < 20 && ai.state !== AI_STATES.PATROL; i += 1) {
    turnAndFinish(ai, deadHero);
  }
  assert.equal(ai.state, AI_STATES.PATROL);
});

test('retaliação exige alvo vivo, adjacente e com linha de visão livre', () => {
  const map = openGrid(5, 3);
  const ai = new SkeletonAI({
    x: 0,
    y: 0,
    facing: 'se',
    map,
    config: makeConfig({ ai: { attackRangeCells: 2 } }),
  });
  assert.deepEqual(ai.retaliate({ hero: null }), []);
  assert.deepEqual(ai.retaliate({ hero: { x: 0.5, y: 0 } }), []);
  assert.deepEqual(ai.retaliate({ hero: { x: 3, y: 0 } }), [], 'fora do alcance');

  // Dentro do alcance 2 e adjacente ortogonal: ataca.
  const adjacent = ai.retaliate({ hero: { x: 1, y: 0 } });
  assert.equal(adjacent.length, 1);
  assert.equal(adjacent[0].direction, 'se');

  // A 2 células com linha de visão livre: ataca encarando o alvo.
  const diagonal = ai.retaliate({ hero: { x: 2, y: 0 } });
  assert.equal(diagonal.length, 1);
  assert.equal(diagonal[0].direction, 'se');

  // Alvo a 2 células com parede no caminho não é retaliado.
  const blockedMap = gridFromLayout([
    '.#...',
    '.....',
    '.....',
  ]);
  const blockedAi = new SkeletonAI({
    x: 0,
    y: 0,
    facing: 'se',
    map: blockedMap,
    config: makeConfig({ ai: { attackRangeCells: 2 } }),
  });
  assert.deepEqual(blockedAi.retaliate({ hero: { x: 2, y: 0 } }), []);
});

test('takeTurn respeita bloqueios extras de células e encerra alerta em turnos', () => {
  const map = gridFromLayout([
    '######',
    '......',
    '######',
  ]);
  const ai = new SkeletonAI({
    x: 1,
    y: 1,
    facing: 'se',
    map,
    config: makeConfig({ ai: { alertWaitTurns: 2 } }),
  });
  const hero = { x: 4, y: 1 };
  turn(ai, hero); // alerta
  assert.equal(ai.state, AI_STATES.ALERT);
  assert.equal(ai.waitTurns, 2);

  // Dois turnos extras parado em alerta (encarando o herói).
  turn(ai, hero);
  assert.equal(ai.state, AI_STATES.ALERT);
  assert.equal(ai.waitTurns, 1);
  turn(ai, hero);
  assert.equal(ai.state, AI_STATES.ALERT);
  assert.equal(ai.waitTurns, 0);

  // Terceiro turno em alerta: muda para perseguição, mas pode ser bloqueado.
  turn(ai, hero, {
    isCellBlocked: (x, y) => x === 2 && y === 1,
  });
  assert.equal(ai.movement.isMoving, false, 'célula bloqueada impede o passo');
  assert.deepEqual(ai.cell, { x: 1, y: 1 });
  assert.equal(ai.state, AI_STATES.SEARCH, 'sem rota na perseguição, investiga');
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
  assert.throws(
    () => new SkeletonAI({ x: 1, y: 1, map, config: makeConfig({ ai: { memoryTurns: -1 } }) }),
    RangeError,
  );
  assert.throws(
    () => new SkeletonAI({ x: 1, y: 1, map, config: makeConfig({ ai: { attackRangeCells: 0 } }) }),
    RangeError,
  );
});
