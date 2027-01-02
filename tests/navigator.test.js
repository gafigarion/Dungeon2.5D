import test from 'node:test';
import assert from 'node:assert/strict';

import { DUNGEON_ONE } from '../js/config/dungeon1.js';
import { DungeonMap } from '../js/systems/dungeonMap.js';
import { HeroMovement } from '../js/systems/movement.js';
import { HeroNavigator, MOVE_STATUS } from '../js/systems/navigator.js';
import { directionBetween } from '../js/systems/directions.js';

function createNavigator() {
  const map = new DungeonMap(DUNGEON_ONE);
  const movement = new HeroMovement({
    ...map.heroStart,
    tileDuration: 0.5,
  });
  return { map, movement, navigator: new HeroNavigator({ map, movement }) };
}

test('planeja e percorre uma rota entre células da sala inicial', () => {
  const { map, movement, navigator } = createNavigator();
  const target = { x: 5, y: 27 };
  const result = navigator.requestMoveTo(target);

  assert.equal(result.status, MOVE_STATUS.MOVING);
  assert.deepEqual(result.target, target);
  assert.deepEqual(result.path[0], { x: map.heroStart.x, y: map.heroStart.y });
  assert.deepEqual(result.path.at(-1), target);
  assert.ok(result.path.length > 1);
  for (let i = 0; i < result.path.length; i += 1) {
    assert.equal(map.isWalkable(result.path[i].x, result.path[i].y), true);
    if (i > 0) assert.ok(directionBetween(result.path[i - 1], result.path[i]));
  }
  assert.equal(movement.isMoving, true);

  movement.update(1000);
  assert.equal(movement.isMoving, false);
  assert.deepEqual(movement.position, { x: target.x, y: target.y });
});

test('rota para a sala norte é bloqueada pela parede da porta', () => {
  const { map, navigator } = createNavigator();
  // A célula da porta (3,24) é parede, então não pode ser alvo de rota normal
  assert.equal(map.isWalkable(3, 24), false);
  // Tentar ir para a sala norte (3,23) é bloqueado porque a porta está no caminho
  const target = { x: 3, y: 23 };
  const result = navigator.requestMoveTo(target);
  assert.equal(result.status, MOVE_STATUS.UNREACHABLE);
});

test('célula bloqueada não altera a rota em andamento', () => {
  const { movement, navigator } = createNavigator();
  const first = navigator.requestMoveTo({ x: 5, y: 27 });
  assert.equal(first.status, MOVE_STATUS.MOVING);
  movement.update(0.2);
  const before = movement.remainingCells;

  const blocked = navigator.requestMoveTo({ x: 0, y: 0 });
  assert.equal(blocked.status, MOVE_STATUS.BLOCKED);
  assert.equal(blocked.path, null);
  assert.deepEqual(movement.remainingCells, before, 'rota original preservada');
});

test('destino inválido é tratado como bloqueado', () => {
  const { navigator } = createNavigator();
  assert.equal(navigator.requestMoveTo(null).status, MOVE_STATUS.BLOCKED);
  assert.equal(navigator.requestMoveTo({ x: 1.5, y: 2 }).status, MOVE_STATUS.BLOCKED);
});

test('clicar na própria célula parado retorna ARRIVED sem iniciar movimento', () => {
  const { map, movement, navigator } = createNavigator();
  const result = navigator.requestMoveTo({ x: map.heroStart.x, y: map.heroStart.y });
  assert.equal(result.status, MOVE_STATUS.ARRIVED);
  assert.equal(movement.isMoving, false);
  assert.deepEqual(result.path, [{ x: map.heroStart.x, y: map.heroStart.y }]);
});

test('clicar na célula de referência durante um passo manda parar nela', () => {
  const { movement, navigator } = createNavigator();
  navigator.requestMoveTo({ x: 5, y: 27 });
  movement.update(0.1);
  const reference = movement.cell;

  const result = navigator.requestMoveTo(reference);
  assert.equal(result.status, MOVE_STATUS.ARRIVING);
  assert.deepEqual(movement.remainingCells, [reference]);

  movement.update(1000);
  assert.equal(movement.isMoving, false);
  assert.deepEqual(movement.position, reference);
});

test('replanejar no meio do passo mantém a continuidade e parte da célula atual', () => {
  const { map, movement, navigator } = createNavigator();
  navigator.requestMoveTo({ x: 5, y: 27 });
  movement.update(0.2);
  const positionBefore = movement.position;
  const reference = movement.cell;

  const newTarget = { x: 1, y: 25 };
  assert.equal(map.isWalkable(newTarget.x, newTarget.y), true);
  const result = navigator.requestMoveTo(newTarget);
  assert.equal(result.status, MOVE_STATUS.MOVING);
  assert.deepEqual(result.path[0], reference);
  assert.deepEqual(result.path.at(-1), newTarget);
  assert.deepEqual(movement.position, positionBefore, 'sem salto visual ao replanejar');
  assert.ok(result.path.length > 1);

  movement.update(1000);
  assert.equal(movement.isMoving, false);
  assert.deepEqual(movement.position, { x: newTarget.x, y: newTarget.y });
});

test('cancelar rota com dropUnstarted descarta passo ainda não iniciado', () => {
  const { map, movement, navigator } = createNavigator();
  navigator.requestMoveTo({ x: 5, y: 27 });
  const hadRoute = navigator.cancel({ dropUnstarted: true });
  assert.equal(hadRoute, true);
  assert.equal(movement.queue.length, 0);
  assert.deepEqual(movement.position, { x: map.heroStart.x, y: map.heroStart.y });
});
