import test from 'node:test';
import assert from 'node:assert/strict';

import { DUNGEON_ONE } from '../js/config/dungeon1.js';
import { DEPTH_LAYERS } from '../js/config/gridConfig.js';
import { gridToWorld } from '../js/systems/isoMath.js';
import { DungeonMap } from '../js/systems/dungeonMap.js';
import {
  buildEnemyPickable,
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
import { ENEMY_TYPES } from '../js/config/enemyConfig.js';
import {
  CELL_VISIBILITY,
  RoomVision,
  UNSEEN_LABEL,
  applyVisibilityToTarget,
} from '../js/systems/roomVisibility.js';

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
  assert.equal(model.rails.length, map.rails.length);
  assert.equal(model.torches.length, map.torches.length);
  assert.equal(model.lanterns.length, map.lanterns.length);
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
  const tables = model.props.filter((prop) => prop.type === 'table');
  assert.equal(tables.length, 2);
  const entryTable = tables.find((prop) => prop.tileX === 3 && prop.tileY === 17);
  const hallTable = tables.find((prop) => prop.tileX === 10 && prop.tileY === 8);
  assert.equal(entryTable.texture, 'prop_table');
  assert.equal(entryTable.depth, cellDepth(3, 17, DEPTH_LAYERS.PROP) + 1);
  assert.equal(entryTable.scale, 0.5);
  assert.equal(entryTable.originX, 40 / 112);
  assert.equal(entryTable.originY, 59 / 95);
  assert.equal(hallTable.texture, 'prop_table');
  assert.equal(hallTable.depth, cellDepth(10, 8, DEPTH_LAYERS.PROP) + 1);
  assert.equal(hallTable.scale, 0.5);

  // O banco continua no catálogo/manifesto, mas não está colocado no mapa atual.
  const bench = model.props.find((prop) => prop.type === 'bench');
  assert.equal(bench, undefined);

  const kegRack = model.props.find((prop) => prop.type === 'keg_rack');
  assert.equal(kegRack.texture, 'prop_keg_rack');
  assert.equal(kegRack.originX, 0.5);
  assert.equal(kegRack.originY, 54 / 59);
});

test('trilhos, lanternas e props animados do pacote Gridwright', () => {
  const model = buildSceneModel(map);

  const railEnd = model.rails.find((rail) => rail.tileX === 8 && rail.tileY === 9);
  assert.equal(railEnd.joins, 2);
  assert.equal(railEnd.texture, 'prop_rail_02');
  assert.equal(railEnd.originX, 0.5);
  assert.equal(railEnd.originY, 0);
  assert.equal(railEnd.depth, DEPTH_LAYERS.FLOOR_OVERLAY);

  const railStraight = model.rails.find((rail) => rail.tileX === 9 && rail.tileY === 9);
  assert.equal(railStraight.joins, 10);
  assert.equal(railStraight.texture, 'prop_rail_10');
  assert.equal(railStraight.originY, 0.5);

  const railJunction = model.rails.find((rail) => rail.tileX === 12 && rail.tileY === 9);
  assert.equal(railJunction.joins, 11);
  assert.equal(railJunction.texture, 'prop_rail_11');
  assert.equal(railJunction.originY, 0.5);

  // A água é decalque de piso animado (sprite `decal_cave_water` tocando
  // `decal_cave_water_flow`), presente nas duas células `w` do mapa.
  const waterDecals = model.decals.filter((decal) => decal.texture === 'decal_cave_water');
  assert.equal(waterDecals.length, 2);
  const water = waterDecals.find((decal) => decal.tileX === 4 && decal.tileY === 14);
  assert.ok(water);
  assert.equal(water.depth, DEPTH_LAYERS.DECAL);
  assert.equal(model.props.some((prop) => prop.type === 'cave_water'), false);

  const leftLantern = model.lanterns.find((lantern) => lantern.tileX === 2 && lantern.tileY === 12);
  const leftCenter = gridToWorld(2, 12);
  assert.equal(leftLantern.side, 'left');
  assert.equal(leftLantern.flipX, true);
  assert.equal(leftLantern.x, leftCenter.x);
  assert.equal(leftLantern.y, leftCenter.y + 12);
  assert.equal(leftLantern.texture, 'prop_lantern');
  assert.equal(leftLantern.animation, 'prop_lantern_burn');
  assert.equal(leftLantern.depth, cellDepth(2, 12, DEPTH_LAYERS.LANTERN));

  const rightLantern = model.lanterns.find((lantern) => lantern.tileX === 7 && lantern.tileY === 11);
  assert.equal(rightLantern.side, 'right');
  assert.equal(rightLantern.flipX, false);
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
  // A parede vizinha (4,5) cobre a metade direita do portal; mira na parte
  // esquerda visível do portal para não testar o encontro exato das silhuetas.
  assert.equal(findPickableAt(portalCenter.x - 8, portalCenter.y - 20, pickables).label, 'Portal antigo');

  // Barril em (2,13).
  const barrelCenter = gridToWorld(2, 13);
  const barrel = findPickableAt(barrelCenter.x, barrelCenter.y - 12, pickables);
  assert.equal(barrel.kind, 'prop');
  assert.equal(barrel.label, 'Barril');
  assert.equal(barrel.objectId, 'barrel-0');

  // Mesa em (10,8): a silhueta poligonal cobre o tampo e não captura o piso ao lado.
  const tableAnchor = gridToWorld(10, 8);
  const table = findPickableAt(tableAnchor.x + 20, tableAnchor.y + 5, pickables);
  assert.equal(table.kind, 'prop');
  assert.equal(table.label, 'Mesa');
  assert.equal(pickableContains(table, tableAnchor.x + 600, tableAnchor.y), false);

  // Pisos visíveis resolvem como piso no próprio centro.
  for (const [x, y] of [[4, 15], [5, 16], [1, 18]]) {
    const center = gridToWorld(x, y);
    const target = resolvePointerTarget(map, center.x, center.y, pickables);
    assert.equal(target.kind, 'floor', `piso visível (${x}, ${y})`);
    assert.deepEqual(target.cell, { x, y });
    assert.equal(target.label, 'Piso livre');
  }

  // Pisos totalmente cobertos pela projeção de paredes à frente não têm um
  // centro privilegiado: o clique aponta para o elemento visível (paredes).
  for (const [x, y] of [[11, 4], [6, 9], [15, 7]]) {
    const center = gridToWorld(x, y);
    const target = resolvePointerTarget(map, center.x, center.y, pickables);
    assert.equal(target.kind, 'blocked', `piso coberto (${x}, ${y})`);
    assert.equal(target.pickable?.kind, 'wall');
    assert.equal(target.label, 'Parede de pedra');
  }

  // Em qualquer ponto de um piso livre, o alvo de piso é sempre a célula sob
  // o ponteiro (nunca uma célula vizinha); o resto é capturado por um pickable.
  for (const tile of map.tiles) {
    if (!map.isWalkable(tile.x, tile.y)) continue;
    const center = gridToWorld(tile.x, tile.y);
    for (const [dx, dy] of [[0, 0], [20, 0], [-20, 0], [0, 10], [0, -10]]) {
      const target = resolvePointerTarget(map, center.x + dx, center.y + dy, pickables);
      if (target.kind === 'floor') {
        assert.deepEqual(target.cell, { x: tile.x, y: tile.y }, `piso (${tile.x}, ${tile.y}) em ${dx},${dy}`);
      } else {
        assert.equal(target.kind, 'blocked', `piso (${tile.x}, ${tile.y}) em ${dx},${dy}`);
        assert.ok(target.pickable, `bloqueado sem pickable em (${tile.x}, ${tile.y})`);
      }
    }
  }

  // Paredes e objetos bloqueiam o clique sobre a própria silhueta.
  const blockedWall = resolvePointerTarget(map, 0, -58, pickables);
  assert.equal(blockedWall.kind, 'blocked');
  assert.equal(blockedWall.label, 'Parede de pedra');

  const tablePoint = gridToWorld(10, 8);
  const blockedTable = resolvePointerTarget(map, tablePoint.x, tablePoint.y - 8, pickables);
  assert.equal(blockedTable.kind, 'blocked');
  assert.equal(blockedTable.label, 'Mesa');

  const outside = resolvePointerTarget(map, 5000, 5000, pickables);
  assert.equal(outside.kind, 'outside');
  assert.equal(outside.label, 'Fora do mapa');

  const outsideNegative = resolvePointerTarget(map, -5000, -5000, pickables);
  assert.equal(outsideNegative.kind, 'outside');
  assert.equal(outsideNegative.label, 'Fora do mapa');
});

test('piso livre visível vence mesmo ao lado de parede, barril e mesa', () => {
  const pickables = sortPickablesByDepth(buildPickables(map));

  // Piso (1,2) parcialmente coberto pela parede (3,4): a parte visível no
  // canto superior continua sendo piso; o restante aponta para a parede.
  const nearWall = gridToWorld(1, 2);
  const visibleCorner = resolvePointerTarget(map, nearWall.x + 8, nearWall.y - 6, pickables);
  assert.equal(visibleCorner.kind, 'floor');
  assert.deepEqual(visibleCorner.cell, { x: 1, y: 2 });
  const coveredWall = resolvePointerTarget(map, nearWall.x, nearWall.y, pickables);
  assert.equal(coveredWall.kind, 'blocked');
  assert.equal(coveredWall.label, 'Parede de pedra');

  // Piso (1,1) visível ao lado da parede (0,1) não é roubado por ela.
  const nearWallCorner = gridToWorld(1, 1);
  const besideWall = resolvePointerTarget(map, nearWallCorner.x, nearWallCorner.y, pickables);
  assert.equal(besideWall.kind, 'floor');
  assert.deepEqual(besideWall.cell, { x: 1, y: 1 });

  // Barril em (2,13): sobre ele é barril; o piso vizinho (1,13) continua piso.
  const barrelCenter = gridToWorld(2, 13);
  const onBarrel = resolvePointerTarget(map, barrelCenter.x - 8, barrelCenter.y - 20, pickables);
  assert.equal(onBarrel.kind, 'blocked');
  assert.equal(onBarrel.label, 'Barril');
  const besideBarrel = resolvePointerTarget(map, barrelCenter.x - 16, barrelCenter.y - 20, pickables);
  assert.equal(besideBarrel.kind, 'floor');
  assert.deepEqual(besideBarrel.cell, { x: 1, y: 13 });

  // Mesa em (10,8): o tampo captura o clique; o piso imediatamente à esquerda
  // (9,8), fora da silhueta, não é capturado pela mesa.
  const tableAnchor = gridToWorld(10, 8);
  const onTable = resolvePointerTarget(map, tableAnchor.x + 20, tableAnchor.y + 5, pickables);
  assert.equal(onTable.kind, 'blocked');
  assert.equal(onTable.label, 'Mesa');
  assert.deepEqual(onTable.cell, { x: 10, y: 8 });
  const besideTable = resolvePointerTarget(map, tableAnchor.x - 25, tableAnchor.y - 11, pickables);
  assert.equal(besideTable.kind, 'floor');
  assert.deepEqual(besideTable.cell, { x: 9, y: 8 });
});

test('parede translúcida por oclusão deixa o clique atravessar até o piso visível', () => {
  const pickables = sortPickablesByDepth(buildPickables(map));
  const center = gridToWorld(1, 1);
  const px = center.x - 8;
  const py = center.y - 12;

  const blocked = resolvePointerTarget(map, px, py, pickables);
  assert.equal(blocked.kind, 'blocked');
  assert.equal(blocked.pickable.kind, 'wall');
  assert.equal(blocked.pickable.tileX, 0);
  assert.equal(blocked.pickable.tileY, 1);

  const through = resolvePointerTarget(map, px, py, pickables, [], {
    translucentWalls: new Set(['0,1']),
  });
  assert.equal(through.kind, 'floor');
  assert.deepEqual(through.cell, { x: 1, y: 1 });

  // Uma parede não marcada como translúcida continua bloqueando.
  assert.equal(findPickableAt(px, py, pickables).kind, 'wall');
  assert.equal(findPickableAt(px, py, pickables, { translucentWalls: new Set(['9,9']) }).kind, 'wall');
});

test('alvo resolvido em célula não revelada permanece oculto pela neblina', () => {
  const pickables = sortPickablesByDepth(buildPickables(map));
  const vision = new RoomVision(map);
  vision.update({ x: 4, y: 15 });

  const visibleFloor = gridToWorld(4, 15);
  const revealed = applyVisibilityToTarget(
    resolvePointerTarget(map, visibleFloor.x, visibleFloor.y, pickables),
    vision,
  );
  assert.equal(revealed.kind, 'floor');
  assert.equal(revealed.hidden, false);
  assert.equal(revealed.visibility, CELL_VISIBILITY.VISIBLE);

  const unseenFloor = gridToWorld(1, 1);
  const hiddenFloor = applyVisibilityToTarget(
    resolvePointerTarget(map, unseenFloor.x, unseenFloor.y, pickables),
    vision,
  );
  assert.equal(hiddenFloor.kind, 'floor');
  assert.equal(hiddenFloor.hidden, true);
  assert.equal(hiddenFloor.visibility, CELL_VISIBILITY.UNSEEN);
  assert.equal(hiddenFloor.label, UNSEEN_LABEL);

  const unseenEnemy = {
    kind: 'enemy',
    cell: { x: 1, y: 1 },
    label: 'Esqueleto',
    enemyId: 'skeleton-0',
  };
  const hiddenEnemy = applyVisibilityToTarget(unseenEnemy, vision);
  assert.equal(hiddenEnemy.hidden, true);
  assert.equal(hiddenEnemy.label, UNSEEN_LABEL);
});

test('describeCell informa rótulos de parede, objeto, saída e piso', () => {
  assert.deepEqual(describeCell(map, 0, 0), { label: 'Parede de pedra', walkable: false, inBounds: true });
  assert.deepEqual(describeCell(map, 16, 5), { label: 'Grade de ferro', walkable: false, inBounds: true });
  assert.deepEqual(describeCell(map, 3, 5), { label: 'Portal antigo', walkable: false, inBounds: true });
  assert.deepEqual(describeCell(map, 2, 13), { label: 'Barril', walkable: false, inBounds: true });
  assert.deepEqual(describeCell(map, 10, 8), { label: 'Mesa', walkable: false, inBounds: true });
  assert.deepEqual(describeCell(map, 3, 6), { label: 'Selo da saída', walkable: true, inBounds: true });
  assert.deepEqual(describeCell(map, 4, 15), { label: 'Piso livre', walkable: true, inBounds: true });
  // Água é piso decorativo não transitável; cogumelos sobre a água rotulam o objeto.
  assert.deepEqual(describeCell(map, 4, 14), { label: 'Água da caverna', walkable: false, inBounds: true });
  assert.deepEqual(describeCell(map, 5, 14), { label: 'Cogumelos brilhantes', walkable: false, inBounds: true });
  assert.deepEqual(describeCell(map, -1, 0), { label: 'Fora do mapa', walkable: false, inBounds: false });
});

test('inimigo vivo tem prioridade de clique sobre o piso e áreas de parede', () => {
  const pickables = sortPickablesByDepth(buildPickables(map));
  const skeleton = ENEMY_TYPES.skeleton;
  const cell = { x: 20, y: 14 };
  const center = gridToWorld(cell.x, cell.y);
  const enemyPick = buildEnemyPickable({
    enemyId: 'skeleton-0',
    label: 'Esqueleto — 60/60 PV',
    worldX: center.x,
    worldY: center.y,
    cellX: cell.x,
    cellY: cell.y,
    depth: cellDepth(cell.x, cell.y, DEPTH_LAYERS.ENEMY),
    pick: skeleton.pick,
  });

  assert.equal(enemyPick.kind, 'enemy');
  assert.equal(enemyPick.enemyId, 'skeleton-0');
  assert.equal(enemyPick.depth, cellDepth(cell.x, cell.y, DEPTH_LAYERS.ENEMY));
  assert.equal(pickableContains(enemyPick, center.x, center.y), true);
  assert.equal(pickableContains(enemyPick, center.x + skeleton.pick.halfWidth + 1, center.y), false);
  assert.equal(pickableContains(enemyPick, center.x, center.y - skeleton.pick.top - 1), false);

  // Parte visível do piso (20,14), à esquerda do pilar em (21,15): sem
  // inimigos é piso; com o inimigo vivo em cima, vira alvo de ataque.
  const floorX = center.x;
  const floorY = center.y - 12;
  const floorTarget = resolvePointerTarget(map, floorX, floorY, pickables);
  assert.equal(floorTarget.kind, 'floor');
  assert.deepEqual(floorTarget.cell, cell);
  const enemyTarget = resolvePointerTarget(map, floorX, floorY, pickables, [enemyPick]);
  assert.equal(enemyTarget.kind, 'enemy');
  assert.equal(enemyTarget.enemyId, 'skeleton-0');
  assert.deepEqual(enemyTarget.cell, cell);
  assert.equal(enemyTarget.label, 'Esqueleto — 60/60 PV');
  assert.equal(enemyTarget.pickable, enemyPick);

  // O inimigo também vence quando o ponteiro está sobre o pilar em frente à
  // célula dele, pois o sprite do inimigo está visível à frente do pilar.
  const overPillar = resolvePointerTarget(map, center.x, center.y, pickables, [enemyPick]);
  assert.equal(overPillar.kind, 'enemy');
  assert.equal(overPillar.enemyId, 'skeleton-0');

  // Clicar fora da caixa do inimigo volta a resolver o cenário normalmente.
  const beside = resolvePointerTarget(map, center.x + 22, center.y, pickables, [enemyPick]);
  assert.notEqual(beside.kind, 'enemy');
  assert.equal(pickableContains(enemyPick, center.x + 22, center.y), false);

  // A caixa acompanha a posição interpolada do sprite.
  const movedWorld = { x: center.x + 16, y: center.y + 8 };
  const movingPick = buildEnemyPickable({
    enemyId: 'skeleton-0',
    label: 'Esqueleto — 48/60 PV',
    worldX: movedWorld.x,
    worldY: movedWorld.y,
    cellX: cell.x + 1,
    cellY: cell.y,
    depth: cellDepth(cell.x + 1, cell.y, DEPTH_LAYERS.ENEMY),
    pick: skeleton.pick,
  });
  const movedTarget = resolvePointerTarget(map, movedWorld.x, movedWorld.y, pickables, [movingPick]);
  assert.equal(movedTarget.kind, 'enemy');
  assert.deepEqual(movedTarget.cell, { x: 21, y: 14 });
  assert.equal(findPickableAt(movedWorld.x, movedWorld.y, [movingPick]), movingPick);
});
