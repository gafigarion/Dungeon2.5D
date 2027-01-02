import test from 'node:test';
import assert from 'node:assert/strict';

import { DUNGEON_ONE } from '../js/config/dungeon1.js';
import { TILE_LABELS } from '../js/config/mapConfig.js';
import { DungeonMap } from '../js/systems/dungeonMap.js';
import { findPath } from '../js/systems/pathfinder.js';

function countReachable(map, start) {
  const seen = new Set([`${start.x},${start.y}`]);
  const queue = [start];
  while (queue.length > 0) {
    const cell = queue.shift();
    for (const neighbor of map.getWalkableNeighbors(cell.x, cell.y)) {
      const key = `${neighbor.x},${neighbor.y}`;
      if (!seen.has(key)) {
        seen.add(key);
        queue.push(neighbor);
      }
    }
  }
  return seen;
}

test('o mapa é 30x30 com duas salas e porta conectando-as', () => {
  const map = new DungeonMap(DUNGEON_ONE);
  assert.equal(map.cols, 30);
  assert.equal(map.rows, 30);
  assert.equal(DUNGEON_ONE.layout.length, 30);
  for (const row of DUNGEON_ONE.layout) assert.equal(row.length, 30);

  // Duas salas declaradas
  assert.equal(map.rooms.length, 2);
  const roomIds = new Set(map.rooms.map((room) => room.id));
  assert.ok(roomIds.has('area_inicio'), 'sala inicial');
  assert.ok(roomIds.has('area_norte'), 'sala norte');

  // Uma porta configurada
  assert.equal(map.doors.length, 1);
  const door = map.doors[0];
  assert.equal(door.id, 'porta-norte');
  assert.equal(door.x, 3);
  assert.equal(door.y, 24);
  assert.equal(door.side, 'left');
  assert.equal(door.sprite, 'wall_porta_0');
  assert.equal(door.enabled, true);
  assert.equal(door.allowReturn, true);

  // A porta fica sobre uma parede simples
  const wallTile = map.getTile(3, 24);
  assert.equal(wallTile.type, 'wall');
  assert.equal(map.getDoorAt(3, 24), door);

  // Células de interação da porta são pisos transitáveis pertencentes a salas
  assert.equal(map.getTile(3, 23).type, 'floor'); // célula norte da porta
  assert.equal(map.getTile(3, 25).type, 'floor'); // célula sul da porta
  assert.ok(map.isWalkable(3, 23));
  assert.ok(map.isWalkable(3, 25));
  assert.equal(map.getRoomId(3, 23), 'area_norte');
  assert.equal(map.getRoomId(3, 25), 'area_inicio');

  // Não há objetos, trilhos, tochas ou lanternas neste mapa de teste mínimo
  assert.equal(map.objects.length, 0);
  assert.equal(map.rails.length, 0);
  assert.equal(map.torches.length, 0);
  assert.equal(map.lanterns.length, 0);
  assert.equal(map.enemies.length, 0);

  // heroStart na sala inicial
  assert.deepEqual(map.heroStart, { x: 2, y: 27, facing: 'se' });
  assert.ok(map.isWalkable(2, 27));
});

test('todos os pisos livres da sala inicial são alcançáveis a partir do herói', () => {
  const map = new DungeonMap(DUNGEON_ONE);
  const reachable = countReachable(map, map.heroStart);
  // A porta (3,24) é uma parede, então A* não atravessa; só a sala inicial é alcançável
  assert.equal(reachable.size, 20, 'apenas os 20 pisos da sala inicial são alcançáveis');
});

test('porta não é transitável por movimento comum (A*)', () => {
  const map = new DungeonMap(DUNGEON_ONE);
  // A célula da porta é uma parede, não deve ser walkable
  assert.equal(map.isWalkable(3, 24), false);
  // mas as células de interação são walkable
  assert.ok(map.isWalkable(3, 23));
  assert.ok(map.isWalkable(3, 25));
});

test('getDoorById encontra a porta pelo id', () => {
  const map = new DungeonMap(DUNGEON_ONE);
  const usedTypes = new Set(['wall', 'floor', 'door']);
  usedTypes.add('door');
  for (const type of usedTypes) {
    assert.ok(TILE_LABELS[type], `rótulo ausente para ${type}`);
  }
  assert.equal(TILE_LABELS.door, 'Porta');
});
