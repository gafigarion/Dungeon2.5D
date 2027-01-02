import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DOOR_SIDES,
  DOOR_SPRITES,
  getDoorSideSprite,
  doorSideCells,
  isHeroAdjacentToDoor,
  getDoorHeroSide,
  getDoorInteractionResult,
  canTraverseDoor,
  describeDoor,
} from '../js/systems/doors.js';

function makeDoor(overrides = {}) {
  return Object.freeze({
    id: 'porta-teste',
    x: 10,
    y: 10,
    side: 'left',
    sprite: 'wall_porta_0',
    enabled: true,
    allowReturn: true,
    label: 'Porta de teste',
    ...overrides,
  });
}

function makeMap() {
  return {
    inBounds: (x, y) => x >= 0 && x < 30 && y >= 0 && y < 30,
    isWalkable: (x, y) => {
      // Posições de piso: (10,9) e (10,11) são walkable; (10,10) é porta (parede)
      return (x === 10 && y === 9) || (x === 10 && y === 11);
    },
    getTile: (x, y) => {
      if (x === 10 && y === 10) {
        return { type: 'wall', blockedBy: null, wallFeature: null };
      }
      if ((x === 10 && y === 9) || (x === 10 && y === 11)) {
        return { type: 'floor', blockedBy: null, wallFeature: null, walkable: true };
      }
      return null;
    },
  };
}

test('DOOR_SIDES e DOOR_SPRITES estão definidos corretamente', () => {
  assert.equal(DOOR_SIDES.LEFT, 'left');
  assert.equal(DOOR_SIDES.RIGHT, 'right');
  assert.equal(DOOR_SPRITES.left, 'wall_porta_0');
  assert.equal(DOOR_SPRITES.right, 'wall_porta_1');
});

test('getDoorSideSprite retorna sprite correto por lado', () => {
  assert.equal(getDoorSideSprite('left'), 'wall_porta_0');
  assert.equal(getDoorSideSprite('right'), 'wall_porta_1');
  assert.equal(getDoorSideSprite('invalido'), null);
});

test('doorSideCells para side left', () => {
  const { fromCell, toCell } = doorSideCells(10, 10, 'left');
  assert.deepEqual(fromCell, { x: 10, y: 11 }); // abaixo da parede
  assert.deepEqual(toCell, { x: 10, y: 9 }); // acima da parede
});

test('doorSideCells para side right', () => {
  const { fromCell, toCell } = doorSideCells(10, 10, 'right');
  assert.deepEqual(fromCell, { x: 11, y: 10 }); // direita da parede
  assert.deepEqual(toCell, { x: 9, y: 10 }); // esquerda da parede
});

test('isHeroAdjacentToDoor detecta adjacência nas duas células de interação', () => {
  const door = makeDoor({ x: 10, y: 10, side: 'left' });
  // Célula 'from' (abaixo) - lado de origem
  assert.ok(isHeroAdjacentToDoor(10, 11, door));
  // Célula 'to' (acima) - lado de destino
  assert.ok(isHeroAdjacentToDoor(10, 9, door));
  // Não adjacente
  assert.ok(!isHeroAdjacentToDoor(10, 10, door));
  assert.ok(!isHeroAdjacentToDoor(10, 12, door));
});

test('getDoorHeroSide retorna lado correto do herói', () => {
  const door = makeDoor({ x: 10, y: 10, side: 'left' });
  assert.equal(getDoorHeroSide(10, 11, door), 'from'); // origem
  assert.equal(getDoorHeroSide(10, 9, door), 'to'); // destino
  assert.equal(getDoorHeroSide(10, 10, door), 'none');
});

test('getDoorInteractionResult para herói adjacente', () => {
  const door = makeDoor({ x: 10, y: 10, side: 'left', label: 'Porta Teste' });
  const result = getDoorInteractionResult(10, 11, door);
  assert.equal(result.reachable, true);
  assert.equal(result.doorSide, 'from');
  assert.equal(result.label, 'Porta Teste');
});

test('getDoorInteractionResult para herói não adjacente', () => {
  const door = makeDoor({ x: 10, y: 10, side: 'left' });
  const result = getDoorInteractionResult(10, 10, door);
  assert.equal(result.reachable, false);
  assert.equal(result.doorSide, 'none');
});

test('getDoorInteractionResult com porta desabilitada', () => {
  const door = makeDoor({ enabled: false });
  const result = getDoorInteractionResult(10, 11, door);
  assert.equal(result.label, 'Porta de teste (bloqueada)');
});

test('getDoorInteractionResult sem retorno do lado to', () => {
  const door = makeDoor({ allowReturn: false });
  const result = getDoorInteractionResult(10, 9, door); // lado to
  assert.equal(result.label, 'Porta de teste (sem retorno)');
});

test('canTraverseDoor: válido quando adjacente e destino livre', () => {
  const door = makeDoor({ x: 10, y: 10, side: 'left' });
  const map = makeMap();
  const result = canTraverseDoor(door, 10, 11, map);
  assert.equal(result.valid, true);
  assert.equal(result.reason, null);
  assert.deepEqual(result.destination, { x: 10, y: 9 });
  assert.equal(result.fromSide, 'from');
});

test('canTraverseDoor bidirecional: do lado to volta para from quando allowReturn', () => {
  const door = makeDoor({ x: 10, y: 10, side: 'left', allowReturn: true });
  const map = makeMap();
  const result = canTraverseDoor(door, 10, 9, map);
  assert.equal(result.valid, true);
  assert.deepEqual(result.destination, { x: 10, y: 11 });
  assert.equal(result.fromSide, 'to');
});

test('canTraverseDoor: bloqueado quando allowReturn=false e lado to', () => {
  const door = makeDoor({ x: 10, y: 10, side: 'left', allowReturn: false });
  const map = makeMap();
  const result = canTraverseDoor(door, 10, 9, map);
  assert.equal(result.valid, false);
  assert.equal(result.fromSide, 'to');
  assert.ok(result.reason.includes('retorno'));
});

test('canTraverseDoor: porta desabilitada', () => {
  const door = makeDoor({ enabled: false });
  const map = makeMap();
  const result = canTraverseDoor(door, 10, 11, map);
  assert.equal(result.valid, false);
  assert.equal(result.reason, 'A porta está bloqueada.');
});

test('canTraverseDoor: herói não adjacente', () => {
  const door = makeDoor();
  const map = makeMap();
  const result = canTraverseDoor(door, 20, 20, map);
  assert.equal(result.valid, false);
  assert.ok(result.reason.includes('não está ao lado'));
});

test('canTraverseDoor: destino fora do mapa', () => {
  const door = makeDoor({ x: 0, y: 10, side: 'left' });
  const map = makeMap();
  const result = canTraverseDoor(door, 0, 11, map);
  assert.equal(result.valid, false);
  assert.ok(result.reason != null && result.reason.length > 0);
});

test('canTraverseDoor: destino ocupado por parede', () => {
  // Porta em (10,10), lado left: toCell=(10,9). Mas se (10,9) fosse parede...
  // Vamos simular um mapa onde (10,9) não é walkable
  const door = makeDoor({ x: 10, y: 10, side: 'left' });
  const map = {
    inBounds: (x, y) => x >= 0 && x < 30 && y >= 0 && y < 30,
    isWalkable: () => false, // nada é walkable
    getTile: () => ({ type: 'wall', blockedBy: null, wallFeature: null }),
  };
  const result = canTraverseDoor(door, 10, 11, map);
  assert.equal(result.valid, false);
  assert.equal(result.fromSide, 'from');
});

test('canTraverseDoor: destino ocupado por inimigo (bloqueador extra)', () => {
  const door = makeDoor({ x: 10, y: 10, side: 'left' });
  const map = makeMap();
  const result = canTraverseDoor(door, 10, 11, map, (x, y) => x === 10 && y === 9);
  assert.equal(result.valid, false);
  assert.ok(result.reason.includes('inimigo'));
});

test('describeDoor retorna rótulo descritivo', () => {
  const door = makeDoor({ label: 'Porta Especial' });
  assert.equal(describeDoor(door), 'Porta Especial');
  assert.equal(describeDoor(makeDoor({ enabled: false })), 'Porta de teste (bloqueada)');
});

test('canTraverseDoor aceita extraBlockers como função ou objeto', () => {
  const door = makeDoor({ x: 10, y: 10, side: 'left' });
  const map = makeMap();
  // Como função
  let result = canTraverseDoor(door, 10, 11, map, (x, y) => x === 10 && y === 9);
  assert.equal(result.valid, false);
  // Como objeto com isOccupied
  result = canTraverseDoor(door, 10, 11, map, { isOccupied: (x, y) => x === 10 && y === 9 });
  assert.equal(result.valid, false);
  // Sem bloqueador
  result = canTraverseDoor(door, 10, 11, map, null);
  assert.equal(result.valid, true);
});
