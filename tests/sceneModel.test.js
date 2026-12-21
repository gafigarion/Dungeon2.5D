import test from 'node:test';
import assert from 'node:assert/strict';

import { DUNGEON_ONE } from '../js/config/dungeon1.js';
import { DEPTH_LAYERS } from '../js/config/gridConfig.js';
import { gridToWorld } from '../js/systems/isoMath.js';
import { DungeonMap } from '../js/systems/dungeonMap.js';
import {
  buildPickables,
  buildSceneModel,
  cellDepth,
  describeCell,
  findPickableAt,
  pickableContains,
  resolvePointerTarget,
  sortPickablesByDepth,
  torchAnchor,
  wallTextureFor,
} from '../js/systems/sceneModel.js';

const map = new DungeonMap(DUNGEON_ONE);

test('modelo de cena cobre todos os tiles do mapa com profundidades coerentes', () => {
  const model = buildSceneModel(map);
  const floors = map.tiles.filter((tile) => tile.type === 'floor');
  const walls = map.tiles.filter((tile) => tile.type === 'wall');
  const decals = floors.filter((tile) => tile.decal);

  assert.equal(model.floors.length, floors.length);
  assert.equal(model.walls.length, walls.length);
  assert.equal(model.decals.length, decals.length);
  assert.equal(model.props.length, map.objects.length);
  assert.equal(model.torches.length, map.torches.length);
  assert.equal(model.portals.length, 1);

  for (const floor of model.floors) {
    assert.equal(floor.depth, DEPTH_LAYERS.FLOOR);
    assert.match(floor.texture, /^floor_[0-5]$/);
  }
  for (const decal of model.decals) {
    assert.equal(decal.depth, DEPTH_LAYERS.DECAL);
  }
  for (const wall of model.walls) {
    const center = gridToWorld(wall.tileX, wall.tileY);
    assert.deepEqual({ x: wall.x, y: wall.y }, center);
    assert.equal(wall.depth, cellDepth(wall.tileX, wall.tileY, DEPTH_LAYERS.WALL));
  }

  // Objetos com volume ficam acima do piso e ordenados pela célula mais à frente.
  const table = model.props.find((prop) => prop.type === 'table');
  assert.equal(table.texture, 'prop_table');
  assert.equal(table.depth, cellDepth(11, 8, DEPTH_LAYERS.PROP) + 1);
  assert.equal(table.originX, 64 / 160);
  assert.equal(table.originY, 64 / 112);
});

test('texturas especiais de parede e portal', () => {
  assert.equal(wallTextureFor({ wallFeature: 'gate', wallVariant: 0 }), 'wall_gate');
  assert.equal(wallTextureFor({ wallFeature: 'portal', wallVariant: 2 }), 'wall_portal');
  assert.equal(wallTextureFor({ wallFeature: null, wallVariant: 2 }), 'wall_block_2');

  const model = buildSceneModel(map);
  const gate = model.walls.find((wall) => wall.tileX === 16 && wall.tileY === 5);
  const portal = model.walls.find((wall) => wall.tileX === 3 && wall.tileY === 5);
  assert.equal(gate.texture, 'wall_gate');
  assert.equal(portal.texture, 'wall_portal');
  assert.equal(gate.feature, 'gate');

  const portalGlow = model.portals[0];
  const portalCenter = gridToWorld(3, 5);
  assert.equal(portalGlow.texture, 'fx_portal_glow');
  assert.equal(portalGlow.x, portalCenter.x);
  assert.ok(portalGlow.y < portalCenter.y, 'brilho fica na altura da parede');
});

test('âncora das tochas fica na face esquerda ou direita da parede', () => {
  const left = torchAnchor({ x: 3, y: 12, side: 'left' });
  const right = torchAnchor({ x: 0, y: 2, side: 'right' });
  const leftCenter = gridToWorld(3, 12);
  const rightCenter = gridToWorld(0, 2);

  assert.equal(left.point.x, leftCenter.x - 16);
  assert.equal(right.point.x, rightCenter.x + 16);
  assert.ok(Math.abs(left.point.y - (leftCenter.y - 28.4)) < 1e-9);

  // Glow fica acima da parede; chama fica acima do suporte.
  const model = buildSceneModel(map);
  for (const torch of model.torches) {
    assert.ok(torch.glow.depth < torch.sconce.depth);
    assert.ok(torch.sconce.depth < torch.flame.depth);
    assert.ok(torch.flame.y < torch.sconce.y);
    assert.ok(torch.sconce.depth > cellDepth(torch.tileX, torch.tileY, DEPTH_LAYERS.WALL));
  }
});

test('áreas de clique: paredes e objetos são detectados e ordenados da frente para trás', () => {
  const pickables = sortPickablesByDepth(buildPickables(map));
  for (let i = 1; i < pickables.length; i += 1) {
    assert.ok(pickables[i - 1].depth >= pickables[i].depth);
  }

  const wallCenter = gridToWorld(0, 0);
  const wallHit = findPickableAt(wallCenter.x, wallCenter.y - 50, pickables);
  assert.equal(wallHit.kind, 'wall');
  assert.equal(wallHit.tileX, 0);
  assert.equal(wallHit.tileY, 0);
  assert.equal(wallHit.label, 'Parede de pedra');

  const gateCenter = gridToWorld(16, 5);
  assert.equal(findPickableAt(gateCenter.x, gateCenter.y - 20, pickables).label, 'Grade de ferro');
  const portalCenter = gridToWorld(3, 5);
  assert.equal(findPickableAt(portalCenter.x, portalCenter.y - 20, pickables).label, 'Portal antigo');

  // Barril em (2,14).
  const barrelCenter = gridToWorld(2, 14);
  const barrel = findPickableAt(barrelCenter.x, barrelCenter.y - 12, pickables);
  assert.equal(barrel.kind, 'prop');
  assert.equal(barrel.label, 'Barril');
  assert.equal(barrel.objectId, 'barrel-0');

  // Mesa em (10,8)-(11,8): polígono cobre o tampo.
  const tableAnchor = gridToWorld(10, 8);
  const table = findPickableAt(tableAnchor.x + 20, tableAnchor.y + 5, pickables);
  assert.equal(table.kind, 'prop');
  assert.equal(table.label, 'Mesa');
  assert.equal(pickableContains(table, tableAnchor.x + 600, tableAnchor.y), false);

  // Centro de todo piso livre resolve como piso, mesmo com paredes altas à frente.
  for (const tile of map.tiles) {
    if (!map.isWalkable(tile.x, tile.y)) continue;
    const center = gridToWorld(tile.x, tile.y);
    const target = resolvePointerTarget(map, center.x, center.y, pickables);
    assert.equal(target.kind, 'floor', `piso (${tile.x}, ${tile.y})`);
    assert.deepEqual(target.cell, { x: tile.x, y: tile.y });
  }

  // Paredes e objetos bloqueiam o clique fora da região central de um piso livre.
  const blockedWall = resolvePointerTarget(map, 0, -58, pickables);
  assert.equal(blockedWall.kind, 'blocked');
  assert.equal(blockedWall.label, 'Parede de pedra');

  const tablePoint = gridToWorld(11, 8);
  const blockedTable = resolvePointerTarget(map, tablePoint.x, tablePoint.y - 8, pickables);
  assert.equal(blockedTable.kind, 'blocked');
  assert.equal(blockedTable.label, 'Mesa');

  const outside = resolvePointerTarget(map, 5000, 5000, pickables);
  assert.equal(outside.kind, 'outside');
  assert.equal(outside.label, 'Fora do mapa');
});

test('describeCell informa rótulos de parede, objeto, saída e piso', () => {
  assert.deepEqual(describeCell(map, 0, 0), { label: 'Parede de pedra', walkable: false, inBounds: true });
  assert.deepEqual(describeCell(map, 16, 5), { label: 'Grade de ferro', walkable: false, inBounds: true });
  assert.deepEqual(describeCell(map, 3, 5), { label: 'Portal antigo', walkable: false, inBounds: true });
  assert.deepEqual(describeCell(map, 2, 14), { label: 'Barril', walkable: false, inBounds: true });
  assert.deepEqual(describeCell(map, 10, 8), { label: 'Mesa', walkable: false, inBounds: true });
  assert.deepEqual(describeCell(map, 3, 6), { label: 'Selo da saída', walkable: true, inBounds: true });
  assert.deepEqual(describeCell(map, 4, 15), { label: 'Piso livre', walkable: true, inBounds: true });
  assert.deepEqual(describeCell(map, -1, 0), { label: 'Fora do mapa', walkable: false, inBounds: false });
});
