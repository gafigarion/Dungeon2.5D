import test from 'node:test';
import assert from 'node:assert/strict';

import { HeroMovement } from '../js/systems/movement.js';

const DURATION = 2; // segundos por passo, para contas exatas nos testes

function createMovement(x = 0, y = 0, facing = 'se') {
  return new HeroMovement({ x, y, facing, tileDuration: DURATION });
}

function cells(list) {
  return list.map(([x, y]) => ({ x, y }));
}

test('começa parado na célula inicial com a direção informada', () => {
  const movement = createMovement(4, 5, 'ne');
  assert.equal(movement.isMoving, false);
  assert.deepEqual(movement.cell, { x: 4, y: 5 });
  assert.deepEqual(movement.position, { x: 4, y: 5 });
  assert.deepEqual(movement.remainingCells, []);
  assert.equal(movement.direction, 'ne');
});

test('construtor rejeita coordenadas e duração inválidas', () => {
  assert.throws(() => createMovement(1.5, 0), TypeError);
  assert.throws(() => new HeroMovement({ x: 0, y: 0, tileDuration: 0 }), RangeError);
  assert.throws(() => new HeroMovement({ x: 0, y: 0, tileDuration: -1 }), RangeError);
});

test('rejeita rotas inválidas sem alterar o estado', () => {
  const movement = createMovement(0, 0);
  assert.equal(movement.setPath(null), false);
  assert.equal(movement.setPath([]), false);
  assert.equal(movement.setPath(cells([[0, 0]])), false, 'sem passos quando já está na célula');
  assert.equal(movement.setPath(cells([[1, 0], [2, 0]])), false, 'não começa na célula atual');
  assert.equal(movement.setPath(cells([[0, 0], [1, 1]])), false, 'passo diagonal');
  assert.equal(movement.setPath(cells([[0, 0], [2, 0]])), false, 'passo não adjacente');
  assert.equal(movement.isMoving, false);
  assert.deepEqual(movement.position, { x: 0, y: 0 });
});

test('percorre uma rota interpolando posição, direção e progresso', () => {
  const movement = createMovement(0, 0, 'nw');
  assert.equal(movement.setPath(cells([[0, 0], [1, 0], [1, 1]])), true);

  assert.equal(movement.isMoving, true);
  assert.deepEqual(movement.cell, { x: 1, y: 0 });
  assert.equal(movement.direction, 'se');
  assert.deepEqual(movement.position, { x: 0, y: 0 });
  assert.deepEqual(movement.remainingCells, cells([[1, 0], [1, 1]]));

  movement.update(DURATION / 2);
  assert.deepEqual(movement.position, { x: 0.5, y: 0 });
  assert.equal(movement.direction, 'se');

  movement.update(DURATION / 2);
  // Terminou o passo para (1,0) e já iniciou o passo para (1,1).
  assert.deepEqual(movement.position, { x: 1, y: 0 });
  assert.equal(movement.direction, 'sw');
  assert.deepEqual(movement.cell, { x: 1, y: 1 });
  assert.deepEqual(movement.remainingCells, cells([[1, 1]]));

  movement.update(DURATION / 2);
  assert.deepEqual(movement.position, { x: 1, y: 0.5 });

  movement.update(DURATION / 2);
  assert.equal(movement.isMoving, false);
  assert.deepEqual(movement.position, { x: 1, y: 1 });
  assert.deepEqual(movement.remainingCells, []);
  assert.equal(movement.direction, 'sw');
});

test('delta grande conclui vários passos e preserva o resto do tempo', () => {
  const movement = createMovement();
  movement.setPath(cells([[0, 0], [1, 0], [1, 1], [0, 1]]));

  movement.update(DURATION * 2.5); // 2 passos completos + metade do terceiro
  assert.equal(movement.isMoving, true);
  assert.equal(movement.direction, 'nw');
  assert.deepEqual(movement.position, { x: 0.5, y: 1 });

  movement.update(DURATION * 5);
  assert.equal(movement.isMoving, false);
  assert.deepEqual(movement.position, { x: 0, y: 1 });
});

test('delta maior que a rota inteira para exatamente no destino', () => {
  const movement = createMovement();
  movement.setPath(cells([[0, 0], [1, 0], [1, 1]]));
  movement.update(1000);
  assert.equal(movement.isMoving, false);
  assert.deepEqual(movement.position, { x: 1, y: 1 });
  assert.equal(movement.direction, 'sw');
});

test('delta zero ou negativo é ignorado', () => {
  const movement = createMovement();
  movement.setPath(cells([[0, 0], [1, 0]]));
  movement.update(0);
  movement.update(-5);
  movement.update(Number.NaN);
  assert.deepEqual(movement.position, { x: 0, y: 0 });
});

test('reconhece as quatro direções em um circuito fechado', () => {
  const movement = createMovement(0, 0);
  movement.setPath(cells([[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]));
  const seen = [movement.direction];
  for (let i = 0; i < 4; i += 1) {
    movement.update(DURATION);
    if (movement.isMoving) seen.push(movement.direction);
  }
  assert.deepEqual(seen, ['se', 'sw', 'nw', 'ne']);
  assert.equal(movement.isMoving, false);
});

test('substituir a rota no meio do passo não gera salto de posição', () => {
  const movement = createMovement();
  movement.setPath(cells([[0, 0], [1, 0], [2, 0], [3, 0]]));
  movement.update(DURATION / 2);
  assert.deepEqual(movement.position, { x: 0.5, y: 0 });

  // Nova rota planejada a partir da célula de referência (1,0): voltar para (0,0).
  assert.equal(movement.setPath(cells([[1, 0], [0, 0]])), true);
  assert.deepEqual(movement.position, { x: 0.5, y: 0 }, 'posição contínua após replanejar');
  assert.equal(movement.direction, 'se', 'passo atual continua');
  assert.deepEqual(movement.remainingCells, cells([[1, 0], [0, 0]]));

  movement.update(DURATION / 2);
  assert.deepEqual(movement.position, { x: 1, y: 0 });
  assert.equal(movement.direction, 'nw');
  assert.deepEqual(movement.remainingCells, cells([[0, 0]]));

  movement.update(DURATION);
  assert.equal(movement.isMoving, false);
  assert.deepEqual(movement.position, { x: 0, y: 0 });
});

test('nova rota que termina na célula de referência só conclui o passo atual', () => {
  const movement = createMovement();
  movement.setPath(cells([[0, 0], [1, 0], [2, 0]]));
  movement.update(DURATION / 2);

  assert.equal(movement.setPath(cells([[1, 0]])), true);
  assert.deepEqual(movement.remainingCells, cells([[1, 0]]));

  movement.update(DURATION / 2);
  assert.equal(movement.isMoving, false);
  assert.deepEqual(movement.position, { x: 1, y: 0 });
});

test('cancelar a rota descarta a fila e conclui o passo em andamento', () => {
  const movement = createMovement();
  movement.setPath(cells([[0, 0], [1, 0], [2, 0], [3, 0]]));
  movement.update(DURATION / 2);

  assert.equal(movement.cancelPath(), true);
  assert.equal(movement.isMoving, true);
  assert.deepEqual(movement.remainingCells, cells([[1, 0]]));

  movement.update(DURATION / 2);
  assert.equal(movement.isMoving, false);
  assert.deepEqual(movement.position, { x: 1, y: 0 });
  assert.equal(movement.cancelPath(), false);
});

test('completedSteps conta cada célula concluída, mesmo em deltas grandes', () => {
  const movement = createMovement();
  assert.equal(movement.completedSteps, 0);

  movement.setPath(cells([[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]));
  movement.update(DURATION / 2);
  assert.equal(movement.completedSteps, 0, 'meio passo ainda não conta');

  movement.update(DURATION / 2);
  assert.equal(movement.completedSteps, 1, 'concluiu a primeira célula');

  movement.update(DURATION * 2.5);
  assert.equal(movement.completedSteps, 3, 'duas células concluídas + meia');
  assert.equal(movement.isMoving, true);

  movement.update(DURATION * 5);
  assert.equal(movement.completedSteps, 4);
  assert.equal(movement.isMoving, false);
});

test('cancelar parado ou com fila pendente informa se havia algo a cancelar', () => {
  const movement = createMovement();
  assert.equal(movement.cancelPath(), false);
  movement.setPath(cells([[0, 0], [1, 0], [1, 1]]));
  assert.equal(movement.cancelPath(), true);
  movement.update(DURATION);
  assert.equal(movement.isMoving, false);
  assert.deepEqual(movement.position, { x: 1, y: 0 });
});

test('cancelar com dropUnstarted descarta um passo ainda em progresso 0', () => {
  const movement = createMovement();
  assert.equal(movement.setPath(cells([[0, 0], [1, 0], [1, 1]])), true);
  assert.equal(movement.progress, 0);
  assert.equal(movement.isMoving, true);

  assert.equal(movement.cancelPath({ dropUnstarted: true }), true);
  assert.equal(movement.isMoving, false);
  assert.deepEqual(movement.position, { x: 0, y: 0 }, 'não anda a célula extra');
  assert.deepEqual(movement.cell, { x: 0, y: 0 });
  assert.deepEqual(movement.remainingCells, []);
  assert.equal(movement.completedSteps, 0);
});

test('dropUnstarted após concluir um passo para no centro da célula alcançada', () => {
  const movement = createMovement();
  movement.setPath(cells([[0, 0], [1, 0], [1, 1], [0, 1]]));
  movement.update(DURATION);
  // O passo para (1, 1) já foi iniciado em progresso 0.
  assert.equal(movement.completedSteps, 1);
  assert.equal(movement.isMoving, true);
  assert.equal(movement.progress, 0);
  assert.deepEqual(movement.remainingCells, cells([[1, 1], [0, 1]]));

  assert.equal(movement.cancelPath({ dropUnstarted: true }), true);
  assert.equal(movement.isMoving, false);
  assert.deepEqual(movement.position, { x: 1, y: 0 });
  assert.deepEqual(movement.cell, { x: 1, y: 0 });
  assert.equal(movement.completedSteps, 1);
});

test('dropUnstarted não interrompe um passo que já saiu do centro', () => {
  const movement = createMovement();
  movement.setPath(cells([[0, 0], [1, 0], [2, 0]]));
  movement.update(DURATION / 2);
  assert.deepEqual(movement.position, { x: 0.5, y: 0 });

  assert.equal(movement.cancelPath({ dropUnstarted: true }), true);
  assert.equal(movement.isMoving, true);
  assert.deepEqual(movement.remainingCells, cells([[1, 0]]));
  movement.update(DURATION / 2);
  assert.equal(movement.isMoving, false);
  assert.deepEqual(movement.position, { x: 1, y: 0 });
  assert.equal(movement.completedSteps, 1);
});

test('avanço visual interpola sem concluir o passo e limita o progresso a 1', () => {
  const movement = createMovement();
  movement.setPath(cells([[0, 0], [1, 0], [2, 0]]));

  assert.equal(movement.advanceVisual(DURATION * 0.5), 0);
  assert.equal(movement.progress, 0.5);
  assert.deepEqual(movement.position, { x: 0.5, y: 0 });
  assert.equal(movement.completedSteps, 0);
  assert.equal(movement.isStepPending, false);

  // Completa a interpolação do passo e devolve o excedente, sem concluir.
  const extra = movement.advanceVisual(DURATION * 0.5 + 0.75);
  assert.equal(extra, 0.75);
  assert.equal(movement.progress, 1);
  assert.equal(movement.isStepPending, true);
  assert.equal(movement.completedSteps, 0, 'avanço visual não conclui a célula');
  assert.deepEqual(movement.position, { x: 1, y: 0 });
  assert.deepEqual(movement.cell, { x: 1, y: 0 });
  assert.deepEqual(movement.remainingCells, cells([[1, 0], [2, 0]]));

  // Já pendente: qualquer tempo adicional vira excedente sem alterar o passo.
  assert.equal(movement.advanceVisual(0.4), 0.4);
  assert.equal(movement.progress, 1);
  assert.equal(movement.completedSteps, 0);
});

test('avanço visual ignora deltas inválidos e devolve o delta com o herói parado', () => {
  const movement = createMovement();
  assert.equal(movement.advanceVisual(0.5), 0.5, 'parado não consome tempo');
  assert.equal(movement.completedSteps, 0);

  movement.setPath(cells([[0, 0], [1, 0]]));
  for (const invalid of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(movement.advanceVisual(invalid), 0);
  }
  assert.equal(movement.progress, 0);
  assert.equal(movement.completedSteps, 0);
});

test('completePendingStep conclui o passo pendente uma única vez e inicia o próximo', () => {
  const movement = createMovement();
  movement.setPath(cells([[0, 0], [1, 0], [1, 1]]));
  movement.advanceVisual(DURATION);
  assert.equal(movement.isStepPending, true);
  assert.equal(movement.completedSteps, 0);

  assert.equal(movement.completePendingStep(), true);
  assert.equal(movement.completedSteps, 1);
  assert.equal(movement.isStepPending, false);
  assert.deepEqual(movement.position, { x: 1, y: 0 });
  assert.deepEqual(movement.cell, { x: 1, y: 1 });
  assert.equal(movement.direction, 'sw');
  assert.deepEqual(movement.remainingCells, cells([[1, 1]]));

  assert.equal(movement.completePendingStep(), false, 'não conclui o mesmo passo de novo');
  assert.equal(movement.completedSteps, 1);
});

test('completePendingStep não faz nada com passo incompleto ou herói parado', () => {
  const movement = createMovement();
  assert.equal(movement.completePendingStep(), false);

  movement.setPath(cells([[0, 0], [1, 0]]));
  movement.advanceVisual(DURATION / 2);
  assert.equal(movement.isStepPending, false);
  assert.equal(movement.completePendingStep(), false);
  assert.equal(movement.completedSteps, 0);
  assert.deepEqual(movement.position, { x: 0.5, y: 0 });
});

test('tempo excedente do avanço visual é preservado e aplicado ao próximo passo', () => {
  const epsilon = 1e-9;
  const movement = createMovement();
  movement.setPath(cells([[0, 0], [1, 0], [2, 0]]));
  movement.update(DURATION * 0.8);
  assert.ok(Math.abs(movement.progress - 0.8) < epsilon);

  // Faltam 0,4 s para o fim do passo; sobram 0,6 s do delta.
  const leftover = movement.advanceVisual(1);
  assert.ok(Math.abs(leftover - 0.6) < epsilon);
  assert.equal(movement.isStepPending, true);
  assert.equal(movement.completePendingStep(), true);
  assert.equal(movement.completedSteps, 1);

  // O excedente inicia o próximo passo (0,6 s / 2 s = 0,3) sem concluí-lo.
  assert.equal(movement.advanceVisual(leftover), 0);
  assert.ok(Math.abs(movement.progress - 0.3) < epsilon);
  const position = movement.position;
  assert.ok(Math.abs(position.x - 1.3) < epsilon);
  assert.ok(Math.abs(position.y) < epsilon);
  assert.equal(movement.completedSteps, 1);
  assert.equal(movement.isStepPending, false);
});

test('advanceStep conclui no máximo um passo por chamada e devolve o excedente', () => {
  const movement = createMovement();
  movement.setPath(cells([[0, 0], [1, 0], [2, 0], [3, 0]]));

  const result = movement.advanceStep(DURATION + 0.5);
  assert.deepEqual(result, { completed: true, leftoverSeconds: 0.5 });
  assert.equal(movement.completedSteps, 1);
  assert.equal(movement.isStepPending, false);
  assert.equal(movement.progress, 0);
  assert.deepEqual(movement.position, { x: 1, y: 0 });

  movement.advanceVisual(result.leftoverSeconds);
  assert.equal(movement.progress, 0.25);
  assert.equal(movement.completedSteps, 1, 'aplicar o excedente não conclui outra célula');

  const idle = createMovement();
  assert.deepEqual(idle.advanceStep(DURATION), { completed: false, leftoverSeconds: 0 });
});

test('trocar a rota durante o avanço visual preserva posição e passo atual', () => {
  const movement = createMovement();
  movement.setPath(cells([[0, 0], [1, 0], [2, 0]]));
  movement.advanceVisual(DURATION / 2);
  assert.deepEqual(movement.position, { x: 0.5, y: 0 });

  // Nova rota planejada a partir da célula de referência (1,0).
  assert.equal(movement.setPath(cells([[1, 0], [1, 1]])), true);
  assert.deepEqual(movement.position, { x: 0.5, y: 0 }, 'sem salto ao replanejar');
  assert.equal(movement.direction, 'se');
  assert.deepEqual(movement.remainingCells, cells([[1, 0], [1, 1]]));

  assert.equal(movement.advanceVisual(DURATION / 2), 0);
  assert.equal(movement.isStepPending, true);
  assert.equal(movement.completePendingStep(), true);
  assert.equal(movement.completedSteps, 1);
  assert.equal(movement.direction, 'sw');
  assert.deepEqual(movement.position, { x: 1, y: 0 });
  assert.deepEqual(movement.remainingCells, cells([[1, 1]]));
});

test('cancelar, dropUnstarted e halt funcionam durante o avanço visual', () => {
  const moving = createMovement();
  moving.setPath(cells([[0, 0], [1, 0], [2, 0]]));
  moving.advanceVisual(DURATION * 0.5);
  assert.equal(moving.cancelPath(), true);
  assert.equal(moving.isMoving, true, 'passo já iniciado termina no centro da próxima célula');
  assert.deepEqual(moving.remainingCells, cells([[1, 0]]));

  const leftover = moving.advanceVisual(DURATION);
  assert.equal(leftover, DURATION * 0.5);
  assert.equal(moving.isStepPending, true);
  assert.equal(moving.completePendingStep(), true);
  assert.equal(moving.isMoving, false, 'sem fila, para no centro da célula alcançada');
  assert.deepEqual(moving.position, { x: 1, y: 0 });
  assert.equal(moving.completedSteps, 1);

  const pending = createMovement();
  pending.setPath(cells([[0, 0], [1, 0], [2, 0]]));
  pending.advanceVisual(DURATION);
  assert.equal(pending.isStepPending, true);
  assert.equal(pending.cancelPath({ dropUnstarted: true }), true);
  assert.equal(pending.isStepPending, true, 'passo pendente (progresso 1) não é descartado');
  assert.equal(pending.completePendingStep(), true);
  assert.equal(pending.isMoving, false, 'a fila foi descartada e o herói para em (1,0)');
  assert.deepEqual(pending.position, { x: 1, y: 0 });
  assert.equal(pending.completedSteps, 1);

  const halted = createMovement();
  halted.setPath(cells([[0, 0], [1, 0], [2, 0]]));
  halted.advanceVisual(DURATION * 0.75);
  assert.equal(halted.halt(), true);
  assert.equal(halted.isMoving, false);
  assert.equal(halted.isStepPending, false);
  assert.deepEqual(halted.position, { x: 1, y: 0 }, 'halt posiciona no destino do passo');
  assert.equal(halted.completedSteps, 0, 'halt não conta o passo como concluído');
});

test('update continua concluindo e consumindo o tempo excedente de um passo pendente', () => {
  const movement = createMovement();
  movement.setPath(cells([[0, 0], [1, 0], [2, 0]]));
  movement.advanceVisual(DURATION);
  assert.equal(movement.isStepPending, true);

  movement.update(0.5);
  assert.equal(movement.completedSteps, 1);
  assert.equal(movement.progress, 0.25);
  assert.deepEqual(movement.position, { x: 1.25, y: 0 });
});

test('teleport limpa a fila, posiciona na célula e não conta passo', () => {
  const movement = createMovement();
  movement.setPath(cells([[0, 0], [1, 0], [2, 0]]));
  movement.advanceVisual(DURATION * 0.5);
  const completedBefore = movement.completedSteps;

  movement.teleport(3, 5, 'sw');
  assert.equal(movement.isMoving, false);
  assert.equal(movement.isStepPending, false);
  assert.deepEqual(movement.cell, { x: 3, y: 5 });
  assert.deepEqual(movement.position, { x: 3, y: 5 });
  assert.deepEqual(movement.remainingCells, []);
  assert.equal(movement.progress, 0);
  assert.equal(movement.direction, 'sw');
  assert.equal(movement.completedSteps, completedBefore);

  // Sem direção informada, mantém a orientação atual.
  movement.teleport(4, 5);
  assert.equal(movement.direction, 'sw');
  assert.deepEqual(movement.position, { x: 4, y: 5 });
  assert.throws(() => movement.teleport(1.5, 2), TypeError);
  assert.throws(() => movement.teleport(1, 2.5), TypeError);
});
