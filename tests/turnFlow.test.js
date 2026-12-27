import test from 'node:test';
import assert from 'node:assert/strict';

import { HeroMovement } from '../js/systems/movement.js';
import { TURN_PHASES } from '../js/systems/turns.js';
import {
  COMMAND_REQUEST_DECISIONS,
  COMMAND_TYPES,
  createAttackCommand,
  createMoveCommand,
  getEnemyTurnRemainingSeconds,
  isValidCommand,
  resolveCommandRequest,
  resolveEnemyPhaseTiming,
  shouldApplyBufferedCommand,
} from '../js/systems/turnFlow.js';

/**
 * Simulação pura com `dt` fixo do fluxo de fases da cena (fase do herói x fase
 * dos inimigos), espelhando as decisões de `DungeonScene.update`:
 * - na fase do herói, `HeroMovement.advanceStep` conclui no máximo um passo e
 *   o excedente vai para o avanço visual do próximo passo, já no turno inimigo;
 * - na fase dos inimigos, o tempo do quadro é dividido por
 *   `resolveEnemyPhaseTiming` (passos em paralelo + hold); quando o turno
 *   termina, a fase do herói começa no mesmo quadro, aplica o comando guardado,
 *   conclui o passo pendente (se houver) e reaproveita o tempo excedente sem
 *   avançar o herói duas vezes no mesmo quadro.
 */

const TILE_SECONDS = 0.24;
const FRAME_MS = 16;
const MAX_SEGMENTS = 6;

function routeOf(...coordinates) {
  return coordinates.map(([x, y]) => ({ x, y }));
}

function horizontalRoute(length, y = 0) {
  return Array.from({ length }, (_, x) => ({ x, y }));
}

function createEnemyStub(tileDurationSeconds) {
  const stub = {
    remainingMs: 0,
    ai: {
      alive: true,
      movement: {
        get isMoving() {
          return stub.remainingMs > 0;
        },
        get tileDuration() {
          return tileDurationSeconds;
        },
        get progress() {
          if (tileDurationSeconds <= 0) return 1;
          return 1 - stub.remainingMs / (tileDurationSeconds * 1000);
        },
      },
    },
  };
  return stub;
}

function createFlow({
  route = null,
  enemyDurationMs = 350,
  enemyCount = 2,
  holdMs = 0,
  startX = 0,
  startY = 0,
} = {}) {
  const start = route ? route[0] : { x: startX, y: startY };
  const movement = new HeroMovement({
    x: start.x,
    y: start.y,
    facing: 'se',
    tileDuration: TILE_SECONDS,
  });
  if (route) assert.equal(movement.setPath(route), true);
  const tileDurationSeconds = enemyDurationMs / 1000;
  return {
    movement,
    phase: TURN_PHASES.HERO,
    enemyDurationMs,
    enemyDurationSeconds: tileDurationSeconds,
    holdMs,
    enemies: Array.from({ length: enemyCount }, () =>
      createEnemyStub(tileDurationSeconds),
    ),
    enemyTurns: 0,
    completions: [],
    pendingCommand: null,
    appliedCommands: [],
    applyCommand: null,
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

function applyBuffered(flow) {
  const command = flow.pendingCommand;
  if (
    !shouldApplyBufferedCommand({
      command,
      phase: flow.phase,
    })
  ) {
    return false;
  }
  flow.pendingCommand = null;
  flow.appliedCommands.push({
    command,
    phase: flow.phase,
    step: flow.movement.completedSteps,
  });
  if (typeof flow.applyCommand === 'function') {
    flow.applyCommand(flow, command);
  }
  return true;
}

function stepFrame(flow, deltaMs = FRAME_MS) {
  let remainingSeconds = deltaMs / 1000;
  // Espelha `DungeonScene._stepCompletedThisFrame`: no máximo uma conclusão
  // de célula por quadro, mesmo quando o excedente enche o próximo passo e o
  // turno inimigo seguinte é vazio.
  let stepCompleted = false;

  for (let segment = 0; segment < MAX_SEGMENTS; segment += 1) {
    if (flow.phase === TURN_PHASES.ENEMIES) {
      const timing = resolveEnemyPhaseTiming({
        enemies: flow.enemies,
        holdMs: flow.holdMs,
        deltaSeconds: remainingSeconds,
      });
      const elapsed = timing.elapsedSeconds;
      if (flow.movement.isMoving) flow.movement.advanceVisual(elapsed);
      for (const enemy of flow.enemies) {
        enemy.remainingMs = Math.max(0, enemy.remainingMs - elapsed * 1000);
      }
      flow.holdMs = timing.finished
        ? 0
        : Math.max(0, flow.holdMs - elapsed * 1000);
      if (!timing.finished) return;

      remainingSeconds = timing.leftoverSeconds;
      flow.phase = TURN_PHASES.HERO;
      applyBuffered(flow);
      if (flow.movement.isStepPending && !stepCompleted) {
        completePending(flow, false);
        stepCompleted = true;
        flow.phase = TURN_PHASES.ENEMIES;
        startEnemyTurn(flow);
        if (remainingSeconds > 0) {
          flow.movement.advanceVisual(remainingSeconds);
        }
        remainingSeconds = 0;
        continue;
      }
      continue;
    }

    if (stepCompleted) return;
    const { completed, leftoverSeconds } = flow.movement.advanceStep(
      remainingSeconds,
    );
    if (completed) {
      stepCompleted = true;
      flow.completions.push({
        step: flow.movement.completedSteps,
        sourcePhase: TURN_PHASES.HERO,
        enemyMoving: false,
      });
      flow.phase = TURN_PHASES.ENEMIES;
      startEnemyTurn(flow);
      if (leftoverSeconds > 0) flow.movement.advanceVisual(leftoverSeconds);
      return;
    }
    return;
  }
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

test('resolveCommandRequest aplica na fase do herói, guarda nos inimigos e ignora bloqueios', () => {
  assert.equal(
    resolveCommandRequest({ phase: TURN_PHASES.HERO }),
    COMMAND_REQUEST_DECISIONS.APPLY,
  );
  assert.equal(
    resolveCommandRequest({ phase: TURN_PHASES.ENEMIES }),
    COMMAND_REQUEST_DECISIONS.QUEUE,
  );
  assert.equal(
    resolveCommandRequest({ phase: TURN_PHASES.ENEMIES, defeated: true }),
    COMMAND_REQUEST_DECISIONS.IGNORE,
  );
  assert.equal(
    resolveCommandRequest({ phase: TURN_PHASES.HERO, inventoryOpen: true }),
    COMMAND_REQUEST_DECISIONS.IGNORE,
  );
});

test('comandos de movimento/ataque são imutáveis e validados', () => {
  const move = createMoveCommand({ x: 3, y: 4 });
  assert.equal(Object.isFrozen(move), true);
  assert.equal(Object.isFrozen(move.cell), true);
  assert.deepEqual(move, {
    type: COMMAND_TYPES.MOVE,
    cell: { x: 3, y: 4 },
  });
  assert.equal(createMoveCommand({ x: 3.5, y: 4 }), null);
  assert.equal(createMoveCommand(null), null);

  const attack = createAttackCommand('skeleton-0');
  assert.equal(Object.isFrozen(attack), true);
  assert.deepEqual(attack, {
    type: COMMAND_TYPES.ATTACK,
    enemyId: 'skeleton-0',
  });
  assert.equal(createAttackCommand(''), null);
  assert.equal(createAttackCommand(42), null);

  assert.equal(isValidCommand(move), true);
  assert.equal(isValidCommand(attack), true);
  assert.equal(isValidCommand(null), false);
  assert.equal(isValidCommand({ type: 'move', cell: { x: 'a', y: 0 } }), false);
  assert.equal(isValidCommand({ type: 'attack', enemyId: '' }), false);
  assert.equal(isValidCommand({ type: 'wait' }), false);

  assert.equal(
    shouldApplyBufferedCommand({ command: move, phase: TURN_PHASES.HERO }),
    true,
  );
  assert.equal(
    shouldApplyBufferedCommand({ command: move, phase: TURN_PHASES.ENEMIES }),
    false,
  );
  assert.equal(
    shouldApplyBufferedCommand({ command: move, phase: TURN_PHASES.HERO, defeated: true }),
    false,
  );
  assert.equal(
    shouldApplyBufferedCommand({ command: move, phase: TURN_PHASES.HERO, inventoryOpen: true }),
    false,
  );
  assert.equal(
    shouldApplyBufferedCommand({ command: null, phase: TURN_PHASES.HERO }),
    false,
  );
});

test('getEnemyTurnRemainingSeconds usa o maior tempo entre passos e hold', () => {
  const enemies = [
    { ai: { alive: true, movement: { isMoving: true, tileDuration: 0.4, progress: 0.5 } } }, // 0,2 s
    { ai: { alive: true, movement: { isMoving: true, tileDuration: 0.3, progress: 0.2 } } }, // 0,24 s
    { ai: { alive: false, movement: { isMoving: true, tileDuration: 2, progress: 0 } } }, // morto
    { ai: { alive: true, movement: { isMoving: false, tileDuration: 1, progress: 0 } } }, // parado
  ];
  assert.ok(Math.abs(getEnemyTurnRemainingSeconds({ enemies }) - 0.24) < 1e-9);
  assert.ok(Math.abs(getEnemyTurnRemainingSeconds({ enemies, holdMs: 500 }) - 0.5) < 1e-9);
  assert.equal(getEnemyTurnRemainingSeconds({ enemies: [], holdMs: 0 }), 0);
  assert.equal(getEnemyTurnRemainingSeconds({ enemies: [], holdMs: -10 }), 0);
  assert.equal(getEnemyTurnRemainingSeconds(), 0);
});

test('resolveEnemyPhaseTiming devolve o tempo excedente da fase dos inimigos', () => {
  // Sem inimigos se movendo e sem hold: a fase inimiga termina na hora e o
  // quadro inteiro fica para a fase do herói (sem quadro morto).
  assert.deepEqual(
    resolveEnemyPhaseTiming({ enemies: [], holdMs: 0, deltaSeconds: 0.016 }),
    { finished: true, elapsedSeconds: 0, leftoverSeconds: 0.016 },
  );

  const moving = {
    ai: { alive: true, movement: { isMoving: true, tileDuration: 0.2, progress: 0.5 } }, // 0,1 s
  };
  const stillRunning = resolveEnemyPhaseTiming({
    enemies: [moving],
    holdMs: 0,
    deltaSeconds: 0.016,
  });
  assert.equal(stillRunning.finished, false);
  assert.equal(stillRunning.elapsedSeconds, 0.016);
  assert.equal(stillRunning.leftoverSeconds, 0);

  const endsInsideFrame = resolveEnemyPhaseTiming({
    enemies: [moving],
    holdMs: 0,
    deltaSeconds: 0.13,
  });
  assert.equal(endsInsideFrame.finished, true);
  assert.ok(Math.abs(endsInsideFrame.elapsedSeconds - 0.1) < 1e-9);
  assert.ok(Math.abs(endsInsideFrame.leftoverSeconds - 0.03) < 1e-9);

  // O hold de ataque roda em paralelo e domina o tempo restante.
  const holdRunning = resolveEnemyPhaseTiming({
    enemies: [moving],
    holdMs: 250,
    deltaSeconds: 0.2,
  });
  assert.equal(holdRunning.finished, false);
  assert.equal(holdRunning.elapsedSeconds, 0.2);
  const holdEnded = resolveEnemyPhaseTiming({
    enemies: [moving],
    holdMs: 250,
    deltaSeconds: 0.3,
  });
  assert.equal(holdEnded.finished, true);
  assert.ok(Math.abs(holdEnded.elapsedSeconds - 0.25) < 1e-9);
  assert.ok(Math.abs(holdEnded.leftoverSeconds - 0.05) < 1e-9);

  assert.deepEqual(
    resolveEnemyPhaseTiming({ enemies: [], holdMs: 0, deltaSeconds: 0 }),
    { finished: true, elapsedSeconds: 0, leftoverSeconds: 0 },
  );
  assert.deepEqual(
    resolveEnemyPhaseTiming({ enemies: [], holdMs: 0, deltaSeconds: Number.NaN }),
    { finished: true, elapsedSeconds: 0, leftoverSeconds: 0 },
  );
});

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
  assert.ok(elapsedMs <= expectedMs + FRAME_MS * 2, 'turnos vazios não custam quadro morto');
});

test('delta maior que o passo com turnos vazios ainda conclui no máximo uma célula por quadro', () => {
  const flow = createFlow({
    route: horizontalRoute(4),
    enemyDurationMs: 0,
    enemyCount: 2,
  });

  // 250 ms é maior que o passo (240 ms); o excedente visual não pode completar
  // uma segunda célula no mesmo quadro mesmo quando o turno inimigo é vazio.
  for (let frame = 0; frame < 3; frame += 1) {
    const before = flow.movement.completedSteps;
    stepFrame(flow, 250);
    const diff = flow.movement.completedSteps - before;
    assert.ok(diff <= 1, `quadro ${frame}: concluiu ${diff} células`);
  }
  simulate(flow);
  assert.equal(flow.movement.completedSteps, 3);
  assertOneTurnPerStep(flow);
});

test('transição com excedente que enche o próximo passo e turno vazio não conclui duas células', () => {
  const flow = createFlow({
    route: horizontalRoute(5),
    enemyDurationMs: 240,
    enemyCount: 2,
  });
  flow.phase = TURN_PHASES.ENEMIES;
  flow.enemyTurns = 1;
  // Herói já no fim do passo atual (pendente), com fila para continuar.
  flow.movement.advanceVisual(TILE_SECONDS);
  assert.equal(flow.movement.isStepPending, true);
  // O único inimigo em movimento termina 10 ms depois do início do quadro;
  // sobram 240 ms para a fase do herói (exatamente um passo).
  flow.enemies[0].remainingMs = 10;
  flow.enemies[1].remainingMs = 0;
  flow.enemyDurationMs = 0; // turno inimigo seguinte vazio

  stepFrame(flow, 250);

  assert.equal(flow.completions.length, 1, 'uma única conclusão no quadro');
  assert.equal(flow.movement.completedSteps, 1);
  assert.equal(flow.movement.isStepPending, true);
  assert.equal(flow.phase, TURN_PHASES.HERO);
  assert.equal(flow.enemyTurns, 2);

  // No quadro seguinte o passo pendente conclui normalmente, uma vez só.
  stepFrame(flow, 16);
  assert.equal(flow.completions.length, 2);
  assert.equal(flow.movement.completedSteps, 2);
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

test('fim do turno dos inimigos começa a fase do herói no mesmo quadro sem contar tempo duas vezes', () => {
  const flow = createFlow({ route: null, startX: 0, startY: 0 });
  flow.movement.setPath(routeOf([0, 0], [1, 0], [2, 0], [3, 0], [4, 0]));
  flow.phase = TURN_PHASES.ENEMIES;
  flow.enemyTurns = 1;
  // O único inimigo termina o passo 10 ms depois do início do quadro.
  flow.enemies[0].remainingMs = 10;

  stepFrame(flow, 16);

  assert.equal(flow.phase, TURN_PHASES.HERO);
  assert.equal(flow.movement.completedSteps, 0);
  // 10 ms na fase inimiga + 6 ms de excedente na fase do herói = 16 ms totais.
  assert.ok(
    Math.abs(flow.movement.progress - 0.016 / TILE_SECONDS) < 1e-9,
    'o excedente completa o quadro sem avançar o herói duas vezes',
  );
});

test('hold de ataque no fim do turno inimigo também deixa o excedente para o herói', () => {
  const flow = createFlow({ route: null, startX: 0, startY: 0, holdMs: 30 });
  flow.movement.setPath(routeOf([0, 0], [1, 0], [2, 0], [3, 0], [4, 0]));
  flow.phase = TURN_PHASES.ENEMIES;
  flow.enemyTurns = 1;
  // Nenhum inimigo se move; só o hold de ataque segura o turno.
  for (const enemy of flow.enemies) enemy.remainingMs = 0;

  stepFrame(flow, 50);

  assert.equal(flow.phase, TURN_PHASES.HERO);
  assert.equal(flow.holdMs, 0);
  // 30 ms de hold + 20 ms de excedente = 50 ms de avanço visual.
  assert.ok(
    Math.abs(flow.movement.progress - 0.05 / TILE_SECONDS) < 1e-9,
    'o tempo excedente após o hold é aproveitado no mesmo quadro',
  );
});

test('comando guardado durante os inimigos só é aplicado no início da fase do herói', () => {
  const flow = createFlow({
    route: routeOf([0, 0], [1, 0], [2, 0], [3, 0], [4, 0]),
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
      flow.movement.progress > 0.25 &&
      flow.movement.progress < 0.75
    ) {
      break;
    }
  }
  assert.ok(guard < 500, 'deveria estar no meio da fase dos inimigos');

  const reference = flow.movement.cell;
  const oldRemaining = flow.movement.remainingCells;
  const oldDirection = flow.movement.direction;
  const positionBefore = flow.movement.position;
  const command = createMoveCommand({ x: reference.x, y: reference.y + 2 });
  flow.pendingCommand = command;
  flow.applyCommand = (targetFlow, applied) => {
    const start = targetFlow.movement.cell;
    // Nova rota a partir da célula de referência (como o HeroNavigator faria).
    assert.equal(
      targetFlow.movement.setPath([
        { x: start.x, y: start.y },
        { x: reference.x, y: reference.y + 1 },
        { x: applied.cell.x, y: applied.cell.y },
      ]),
      true,
    );
  };

  // Enquanto a fase ainda é dos inimigos, nada muda na rota nem na direção.
  assert.equal(flow.pendingCommand, command);
  assert.deepEqual(flow.movement.remainingCells, oldRemaining);
  assert.equal(flow.movement.direction, oldDirection);
  assert.deepEqual(flow.movement.position, positionBefore);

  guard = 0;
  while (guard < 500 && flow.appliedCommands.length === 0) {
    guard += 1;
    stepFrame(flow);
    if (flow.appliedCommands.length === 0 && flow.phase === TURN_PHASES.ENEMIES) {
      // Antes de aplicar, a rota original continua intacta (sem efeito fantasma).
      assert.deepEqual(flow.movement.remainingCells, oldRemaining);
      assert.equal(flow.movement.direction, oldDirection);
    }
  }
  assert.ok(guard < 500, 'o comando guardado deveria ser aplicado');
  assert.equal(flow.appliedCommands.length, 1);
  assert.equal(flow.appliedCommands[0].phase, TURN_PHASES.HERO);
  assert.equal(flow.pendingCommand, null);
  assert.deepEqual(flow.appliedCommands[0].command, command);

  simulate(flow);
  assert.equal(flow.movement.isMoving, false);
  assert.deepEqual(flow.movement.position, { x: reference.x, y: reference.y + 2 });
  assertOneTurnPerStep(flow);
});

test('comando guardado com os inimigos parados é aplicado e avança no mesmo quadro', () => {
  const flow = createFlow({ route: null, startX: 0, startY: 0, enemyDurationMs: 10 });
  flow.phase = TURN_PHASES.ENEMIES;
  flow.enemyTurns = 1;
  flow.enemies[0].remainingMs = 10;
  const command = createMoveCommand({ x: 1, y: 0 });
  flow.pendingCommand = command;
  flow.applyCommand = (targetFlow, applied) => {
    targetFlow.movement.setPath([
      { x: 0, y: 0 },
      { x: applied.cell.x, y: applied.cell.y },
    ]);
  };

  stepFrame(flow, 16);

  assert.equal(flow.appliedCommands.length, 1);
  assert.equal(flow.appliedCommands[0].phase, TURN_PHASES.HERO);
  assert.equal(flow.phase, TURN_PHASES.HERO);
  assert.equal(flow.movement.isMoving, true);
  // 6 ms excedentes depois dos 10 ms de turno inimigo, no mesmo quadro.
  assert.ok(Math.abs(flow.movement.progress - 0.006 / TILE_SECONDS) < 1e-9);
});
