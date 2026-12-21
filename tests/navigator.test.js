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

test('planeja e percorre uma rota até o selo de saída no mapa real', () => {
  const { map, movement, navigator } = createNavigator();
  const target = { x: map.exit.x, y: map.exit.y };
  const result = navigator.requestMoveTo(target);

  assert.equal(result.status, MOVE_STATUS.MOVING);
  assert.deepEqual(result.target, target);
  assert.deepEqual(result.path[0], { x: map.heroStart.x, y: map.heroStart.y });
  assert.deepEqual(result.path.at(-1), target);
  assert.ok(result.path.length > 5);
  for (let i = 0; i < result.path.length; i += 1) {
    assert.equal(map.isWalkable(result.path[i].x, result.path[i].y), true);
    if (i > 0) assert.ok(directionBetween(result.path[i - 1], result.path[i]));
  }
  assert.equal(movement.isMoving, true);

  movement.update(1000);
  assert.equal(movement.isMoving, false);
  assert.deepEqual(movement.position, { x: target.x, y: target.y });
});

test('célula bloqueada não altera a rota em andamento', () => {
  const { movement, navigator } = createNavigator();
  const first = navigator.requestMoveTo({ x: 3, y: 6 });
  assert.equal(first.status, MOVE_STATUS.MOVING);
  movement.update(0.2);
  const before = movement.remainingCells;

  const blocked = navigator.requestMoveTo({ x: 0, y: 0 });
  assert.equal(blocked.status, MOVE_STATUS.BLOCKED);
  assert.equal(blocked.path, null);
  assert.deepEqual(movement.remainingCells, before, 'rota original preservada');

  const prop = navigator.requestMoveTo({ x: 10, y: 8 }); // mesa
  assert.equal(prop.status, MOVE_STATUS.BLOCKED);
  assert.deepEqual(movement.remainingCells, before);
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
  navigator.requestMoveTo({ x: 3, y: 6 });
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
  navigator.requestMoveTo({ x: 3, y: 6 });
  movement.update(0.2);
  const positionBefore = movement.position;
  const reference = movement.cell;

  const newTarget = { x: 4, y: 16 };
  assert.equal(map.isWalkable(newTarget.x, newTarget.y), true);
  const result = navigator.requestMoveTo(newTarget);
  assert.equal(result.status, MOVE_STATUS.MOVING);
  assert.deepEqual(result.path[0], reference);
  assert.deepEqual(result.path.at(-1), newTarget);
  assert.deepEqual(movement.position, positionBefore, 'sem salto visual ao replanejar');
  assert.ok(result.path.length > 1);

  movement.update(1000);
  assert.equal(movement.isMoving, false);
  assert.deepEqual(movement.position, newTarget);
});

test('destino sem rota possível retorna UNREACHABLE sem alterar o movimento', () => {
  const tinyMap = {
    cols: 3,
    rows: 1,
    isWalkable: (x, y) => y === 0 && (x === 0 || x === 2),
  };
  const movement = new HeroMovement({ x: 0, y: 0, tileDuration: 0.5 });
  const navigator = new HeroNavigator({ map: tinyMap, movement });

  const result = navigator.requestMoveTo({ x: 2, y: 0 });
  assert.equal(result.status, MOVE_STATUS.UNREACHABLE);
  assert.equal(result.path, null);
  assert.equal(movement.isMoving, false);
});

test('cancelar a rota para no centro da próxima célula', () => {
  const { movement, navigator } = createNavigator();
  navigator.requestMoveTo({ x: 3, y: 6 });
  movement.update(0.2);
  const reference = movement.cell;

  assert.equal(navigator.cancel(), true);
  assert.deepEqual(movement.remainingCells, [reference]);
  movement.update(1000);
  assert.equal(movement.isMoving, false);
  assert.deepEqual(movement.position, reference);
  assert.equal(navigator.cancel(), false);
});
