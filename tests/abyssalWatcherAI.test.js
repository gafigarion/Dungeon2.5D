import test from 'node:test';
import assert from 'node:assert/strict';

import { AI_EVENTS } from '../js/systems/enemyAI.js';
import {
  AbyssalWatcherAI,
  WATCHER_AI_CONFIG,
} from '../js/systems/abyssalWatcherAI.js';
import {
  TURN_ACTIONS,
  runEnemyMoveTurn,
  runHeroAttackTurn,
  runWaitTurn,
} from '../js/systems/turns.js';
import { manhattanDistance } from '../js/systems/pathfinder.js';

/**
 * Mapa de teste congelado (a IA não pode alterá-lo) com paredes opcionais.
 * @param {number} cols
 * @param {number} rows
 * @param {Array<[number, number]>} [walls]
 */
function createMap(cols, rows, walls = []) {
  const wallSet = new Set(walls.map(([x, y]) => `${x},${y}`));
  return Object.freeze({
    cols,
    rows,
    isWalkable(x, y) {
      if (!Number.isInteger(x) || !Number.isInteger(y)) return false;
      if (x < 0 || y < 0 || x >= cols || y >= rows) return false;
      return !wallSet.has(`${x},${y}`);
    },
  });
}

function createAI({
  id = 'abyssal_watcher-0',
  x = 1,
  y = 1,
  facing = 'nw',
  map = createMap(9, 9),
  config = {},
  tileDuration = 0.45,
} = {}) {
  return new AbyssalWatcherAI({
    id,
    x,
    y,
    facing,
    map,
    config: { ...WATCHER_AI_CONFIG, ...config },
    tileDuration,
  });
}

/** Completa todos os passos em andamento do movimento (sem arredondar tempo). */
function finishMovement(ai) {
  let guard = 0;
  while (ai.movement.isMoving && guard < 20) {
    ai.movement.update(ai.movement.tileDuration + 0.0001);
    guard += 1;
  }
}

/** Simula turnos até o Vigia atacar; devolve os eventos e as células visitadas. */
function runUntilAttack(ai, hero, maxTurns = 60) {
  const visited = [];
  let attack = null;
  for (let turn = 0; turn < maxTurns && !attack; turn += 1) {
    const events = ai.takeTurn({ hero });
    if (events.length > 0) {
      attack = events[0];
      break;
    }
    visited.push({ ...ai.movement.cell });
    finishMovement(ai);
  }
  return { attack, visited };
}

test('AbyssalWatcherAI valida entradas e aplica duração de passo', () => {
  const map = createMap(4, 4);
  assert.throws(
    () => new AbyssalWatcherAI({ x: 1.5, y: 1, map }),
    TypeError,
  );
  assert.throws(
    () => new AbyssalWatcherAI({ x: 1, y: 1, map: null }),
    TypeError,
  );
  assert.throws(
    () => new AbyssalWatcherAI({ x: 1, y: 1, map, facing: 'xx' }),
    RangeError,
  );

  const ai = createAI({ x: 1, y: 2, facing: 'sw', tileDuration: 0.3 });
  assert.equal(ai.movement.tileDuration, 0.3);
  assert.equal(ai.movement.direction, 'sw');
  assert.equal(ai.state, 'chase');
  assert.equal(ai.alive, true);
  assert.equal(ai.cell.x, 1);
  assert.equal(ai.cell.y, 2);
});

test('perseguição persistente funciona sem linha de visão, contorna paredes e ataca ao alcance', () => {
  // Parede na coluna x=3 (linhas 0..6) bloqueia a visão direta e obriga a
  // contornar pela linha 7. O herói fica em (7,1).
  const walls = [];
  for (let y = 0; y <= 6; y += 1) walls.push([3, y]);
  const map = createMap(9, 9, walls);
  const ai = createAI({ x: 1, y: 1, map });
  const hero = { x: 7, y: 1, alive: true };

  // Primeiro turno: sem visão direta, ainda assim inicia a perseguição.
  const firstTurn = ai.takeTurn({ hero });
  assert.deepEqual(firstTurn, []);
  assert.equal(ai.movement.isMoving, true, 'deveria começar a perseguir mesmo sem LOS');
  assert.equal(map.isWalkable(ai.movement.to.x, ai.movement.to.y), true);
  assert.notDeepEqual(ai.movement.to, { x: 3, y: 1 });
  finishMovement(ai);

  // Continua perseguindo até ficar adjacente e atacar, sem cruzar paredes.
  const { attack, visited } = runUntilAttack(ai, hero);
  for (const cell of visited) {
    assert.equal(map.isWalkable(cell.x, cell.y), true, `célula inválida ${cell.x},${cell.y}`);
    assert.notDeepEqual(cell, { x: 3, y: 1 });
  }
  assert.ok(attack, 'o Vigia deveria alcançar e atacar o herói');
  assert.equal(attack.type, AI_EVENTS.ATTACK);
  assert.equal(attack.enemyId, ai.id);
  assert.deepEqual(attack.target, { x: 7, y: 1 });
  assert.ok(['se', 'sw', 'ne', 'nw'].includes(attack.direction));
  assert.equal(Object.isFrozen(attack), true);
  assert.equal(Object.isFrozen(attack.target), true);
  assert.equal(manhattanDistance(ai.cell, hero), 1);
  assert.equal(ai.movement.isMoving, false, 'atacar não pode iniciar passo no mesmo turno');
});

test('ataca apenas quando o herói está ao alcance e com linha de visão livre', () => {
  // Adjacente com LOS livre: ataca imediatamente na direção correta.
  const openMap = createMap(5, 5);
  const ai = createAI({ x: 2, y: 2, map: openMap });
  const adjacentHero = { x: 2, y: 3, alive: true };
  const events = ai.takeTurn({ hero: adjacentHero });
  assert.equal(events.length, 1);
  assert.equal(events[0].type, AI_EVENTS.ATTACK);
  assert.equal(events[0].direction, 'sw');
  assert.deepEqual(events[0].target, { x: 2, y: 3 });
  assert.equal(ai.movement.isMoving, false);

  // Fora do alcance (distância 2): não ataca, apenas inicia aproximação.
  const aiFar = createAI({ x: 2, y: 2, map: openMap });
  const farEvents = aiFar.takeTurn({ hero: { x: 2, y: 4, alive: true } });
  assert.deepEqual(farEvents, []);
  assert.equal(aiFar.movement.isMoving, true);

  // Alcance maior, mas com parede no meio: sem LOS não ataca.
  const wallMap = createMap(5, 5, [[2, 1]]);
  const aiLos = createAI({
    x: 1,
    y: 1,
    map: wallMap,
    config: { attackRangeCells: 2 },
  });
  const blockedEvents = aiLos.takeTurn({ hero: { x: 3, y: 1, alive: true } });
  assert.equal(
    blockedEvents.some((event) => event.type === AI_EVENTS.ATTACK),
    false,
    'parede deve bloquear o ataque',
  );
});

test('não duplica passos nem ataques enquanto um passo está em andamento', () => {
  const map = createMap(7, 7);
  const ai = createAI({ x: 1, y: 1, map });
  const hero = { x: 5, y: 1, alive: true };

  assert.deepEqual(ai.takeTurn({ hero }), []);
  assert.equal(ai.movement.isMoving, true);
  const targetBefore = { ...ai.movement.to };
  const remainingBefore = ai.movement.remainingCells.length;

  // Chamadas no mesmo passo (inclusive vindas do orquestrador de turnos) não
  // iniciam novo passo nem emitem ataque.
  assert.deepEqual(ai.takeTurn({ hero }), []);
  assert.deepEqual(ai.takeTurn({ hero }), []);
  assert.deepEqual(ai.movement.to, targetBefore);
  assert.equal(ai.movement.remainingCells.length, remainingBefore);

  const enemies = [{ id: ai.id, ai }];
  const result = runEnemyMoveTurn({ enemies, hero });
  assert.equal(result.length, 1);
  assert.equal(result[0].action, TURN_ACTIONS.MOVE);
  assert.equal(result[0].events.length, 0);
  assert.deepEqual(ai.movement.to, targetBefore);

  // Ao concluir o passo, fica adjacente e ataca exatamente uma vez no turno.
  finishMovement(ai);
  const nextTurn = ai.takeTurn({ hero: { x: 3, y: 1, alive: true } });
  assert.equal(nextTurn.length, 1);
  assert.equal(nextTurn[0].type, AI_EVENTS.ATTACK);
  assert.equal(ai.movement.isMoving, false);
});

test('integra com runEnemyMoveTurn, runWaitTurn e runHeroAttackTurn sem duplicar ações', () => {
  const map = createMap(6, 6);
  const ai = createAI({ x: 1, y: 1, map });
  const hero = { x: 1, y: 2, alive: true };
  const enemies = [{ id: ai.id, ai }];

  // Adjacente: cada turno normal emite exatamente um ataque.
  for (const runner of [runEnemyMoveTurn, runWaitTurn, runHeroAttackTurn]) {
    const result = runner({ enemies, hero, targetId: ai.id });
    assert.equal(result.length, 1, 'um resultado por inimigo por turno');
    assert.equal(result[0].enemyId, ai.id);
    assert.equal(result[0].action, TURN_ACTIONS.ATTACK);
    assert.equal(result[0].events.length, 1);
    assert.equal(result[0].events[0].type, AI_EVENTS.ATTACK);
    assert.equal(result[0].moved, false);
  }
});

test('onAttacked registra a última posição, vira para o agressor e não mata', () => {
  const map = createMap(5, 5);
  const ai = createAI({ x: 2, y: 2, facing: 'nw', map });

  ai.onAttacked({ x: 2, y: 3 });
  assert.deepEqual(ai.lastKnownHero, { x: 2, y: 3 });
  assert.equal(ai.turnsSinceSeen, 0);
  assert.equal(ai.movement.direction, 'sw');
  assert.equal(ai.alive, true);

  assert.throws(() => ai.onAttacked(null), TypeError);
  assert.throws(() => ai.onAttacked({ x: 1.5, y: 2 }), TypeError);
});

test('herói ausente ou morto: usa a última posição conhecida e para sem alvo', () => {
  const map = createMap(5, 5);

  // Nunca viu o herói: não se move nem ataca.
  const ai = createAI({ x: 1, y: 1, map });
  assert.deepEqual(ai.takeTurn({ hero: null }), []);
  assert.equal(ai.movement.isMoving, false);
  assert.deepEqual(ai.takeTurn({ hero: { x: 2, y: 1, alive: false } }), []);
  assert.equal(ai.movement.isMoving, false);

  // Viu o herói antes: continua até a última posição conhecida.
  const aiWithMemory = createAI({ x: 1, y: 1, map });
  aiWithMemory.onAttacked({ x: 3, y: 1 });
  const events = aiWithMemory.takeTurn({ hero: { x: 2, y: 1, alive: false } });
  assert.deepEqual(events, []);
  assert.equal(aiWithMemory.movement.isMoving, true);
});

test('kill interrompe o movimento e impede novas ações', () => {
  const map = createMap(6, 6);
  const ai = createAI({ x: 1, y: 1, map });
  const hero = { x: 1, y: 2, alive: true };

  const killFirst = createAI({ x: 1, y: 1, map });
  killFirst.kill();
  assert.equal(killFirst.alive, false);
  assert.equal(killFirst.state, 'dead');
  assert.deepEqual(killFirst.takeTurn({ hero }), []);
  assert.equal(killFirst.movement.isMoving, false);
  // Matar um já morto é seguro.
  killFirst.kill();
  assert.equal(killFirst.alive, false);

  // Movimento em andamento é interrompido ao morrer.
  assert.deepEqual(ai.takeTurn({ hero: { x: 5, y: 1, alive: true } }), []);
  assert.equal(ai.movement.isMoving, true);
  ai.kill();
  assert.equal(ai.movement.isMoving, false);
  assert.equal(ai.alive, false);
  assert.deepEqual(ai.takeTurn({ hero }), []);
});
