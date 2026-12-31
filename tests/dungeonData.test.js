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
  const walkableFloorTiles = map.tiles.filter((tile) => tile.type === 'floor' && tile.walkable);
  const blockedWalkableFloors = walkableFloorTiles.filter((tile) => tile.blockedBy).length;
  assert.equal(walkable, walkableFloorTiles.length - blockedWalkableFloors);
  // A água é piso decorativo não transitável e também ocupa células (duas no mapa atual).
  const waterTiles = map.tiles.filter((tile) => tile.decal === 'cave_water');
  assert.equal(waterTiles.length, 2);
  for (const tile of waterTiles) {
    assert.equal(tile.type, 'floor');
    assert.equal(tile.walkable, false);
    assert.equal(map.isWalkable(tile.x, tile.y), false);
  }
  // Dois objetos do mapa atual ficam sobre células não transitáveis (cogumelos na água).
  const blockedOnWalkableFloors = map.objects.reduce(
    (total, object) =>
      total + object.cells.filter((cell) => map.getTile(cell.x, cell.y).walkable).length,
    0,
  );
  assert.equal(blockedByObjects - blockedOnWalkableFloors, 1);
});

test('todos os pisos livres são alcançáveis a partir do herói', () => {
  const map = new DungeonMap(DUNGEON_ONE);
  const reachable = countReachable(map, map.heroStart);
  const walkable = map.tiles.filter((tile) => map.isWalkable(tile.x, tile.y));
  assert.equal(reachable.size, walkable.length, 'nenhum piso livre deve ficar isolado');
  assert.equal(reachable.size, 270);
  assert.equal(map.objects.length, 24);
  assert.equal(map.rails.length, 8);
  assert.equal(map.torches.length, 18);
  assert.equal(map.lanterns.length, 4);
});

test('objetos do pacote Village Tavern no mapa (barril, mesa e suporte)', () => {
  const map = new DungeonMap(DUNGEON_ONE);

  // O suporte de barris em (3,8) fica ao lado do barril em (2,8).
  assert.equal(map.isWalkable(3, 8), false);
  assert.equal(map.getTile(3, 8).blockedBy, 'keg_rack');

  assert.ok(map.objects.some((object) => object.type === 'barrel'));
  assert.ok(map.objects.some((object) => object.type === 'table'));

  // A mesa atual ocupa uma única célula; há duas no mapa: Salão de Entrada
  // (3,17) e Salão Principal (10,8).
  const tables = map.objects.filter((object) => object.type === 'table');
  assert.deepEqual(
    tables.map((table) => table.cells),
    [[{ x: 3, y: 17 }], [{ x: 10, y: 8 }]],
  );
  // A antiga segunda célula da mesa no Salão Principal ficou livre.
  assert.equal(map.isWalkable(11, 8), true);

  // O banco continua no catálogo e no manifesto, mas não está colocado no mapa
  // atual (as células (2,16) e (3,16) ficaram livres no Salão de Entrada).
  assert.equal(map.objects.some((object) => object.type === 'bench'), false);
  assert.equal(map.isWalkable(2, 16), true);
  assert.equal(map.isWalkable(3, 16), true);
});

test('objetos, trilhos e lanternas do pacote Gridwright no mapa', () => {
  const map = new DungeonMap(DUNGEON_ONE);

  for (const [x, y, type] of [
    [10, 9, 'minecart_gold'],
    [2, 6, 'chest_wood'],
    [19, 12, 'stalagmite_large'],
    [5, 14, 'glowing_mushrooms'],
    [5, 13, 'crystals_violet'],
  ]) {
    assert.equal(map.isWalkable(x, y), false, `(${x}, ${y}) deve ficar bloqueado`);
    assert.equal(map.getTile(x, y).blockedBy, type, `tipo em (${x}, ${y})`);
  }

  // A água virou decalque de piso animado não transitável (símbolo `w`) em
  // (4,14) e (5,14); os cogumelos ficam sobre a célula de água em (5,14).
  for (const [x, y] of [
    [4, 14],
    [5, 14],
  ]) {
    const tile = map.getTile(x, y);
    assert.equal(tile.type, 'floor');
    assert.equal(tile.decal, 'cave_water');
    assert.equal(tile.walkable, false);
    assert.equal(map.isWalkable(x, y), false);
  }
  assert.equal(map.getTile(4, 14).blockedBy, null);
  assert.equal(map.getTile(5, 14).blockedBy, 'glowing_mushrooms');
  // As antigas células da água como objeto voltaram a ser piso comum.
  assert.equal(map.isWalkable(3, 13), true);
  assert.equal(map.isWalkable(4, 13), true);

  // Trilhos não bloqueiam movimento nem alteram o bloqueio das células.
  const railByCell = new Map(map.rails.map((rail) => [`${rail.x},${rail.y}`, rail.joins]));
  assert.equal(railByCell.size, 8);
  assert.equal(railByCell.get('8,9'), 2);
  assert.equal(railByCell.get('9,9'), 10);
  assert.equal(railByCell.get('10,9'), 10);
  assert.equal(railByCell.get('12,9'), 11);
  assert.equal(railByCell.get('13,9'), 8);
  assert.equal(railByCell.get('12,8'), 5);
  assert.equal(railByCell.get('12,7'), 4);
  assert.equal(map.getTile(8, 9).blockedBy, null);
  assert.equal(map.isWalkable(8, 9), true);
  // O carrinho em (10, 9) bloqueia a célula, mas o trilho continua no lugar.
  assert.equal(map.getTile(10, 9).blockedBy, 'minecart_gold');
  assert.equal(map.isWalkable(10, 9), false);

  assert.deepEqual(
    map.lanterns.map((lantern) => ({ x: lantern.x, y: lantern.y, side: lantern.side })),
    [
      { x: 2, y: 12, side: 'left' },
      { x: 7, y: 11, side: 'right' },
      { x: 19, y: 3, side: 'left' },
      { x: 17, y: 11, side: 'left' },
    ],
  );
});

test('pontos-chave do mapa: início, corredores, portal, grade e saída', () => {
  const map = new DungeonMap(DUNGEON_ONE);

  assert.deepEqual(map.heroStart, { x: 4, y: 15, facing: 'se' });
  assert.equal(map.isWalkable(4, 15), true);

  // Corredores que ligam os ambientes.
  for (const [x, y] of [[7, 8], [10, 4], [10, 5], [16, 7], [16, 11], [16, 12]]) {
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

  // Mesa do Salão Principal ocupa apenas a célula (10,8) e a mesa do Salão de
  // Entrada ocupa (3,17); as células vizinhas continuam livres.
  assert.equal(map.isWalkable(10, 8), false);
  assert.equal(map.isWalkable(11, 8), true);
  assert.equal(map.getTile(10, 8).blockedBy, 'table');
  assert.equal(map.getTile(11, 8).blockedBy, null);
  assert.equal(map.isWalkable(3, 17), false);
  assert.equal(map.getTile(3, 17).blockedBy, 'table');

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

test('todas as lanternas do pacote ficam em paredes simples com piso visível', () => {
  const map = new DungeonMap(DUNGEON_ONE);
  assert.equal(map.lanterns.length, 4);
  for (const lantern of map.lanterns) {
    const tile = map.getTile(lantern.x, lantern.y);
    assert.equal(tile.type, 'wall');
    assert.equal(tile.wallFeature, null, 'lanterna não deve ficar sobre portal ou grade');
    const neighbor = lantern.side === 'left'
      ? map.getTile(lantern.x, lantern.y + 1)
      : map.getTile(lantern.x + 1, lantern.y);
    assert.ok(neighbor && neighbor.type === 'floor', `face de lanterna (${lantern.x}, ${lantern.y}, ${lantern.side})`);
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
  usedTypes.add(map.getTile(4, 14).decal);
  for (const type of usedTypes) {
    assert.ok(TILE_LABELS[type], `rótulo ausente para ${type}`);
  }
});

test('inimigos da Cripta: seis tipos em pisos livres com patrulhas alcançáveis', () => {
  const map = new DungeonMap(DUNGEON_ONE);
  assert.equal(map.enemies.length, 6);

  const byType = new Map(map.enemies.map((enemy) => [enemy.type, enemy]));
  assert.deepEqual(
    [...byType.keys()],
    [
      'skeleton',
      'goblin_scout',
      'corrupted_forest_wolf',
      'wandering_zombie',
      'skeleton_guard',
      'stonehide_ogre',
    ],
  );

  const [skeleton] = map.enemies;
  assert.equal(skeleton.id, 'skeleton-0');
  assert.equal(skeleton.type, 'skeleton');
  assert.equal(skeleton.x, 20);
  assert.equal(skeleton.y, 14);
  assert.equal(skeleton.facing, 'nw');
  assert.equal(skeleton.definition.stats.maxHp, 35);

  const expectedStats = {
    skeleton: { maxHp: 35, atk: 23, def: 8, eva: 5, acc: 15, crit: 2, int: 0, mdef: 0 },
    goblin_scout: { maxHp: 35, atk: 8, def: 2, eva: 15, acc: 12, crit: 8 },
    corrupted_forest_wolf: { maxHp: 50, atk: 12, def: 2, eva: 20, acc: 15, crit: 10 },
    wandering_zombie: { maxHp: 80, atk: 11, def: 4, eva: 0, acc: 6, crit: 1 },
    skeleton_guard: { maxHp: 75, atk: 12, def: 5, eva: 5, acc: 12, crit: 4 },
    stonehide_ogre: { maxHp: 110, atk: 15, def: 6, eva: 0, acc: 8, crit: 6 },
  };

  const starts = new Set();
  map.enemies.forEach((enemy, index) => {
    assert.equal(enemy.id, `${enemy.type}-${index}`);
    assert.deepEqual(enemy.definition.stats, expectedStats[enemy.type]);
    assert.equal(map.isWalkable(enemy.x, enemy.y), true, `início de ${enemy.id}`);
    assert.notDeepEqual({ x: enemy.x, y: enemy.y }, map.heroStart);
    const startKey = `${enemy.x},${enemy.y}`;
    assert.equal(starts.has(startKey), false, `inimigos sobrepostos em ${startKey}`);
    starts.add(startKey);
    assert.equal(enemy.patrol.length >= 2, true, `patrulha de ${enemy.id}`);

    for (const point of enemy.patrol) {
      assert.equal(map.isWalkable(point.x, point.y), true, `waypoint (${point.x}, ${point.y})`);
      const path = findPath(map, { x: enemy.x, y: enemy.y }, point);
      assert.ok(path, `rota até o waypoint (${point.x}, ${point.y})`);
    }
  });

  // A célula inicial do esqueleto continua sendo piso livre no mapa estático;
  // o bloqueio dinâmico fica a cargo do navegador/IA.
  assert.equal(map.isWalkable(20, 14), true);
  assert.equal(byType.get('goblin_scout').x, 9);
  assert.equal(byType.get('goblin_scout').y, 2);
  assert.equal(byType.get('stonehide_ogre').x, 20);
  assert.equal(byType.get('stonehide_ogre').y, 4);
});
