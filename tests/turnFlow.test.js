import test from 'node:test';
import assert from 'node:assert/strict';

import { HeroMovement } from '../js/systems/movement.js';
import { TURN_PHASES } from '../js/systems/turns.js';

/**
 * Simulação pura com `dt` fixo do fluxo de fases da cena (fase do herói x fase
 * dos inimigos), espelhando as decisões de `DungeonScene.update`:
 * - na fase do herói, `HeroMovement.advanceStep` conclui no máximo um passo e
 *   o excedente vai para o avanço visual do próximo passo, já no turno inimigo;
 * - na fase dos inimigos, `advanceVisual` nunca conclui; ao terminar o turno
 *   (inimigos parados), o passo pendente é concluído e abre exatamente um novo
 *   turno, reaproveitando o excedente do quadro no próximo passo.
 */

const TILE_SECONDS = 0.24;
const FRAME_MS = 16;

function routeOf(...coordinates) {
  return coordinates.map(([x, y]) => ({ x, y }));
}

function horizontalRoute(length, y = 0) {
  return Array.from({ length }, (_, x) => ({ x, y }));
}

function createFlow({ route, enemyDurationMs = 350, enemyCount = 2 }) {
  const start = route[0];
  const movement = new HeroMovement({
    x: start.x,
    y: start.y,
    facing: 'se',
    tileDuration: TILE_SECONDS,
  });
  assert.equal(movement.setPath(route), true);
  return {
    movement,
    phase: TURN_PHASES.HERO,
    enemyDurationMs,
    enemies: Array.from({ length: enemyCount }, () => ({ remainingMs: 0 })),
    enemyTurns: 0,
    completions: [],
  };
}

function startEnemyTurn(flow) {
  flow.enemyTurns += 1;
  for (const enemy of flow.enemies) enemy.remainingMs = flow.enemyDurationMs;
}

/** Conclui o passo pendente registrando a fase vigente no instante da conclusão. */
function completePending(flow, enemyMoving) {
  const completed = flow.movement.completePendingStep();
  if (completed) {
    flow.completions.push({
      step: flow.movement.completedSteps,
      sourcePhase: flow.phase,
      enemyMoving,
    });
  }
  return completed;
}

function stepFrame(flow, deltaMs = FRAME_MS) {
  const dtSeconds = deltaMs / 1000;

  if (flow.phase === TURN_PHASES.HERO) {
    const { completed, leftoverSeconds } = flow.movement.advanceStep(dtSeconds);
    if (completed) {
      flow.completions.push({
        step: flow.movement.completedSteps,
        sourcePhase: TURN_PHASES.HERO,
        enemyMoving: false,
      });
      flow.phase = TURN_PHASES.ENEMIES;
      startEnemyTurn(flow);
      if (leftoverSeconds > 0) flow.movement.advanceVisual(leftoverSeconds);
    }
    return;
  }

  // Fase dos inimigos: herói só avança visualmente (sem concluir passos).
  const leftoverSeconds = flow.movement.isMoving
    ? flow.movement.advanceVisual(dtSeconds)
    : 0;
  for (const enemy of flow.enemies) {
    enemy.remainingMs = Math.max(0, enemy.remainingMs - deltaMs);
  }
  const anyEnemyMoving = flow.enemies.some((enemy) => enemy.remainingMs > 0);
  if (anyEnemyMoving) return;

  // Como na cena, a fase do herói é restaurada antes de concluir o pendente.
  flow.phase = TURN_PHASES.HERO;
  if (!completePending(flow, false)) return;
  flow.phase = TURN_PHASES.ENEMIES;
  startEnemyTurn(flow);
  if (leftoverSeconds > 0) flow.movement.advanceVisual(leftoverSeconds);
}

function simulate(flow, { maxFrames = 5000 } = {}) {
  let frames = 0;
  while (frames < maxFrames) {
    frames += 1;
    const before = flow.movement.completedSteps;
    const phaseBefore = flow.phase;
    stepFrame(flow);
    const diff = flow.movement.completedSteps - before;
    assert.ok(diff <= 1, 'no máximo uma célula concluída por quadro');
    if (diff === 1 && phaseBefore === TURN_PHASES.ENEMIES) {
      assert.equal(
        flow.completions.at(-1).enemyMoving,
        false,
        'conclusão na transição só ocorre com os inimigos já parados',
      );
    }
    if (!flow.movement.isMoving && flow.phase === TURN_PHASES.HERO) break;
  }
  assert.ok(frames < maxFrames, 'simulação deve terminar');
  return frames;
}

function assertOneTurnPerStep(flow) {
  const steps = flow.movement.completedSteps;
  assert.equal(flow.enemyTurns, steps, 'exatamente um turno inimigo por célula concluída');
  assert.equal(flow.completions.length, steps, 'cada célula é concluída uma única vez');
  assert.deepEqual(
    flow.completions.map((completion) => completion.step),
    Array.from({ length: steps }, (_, index) => index + 1),
  );
  for (const completion of flow.completions) {
    assert.equal(
      completion.sourcePhase,
      TURN_PHASES.HERO,
      'nenhuma conclusão acontece durante a fase dos inimigos',
    );
  }
}

test('rota longa com turno inimigo mais lento mantém um turno por célula concluída', () => {
  const route = horizontalRoute(9); // 8 passos
  const flow = createFlow({ route, enemyDurationMs: 350, enemyCount: 2 });

  const frames = simulate(flow);

  assert.equal(flow.movement.completedSteps, 8);
  assert.deepEqual(flow.movement.position, { x: 8, y: 0 });
  assert.equal(flow.movement.isMoving, false);
  assertOneTurnPerStep(flow);
  // O turno inimigo mais lento domina o ritmo; o herói não atravessa células
  // mais rápido do que um turno por passo.
  assert.ok(frames * FRAME_MS >= 8 * 350, 'ritmo limitado pelos turnos inimigos');
});

test('turno inimigo mais curto que o passo não acelera nem duplica turnos', () => {
  const route = horizontalRoute(5); // 4 passos
  const flow = createFlow({ route, enemyDurationMs: 50, enemyCount: 1 });

  const frames = simulate(flow);
  const elapsedMs = frames * FRAME_MS;

  assert.equal(flow.movement.completedSteps, 4);
  assert.deepEqual(flow.movement.position, { x: 4, y: 0 });
  assertOneTurnPerStep(flow);
  // Cada célula continua custando o passo completo (0,24 s), com tolerância de
  // um quadro de amostragem para mais ou para menos.
  const expectedMs = 4 * TILE_SECONDS * 1000;
  assert.ok(elapsedMs >= expectedMs - FRAME_MS, 'não anda mais rápido que o passo');
  assert.ok(elapsedMs <= expectedMs + FRAME_MS * 2 + 50, 'não perde tempo além do turno final');
});

test('sem inimigos se movendo o ritmo do passo é preservado e há um turno por célula', () => {
  const route = horizontalRoute(4); // 3 passos
  const flow = createFlow({ route, enemyDurationMs: 0, enemyCount: 3 });

  const frames = simulate(flow);
  const elapsedMs = frames * FRAME_MS;

  assert.equal(flow.movement.completedSteps, 3);
  assert.deepEqual(flow.movement.position, { x: 3, y: 0 });
  assertOneTurnPerStep(flow);
  const expectedMs = 3 * TILE_SECONDS * 1000;
  assert.ok(elapsedMs >= expectedMs - FRAME_MS, 'não completa células em quadros seguidos');
  assert.ok(elapsedMs <= expectedMs + FRAME_MS * 3, 'turnos vazios custam no máximo um quadro');
});

test('trocar o destino no meio do avanço visual não gera salto e mantém os turnos', () => {
  const flow = createFlow({
    route: routeOf([0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0]),
    enemyDurationMs: 350,
    enemyCount: 1,
  });

  // Avança até estar no meio de um passo (visual) já com dois passos concluídos.
  let guard = 0;
  while (guard < 500) {
    guard += 1;
    stepFrame(flow);
    if (flow.movement.completedSteps >= 2 && flow.movement.isMoving && flow.movement.progress > 0.25) {
      break;
    }
  }
  assert.ok(guard < 500, 'deveria estar no meio de um passo');
  const positionBefore = flow.movement.position;
  const reference = flow.movement.cell;

  // Nova rota a partir da célula de referência (destino do passo atual).
  const newRoute = routeOf(
    [reference.x, reference.y],
    [reference.x, reference.y + 1],
    [reference.x, reference.y + 2],
  );
  assert.equal(flow.movement.setPath(newRoute), true);
  assert.deepEqual(flow.movement.position, positionBefore, 'posição contínua ao replanejar');

  simulate(flow);

  assert.equal(flow.movement.isMoving, false);
  assert.deepEqual(flow.movement.position, { x: reference.x, y: reference.y + 2 });
  assertOneTurnPerStep(flow);
  assert.equal(flow.movement.completedSteps, 2 + 1 + 2, 'passo atual + dois passos da nova rota');
});

test('cancelar no meio do avanço visual para no centro da célula sem turno extra', () => {
  const flow = createFlow({
    route: horizontalRoute(7),
    enemyDurationMs: 350,
    enemyCount: 1,
  });

  let guard = 0;
  while (guard < 500) {
    guard += 1;
    stepFrame(flow);
    if (
      flow.phase === TURN_PHASES.ENEMIES &&
      flow.movement.isMoving &&
      flow.movement.progress > 0.3 &&
      flow.movement.progress < 0.8
    ) {
      break;
    }
  }
  assert.ok(guard < 500, 'deveria estar no meio do avanço visual na fase inimiga');

  assert.equal(flow.movement.cancelPath(), true);
  assert.equal(flow.movement.isMoving, true, 'passo iniciado termina no centro da célula');

  simulate(flow);

  assert.equal(flow.movement.isMoving, false);
  const { x, y } = flow.movement.position;
  assert.ok(Number.isInteger(x) && Number.isInteger(y), 'para no centro de uma célula');
  assert.equal(flow.movement.completedSteps, flow.enemyTurns, 'cancelar não cria turno extra');
  assert.equal(flow.completions.length, flow.movement.completedSteps);
  assert.deepEqual(flow.movement.cell, { x, y });
});
