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

test('a Cripta do Portal é um mapa 25x19 válido', () => {
  const map = new DungeonMap(DUNGEON_ONE);
  assert.equal(map.cols, 25);
  assert.equal(map.rows, 19);
  assert.equal(DUNGEON_ONE.layout.length, 19);
  for (const row of DUNGEON_ONE.layout) assert.equal(row.length, 25);

  const floorCount = map.tiles.filter((tile) => tile.type === 'floor').length;
  const wallCount = map.tiles.filter((tile) => tile.type === 'wall').length;
  assert.equal(floorCount + wallCount, 25 * 19);

  const blockedByObjects = map.objects.reduce((total, object) => total + object.cells.length, 0);
  const walkable = map.tiles.filter((tile) => map.isWalkable(tile.x, tile.y)).length;
  assert.equal(walkable, floorCount - blockedByObjects);
});

test('todos os pisos livres são alcançáveis a partir do herói', () => {
  const map = new DungeonMap(DUNGEON_ONE);
  const reachable = countReachable(map, map.heroStart);
  const walkable = map.tiles.filter((tile) => map.isWalkable(tile.x, tile.y));
  assert.equal(reachable.size, walkable.length, 'nenhum piso livre deve ficar isolado');
  assert.equal(reachable.size, 134);
  assert.equal(map.objects.length, 17);
  assert.equal(map.torches.length, 18);
});

test('pontos-chave do mapa: início, corredores, portal, grade e saída', () => {
  const map = new DungeonMap(DUNGEON_ONE);

  assert.deepEqual(map.heroStart, { x: 4, y: 15, facing: 'se' });
  assert.equal(map.isWalkable(4, 15), true);

  // Corredores que ligam os ambientes.
  for (const [x, y] of [[8, 12], [8, 13], [7, 8], [16, 7], [16, 11], [16, 12]]) {
    assert.equal(map.isWalkable(x, y), true, `corredor (${x}, ${y})`);
  }

  // Portal na Câmara do Portal, com o selo de saída à sua frente.
  const portal = map.getTile(3, 5);
  assert.equal(portal.type, 'wall');
  assert.equal(portal.wallFeature, 'portal');
  assert.deepEqual(map.exit, { x: 3, y: 6 });
  assert.equal(map.getTile(3, 6).isExit, true);
  assert.equal(map.isWalkable(3, 6), true);

  // Grade de ferro na Sala da Grade.
  const gate = map.getTile(16, 5);
  assert.equal(gate.type, 'wall');
  assert.equal(gate.wallFeature, 'gate');
  assert.equal(map.isWalkable(17, 5), true);

  // Mesa comprida no Salão Principal ocupa duas células.
  assert.equal(map.isWalkable(10, 8), false);
  assert.equal(map.isWalkable(11, 8), false);
  assert.equal(map.getTile(10, 8).blockedBy, 'table');
  assert.equal(map.getTile(11, 8).blockedBy, 'table');

  // Objetos bloqueiam, mas o piso ao redor continua livre.
  assert.equal(map.isWalkable(15, 9), false, 'barril');
  assert.equal(map.isWalkable(14, 9), true);
});

test('todas as tochas estão em paredes simples e apontam para um piso visível', () => {
  const map = new DungeonMap(DUNGEON_ONE);
  for (const torch of map.torches) {
    const tile = map.getTile(torch.x, torch.y);
    assert.equal(tile.type, 'wall');
    assert.equal(tile.wallFeature, null, 'tocha não deve ficar sobre portal ou grade');
    const neighbor = torch.side === 'left'
      ? map.getTile(torch.x, torch.y + 1)
      : map.getTile(torch.x + 1, torch.y);
    assert.ok(neighbor && neighbor.type === 'floor', `face de tocha (${torch.x}, ${torch.y}, ${torch.side})`);
  }
});

test('existe rota A* do início até o selo de saída', () => {
  const map = new DungeonMap(DUNGEON_ONE);
  const path = findPath(map, map.heroStart, map.exit);
  assert.ok(path);
  assert.deepEqual(path[0], { x: 4, y: 15 });
  assert.deepEqual(path.at(-1), { x: 3, y: 6 });
  assert.ok(path.every((cell) => map.isWalkable(cell.x, cell.y)));
});

test('rótulos de interface cobrem os tipos usados no mapa', () => {
  const map = new DungeonMap(DUNGEON_ONE);
  const usedTypes = new Set(map.objects.map((object) => object.type));
  usedTypes.add('wall');
  usedTypes.add('gate');
  usedTypes.add('portal');
  usedTypes.add('floor');
  usedTypes.add('exit');
  for (const type of usedTypes) {
    assert.ok(TILE_LABELS[type], `rótulo ausente para ${type}`);
  }
});

test('inimigos da Cripta: esqueleto na Cripta com patrulha alcançável', () => {
  const map = new DungeonMap(DUNGEON_ONE);
  assert.equal(map.enemies.length, 1);
  const [enemy] = map.enemies;
  assert.equal(enemy.id, 'skeleton-0');
  assert.equal(enemy.type, 'skeleton');
  assert.equal(enemy.x, 20);
  assert.equal(enemy.y, 14);
  assert.equal(enemy.facing, 'nw');
  assert.equal(map.isWalkable(enemy.x, enemy.y), true);
  assert.notDeepEqual({ x: enemy.x, y: enemy.y }, map.heroStart);
  assert.equal(enemy.patrol.length >= 2, true);

  for (const point of enemy.patrol) {
    assert.equal(map.isWalkable(point.x, point.y), true, `waypoint (${point.x}, ${point.y})`);
    const path = findPath(map, { x: enemy.x, y: enemy.y }, point);
    assert.ok(path, `rota até o waypoint (${point.x}, ${point.y})`);
  }

  // A célula inicial do esqueleto continua sendo piso livre no mapa estático;
  // o bloqueio dinâmico fica a cargo do navegador/IA.
  assert.equal(map.isWalkable(20, 14), true);
  assert.equal(map.enemies[0].definition.stats.maxHp, 60);
});
