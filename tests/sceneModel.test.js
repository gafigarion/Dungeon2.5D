import test from 'node:test';
import assert from 'node:assert/strict';

import { DUNGEON_ONE } from '../js/config/dungeon1.js';
import { DEPTH_LAYERS } from '../js/config/gridConfig.js';
import { TILE_LABELS } from '../js/config/mapConfig.js';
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
  // Portas são excluídas das paredes (têm seu próprio sprite)
  assert.equal(model.walls.length, walls.length - map.doors.length);
  assert.equal(model.decals.length, decals.length);
  assert.equal(model.props.length, map.objects.length);
  assert.equal(model.rails.length, map.rails.length);
  assert.equal(model.torches.length, map.torches.length);
  assert.equal(model.lanterns.length, map.lanterns.length);
  assert.equal(model.portals.length, 0);
  assert.equal(model.doors.length, map.doors.length);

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

  // Portas têm sprite próprio e profundidade de parede
  for (const door of model.doors) {
    const center = gridToWorld(door.tileX, door.tileY);
    assert.deepEqual({ x: door.x, y: door.y }, center);
    assert.equal(door.depth, cellDepth(door.tileX, door.tileY, DEPTH_LAYERS.WALL));
    assert.ok(door.texture.startsWith('wall_porta'));
  }
});

test('buildPickables inclui portas com kind door e polígono de parede', () => {
  const pickables = buildPickables(map);
  const doorPickables = pickables.filter((p) => p.kind === 'door');
  assert.equal(doorPickables.length, map.doors.length);

  const doorPickable = doorPickables[0];
  assert.equal(doorPickable.doorId, 'porta-norte');
  assert.equal(doorPickable.tileX, 3);
  assert.equal(doorPickable.tileY, 24);
  assert.equal(doorPickable.label, 'Porta da Câmara Norte');
  assert.equal(doorPickable.shape.type, 'polygon');
});

test('resolvePointerTarget retorna doorId para clique em porta', () => {
  const pickables = sortPickablesByDepth(buildPickables(map));
  const door = map.getDoorAt(3, 24);
  assert.ok(door, 'porta deve existir em (3,24)');

  // Clica na metade esquerda/superior da silhueta da porta: o centro exato da
  // célula é coberto pela parede vizinha mais à frente (regra de profundidade).
  const center = gridToWorld(3, 24);
  const result = resolvePointerTarget(
    map,
    center.x - 12,
    center.y - 30,
    pickables,
  );
  assert.equal(result.kind, 'blocked');
  assert.equal(result.doorId, 'porta-norte');
  assert.equal(result.cell.x, 3);
  assert.equal(result.cell.y, 24);
  assert.equal(result.label, 'Porta da Câmara Norte');
});

test('describeCell retorna rótulo de porta para célula com porta', () => {
  const info = describeCell(map, 3, 24);
  assert.equal(info.label, 'Porta da Câmara Norte');
  assert.equal(info.walkable, false);
  assert.equal(info.inBounds, true);
});

test('pickableContains detecta ponto dentro do polígono', () => {
  const center = gridToWorld(3, 24);
  const pickable = {
    kind: 'door',
    doorId: 'porta-norte',
    tileX: 3,
    tileY: 24,
    label: 'Porta',
    depth: 0,
    shape: {
      type: 'polygon',
      points: [
        { x: center.x + 0, y: center.y - 72 },
        { x: center.x + 32, y: center.y - 56 },
        { x: center.x + 32, y: center.y + 1 },
        { x: center.x + 0, y: center.y + 16 },
        { x: center.x - 32, y: center.y + 1 },
        { x: center.x - 32, y: center.y - 56 },
      ],
    },
  };
  // Centro da célula está dentro do polígono
  assert.ok(pickableContains(pickable, center.x, center.y));
  // Ponto longe está fora
  assert.ok(!pickableContains(pickable, center.x + 100, center.y + 100));
});

test('sortPickablesByDepth ordena da frente para trás', () => {
  const pickables = buildPickables(map);
  const sorted = sortPickablesByDepth(pickables);
  for (let i = 1; i < sorted.length; i += 1) {
    assert.ok(sorted[i - 1].depth >= sorted[i].depth);
  }
});

test('rotulo porta existe em TILE_LABELS', () => {
  assert.equal(TILE_LABELS.door, 'Porta');
});
