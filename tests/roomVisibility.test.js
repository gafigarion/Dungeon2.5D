import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CELL_VISIBILITY,
  RoomVision,
  applyVisibilityToTarget,
  computeRoomVisibility,
  blocksSight,
  hasSightLine,
  UNSEEN_LABEL,
} from '../js/systems/roomVisibility.js';
import { DungeonMap, cellKey } from '../js/systems/dungeonMap.js';
import { DUNGEON_ONE } from '../js/config/dungeon1.js';

/**
 * Constrói um DungeonMap pequeno com uma sala retangular sem paredes internas.
 *
 * Layout (cols x rows = 9 x 7):
 *   #########
 *   #.......#
 *   #.......#
 *   #.......#
 *   #.......#
 *   #.......#
 *   #########
 *
 * Todas as células de piso estão dentro da sala "teste". Objetos podem ser
 * adicionados via `overrides.objects` para criar obstáculos que bloqueiam
 * a visão (ex.: { type: 'barrel', x: 4, y: 3 }).
 */
function makeMap(overrides = {}) {
  const layout = [
    '#########',
    '#.......#',
    '#.......#',
    '#.......#',
    '#.......#',
    '#.......#',
    '#########',
  ];
  return new DungeonMap({
    id: 'teste',
    name: 'Mapa de Teste',
    cols: 9,
    rows: 7,
    heroStart: { x: 1, y: 3, facing: 'se' },
    layout: Object.freeze(layout),
    objects: [],
    torches: [],
    lanterns: [],
    enemies: [],
    rooms: Object.freeze([
      Object.freeze({
        id: 'teste',
        name: 'Sala de Teste',
        rects: Object.freeze([
          Object.freeze({ x: 1, y: 1, w: 7, h: 5 }),
        ]),
      }),
    ]),
    ...overrides,
  });
}

test('CELL_VISIBILITY tem os três estados esperados', () => {
  assert.equal(CELL_VISIBILITY.UNSEEN, 'unseen');
  assert.equal(CELL_VISIBILITY.EXPLORED, 'explored');
  assert.equal(CELL_VISIBILITY.VISIBLE, 'visible');
});

test('UNSEEN_LABEL é um rótulo neutro em português', () => {
  assert.equal(UNSEEN_LABEL, 'Escuridão');
  assert.ok(typeof UNSEEN_LABEL === 'string' && UNSEEN_LABEL.length > 0);
});

test('blocksSight: parede bloqueia, piso livre não, água não, objeto bloqueia', () => {
  const map = makeMap();
  const wall = map.getTile(0, 1); // parede da borda esquerda
  assert.equal(blocksSight(wall), true);

  const floor = map.getTile(2, 2); // piso livre
  assert.equal(blocksSight(floor), false);

  const nullTile = null;
  assert.equal(blocksSight(nullTile), true, 'fora do mapa bloqueia');

  // Água: tipo floor, walkable false, sem blockedBy → não bloqueia visão
  const waterMap = new DungeonMap({
    id: 'agua',
    name: 'Água',
    cols: 3,
    rows: 1,
    heroStart: { x: 0, y: 0, facing: 'se' },
    layout: Object.freeze(['.w.']),
    objects: [],
    torches: [],
    lanterns: [],
    enemies: [],
    rooms: null,
  });
  const waterTile = waterMap.getTile(1, 0);
  assert.equal(waterTile.type, 'floor');
  assert.equal(waterTile.walkable, false);
  assert.equal(blocksSight(waterTile), false, 'água não bloqueia visão');

  // Celula com objeto (blockedBy) bloqueia visão
  const objMap = new DungeonMap({
    id: 'obj',
    name: 'Objeto',
    cols: 3,
    rows: 1,
    heroStart: { x: 0, y: 0, facing: 'se' },
    layout: Object.freeze(['...']),
    objects: [{ type: 'barrel', x: 1, y: 0 }],
    torches: [],
    lanterns: [],
    enemies: [],
    rooms: null,
  });
  const objTile = objMap.getTile(1, 0);
  assert.equal(objTile.blockedBy, 'barrel');
  assert.equal(blocksSight(objTile), true, 'objeto bloqueia visão');
});

test('hasSightLine: LOS livre em corredor aberto', () => {
  const map = makeMap();
  assert.equal(hasSightLine(map, { x: 1, y: 1 }, { x: 7, y: 1 }), true);
});

test('hasSightLine: objeto no meio bloqueia LOS', () => {
  const map = makeMap({
    objects: [{ type: 'barrel', x: 4, y: 3 }],
  });
  // (2,3) para (6,3): linha horizontal passa por (4,3) que tem um barril
  assert.equal(hasSightLine(map, { x: 2, y: 3 }, { x: 6, y: 3 }), false);
  // Sem obstáculo, LOS é livre
  const mapOpen = makeMap();
  assert.equal(hasSightLine(mapOpen, { x: 2, y: 3 }, { x: 6, y: 3 }), true);
});

test('hasSightLine: valida parâmetros', () => {
  const map = makeMap();
  assert.throws(() => hasSightLine(null, { x: 0, y: 0 }, { x: 1, y: 1 }), TypeError);
  assert.equal(hasSightLine(map, null, { x: 1, y: 1 }), false, 'origem null retorna false');
  assert.equal(hasSightLine(map, { x: 0, y: 0 }, null), false, 'destino null retorna false');
  assert.equal(hasSightLine(map, { x: 0, y: 0 }, { x: 1.5, y: 1 }), false, 'coordenada não inteira retorna false');
});

test('computeRoomVisibility: origem fora do piso retorna vazio', () => {
  const map = makeMap();
  const result = computeRoomVisibility(map, { x: 0, y: 0 }); // parede
  assert.equal(result.roomId, null);
  assert.equal(result.visible.size, 0);
  assert.equal(result.visibleFloors.size, 0);
  assert.equal(result.visibleWalls.size, 0);
});

test('computeRoomVisibility: sala atual, pisos com LOS são visíveis', () => {
  const map = makeMap();
  const result = computeRoomVisibility(map, { x: 4, y: 3 }); // centro da sala
  assert.equal(result.roomId, 'teste');
  assert.ok(result.visibleFloors.has(cellKey(4, 3)), 'origem é visível');
  // Piso na mesma linha sem parede no meio
  assert.ok(result.visibleFloors.has(cellKey(1, 3)), 'piso esquerdo visível');
  assert.ok(result.visibleFloors.has(cellKey(7, 3)), 'piso direito visível');
});

test('computeRoomVisibility: paredes vizinhas (8 direções) de piso visível são visíveis', () => {
  const map = makeMap();
  const result = computeRoomVisibility(map, { x: 1, y: 3 });
  // (1,3) é piso, vizinho (0,3) é parede da borda esquerda → deve ser visível
  assert.ok(result.visibleWalls.has(cellKey(0, 3)), 'parede esquerda vizinha visível');
  // (1,2) é piso, vizinho (0,2) é parede → visível
  assert.ok(result.visibleWalls.has(cellKey(0, 2)), 'parede acima-esquerda visível');
});

test('computeRoomVisibility: paredes da borda são contorno de pisos visíveis', () => {
  const map = makeMap();
  const result = computeRoomVisibility(map, { x: 1, y: 1 });
  // Em sala aberta, todos os pisos são visíveis e todas as paredes da borda
  // são vizinhas de algum piso visível → entram em visibleWalls.
  assert.ok(result.visibleWalls.has(cellKey(0, 3)), 'parede esquerda é contorno');
  assert.ok(result.visibleWalls.has(cellKey(8, 3)), 'parede direita é contorno');
  assert.ok(result.visibleWalls.has(cellKey(4, 0)), 'parede superior é contorno');
  assert.ok(result.visibleWalls.has(cellKey(4, 6)), 'parede inferior é contorno');
});

test('RoomVision: update recalcula quando a célula muda e guarda memória', () => {
  const map = makeMap();
  const vision = new RoomVision(map);

  assert.equal(vision.update({ x: 4, y: 3 }), true, 'primeira atualização muda a origem');
  assert.equal(vision.roomId, 'teste');
  assert.ok(vision.isVisible(4, 3), 'origem visível');
  assert.ok(vision.isExplored(4, 3), 'origem entra na memória');

  assert.equal(vision.update({ x: 4, y: 3 }), false, 'mesma célula não recalcula');
  assert.equal(vision.update({ x: 2, y: 1 }), true, 'mudar de célula recalcula');
  assert.ok(vision.isExplored(4, 3), 'célula anterior permanece na memória');
  assert.ok(vision.isVisible(2, 1), 'nova origem visível');
});

test('RoomVision: stateAt retorna unseen para células nunca vistas', () => {
  // Barril no centro bloqueia o LOS entre cantos opostos da sala.
  const map = makeMap({
    objects: [{ type: 'barrel', x: 4, y: 3 }],
  });
  const vision = new RoomVision(map);
  vision.update({ x: 1, y: 1 });
  // (7,5) está do outro lado do barril, não visível nem explorada
  assert.equal(vision.stateAt(7, 5), CELL_VISIBILITY.UNSEEN);
  assert.equal(vision.isVisible(7, 5), false);
  assert.equal(vision.isExplored(7, 5), false);
});

test('RoomVision: estado visível tem prioridade sobre explorado', () => {
  const map = makeMap();
  const vision = new RoomVision(map);
  vision.update({ x: 4, y: 3 });
  assert.equal(vision.stateAt(4, 3), CELL_VISIBILITY.VISIBLE);
});

test('RoomVision: célula vista anteriormente fica explorada quando sai do LOS', () => {
  // Mapa com um barril no centro bloqueando o LOS entre os lados opostos.
  const map = makeMap({
    objects: [{ type: 'barrel', x: 4, y: 3 }],
  });
  const vision = new RoomVision(map);
  // Herói em (6,3): (2,3) está visível (mesma linha, barril em (4,3) bloqueia? não, barril está no meio)
  // De (6,3), o barril em (4,3) bloqueia LOS para (2,3). Mas (2,3) não é vizinho.
  // Vamos usar (2,3) como origem primeiro, depois mudar para (6,3).
  vision.update({ x: 2, y: 3 });
  assert.ok(vision.isVisible(2, 3));
  // (6,3) está do outro lado do barril, não visível de (2,3)
  assert.equal(vision.isVisible(6, 3), false);
  // (6,3) não está explorado ainda
  assert.equal(vision.isExplored(6, 3), false);

  // Agora o herói vai para (6,3). (2,3) fica para trás, bloqueado pelo barril.
  vision.update({ x: 6, y: 3 });
  assert.ok(vision.isVisible(6, 3));
  // (2,3) agora está explorado (foi visto antes) mas não visível (barril bloqueia)
  assert.equal(vision.stateAt(2, 3), CELL_VISIBILITY.EXPLORED);
  assert.equal(vision.isVisible(2, 3), false);
  assert.ok(vision.isExplored(2, 3));
});

test('RoomVision: reset limpa visão e memória', () => {
  const map = makeMap();
  const vision = new RoomVision(map);
  vision.update({ x: 4, y: 3 });
  const revBefore = vision.revision;
  vision.reset();
  assert.equal(vision.roomId, null);
  assert.equal(vision.visible.size, 0);
  assert.equal(vision.explored.size, 0);
  assert.equal(vision.stateAt(4, 3), CELL_VISIBILITY.UNSEEN);
  assert.ok(vision.revision > revBefore, 'revision incrementa no reset');
});

test('applyVisibilityToTarget: inimigo em célula unseen fica oculto', () => {
  // Barril bloqueia o LOS de (1,1) para (7,5), então (7,5) é unseen.
  const map = makeMap({
    objects: [{ type: 'barrel', x: 4, y: 3 }],
  });
  const vision = new RoomVision(map);
  vision.update({ x: 1, y: 1 });
  assert.equal(vision.stateAt(7, 5), CELL_VISIBILITY.UNSEEN, 'pré-condição: (7,5) não visível');

  const target = { kind: 'enemy', cell: { x: 7, y: 5 }, label: 'Esqueleto', enemyId: 'sk-0' };
  const result = applyVisibilityToTarget(target, vision);
  assert.equal(result.hidden, true);
  assert.equal(result.visibility, CELL_VISIBILITY.UNSEEN);
  assert.equal(result.label, UNSEEN_LABEL);
});

test('applyVisibilityToTarget: inimigo em célula visível não é oculto', () => {
  const map = makeMap();
  const vision = new RoomVision(map);
  vision.update({ x: 4, y: 3 });
  assert.ok(vision.isVisible(4, 3), 'pré-condição: (4,3) visível');

  const target = { kind: 'enemy', cell: { x: 4, y: 3 }, label: 'Esqueleto', enemyId: 'sk-0' };
  const result = applyVisibilityToTarget(target, vision);
  assert.equal(result.hidden, false);
  assert.equal(result.visibility, CELL_VISIBILITY.VISIBLE);
});

test('applyVisibilityToTarget: alvo sem célula é devolvido sem alteração', () => {
  const vision = new RoomVision(makeMap());
  const target = { kind: 'outside', cell: null, label: 'Fora do mapa' };
  assert.equal(applyVisibilityToTarget(target, vision), target);
  assert.equal(applyVisibilityToTarget(null, vision), null);
});

test('RoomVision: rejeita mapa inválido no construtor', () => {
  assert.throws(() => new RoomVision(null), TypeError);
  assert.throws(() => new RoomVision({}), TypeError);
});

test('RoomVision: origem com coordenadas não finitas não atualiza', () => {
  const map = makeMap();
  const vision = new RoomVision(map);
  assert.equal(vision.update({ x: NaN, y: 3 }), false);
  assert.equal(vision.update({ x: 4, y: Infinity }), false);
});

test('RoomVision: células adjacentes entre salas são visíveis quando há LOS', () => {
  // Duas salas separadas por uma parede, com um corredor na parte inferior.
  // Layout (9x5):
  //   #########
  //   #...#...#
  //   #...#...#
  //   #.......#
  //   #########
  const map = new DungeonMap({
    id: 'duas',
    name: 'Duas Salas',
    cols: 9,
    rows: 5,
    heroStart: { x: 1, y: 1, facing: 'se' },
    layout: Object.freeze([
      '#########',
      '#...#...#',
      '#...#...#',
      '#.......#',
      '#########',
    ]),
    objects: [],
    torches: [],
    lanterns: [],
    enemies: [],
    rooms: Object.freeze([
      Object.freeze({
        id: 'esquerda',
        name: 'Esquerda',
        rects: Object.freeze([Object.freeze({ x: 1, y: 1, w: 3, h: 2 })]),
      }),
      Object.freeze({
        id: 'direita',
        name: 'Direita',
        rects: Object.freeze([Object.freeze({ x: 5, y: 1, w: 3, h: 2 })]),
      }),
      Object.freeze({
        id: 'corredor',
        name: 'Corredor',
        rects: Object.freeze([Object.freeze({ x: 1, y: 3, w: 7, h: 1 })]),
      }),
    ]),
  });
  const vision = new RoomVision(map);
  // Herói em (3,2) (sala esquerda, canto inferior direito).
  vision.update({ x: 3, y: 2 });
  assert.equal(vision.roomId, 'esquerda');
  // (3,3) é piso do corredor, vizinho ortogonal, LOS livre → visível
  assert.ok(vision.isVisible(3, 3), 'piso do corredor adjacente visível');
  // (4,2) é parede entre as salas → não é um piso visível (pode estar em visibleWalls como contorno)
  assert.ok(!vision.visibleFloors.has(cellKey(4, 2)), 'parede entre salas não é piso visível');
  // (5,1) é piso da sala direita, mas bloqueado pela parede em (4,1)/(4,2)
  assert.equal(vision.isVisible(5, 1), false, 'piso distante da outra sala não visível');
});

test('DungeonMap: getRoomId retorna null para parede e fora do mapa', () => {
  const map = makeMap();
  assert.equal(map.getRoomId(0, 0), null, 'parede não tem sala');
  assert.equal(map.getRoomId(-1, 0), null, 'fora do mapa não tem sala');
  assert.equal(map.getRoomId(2, 2), 'teste', 'piso tem sala');
});

test('DungeonMap: getRoom e getRoomTiles retornam dados da sala', () => {
  const map = makeMap();
  const room = map.getRoom('teste');
  assert.equal(room.id, 'teste');
  assert.equal(room.name, 'Sala de Teste');
  assert.equal(room.rects.length, 1);

  const tiles = map.getRoomTiles('teste');
  assert.ok(tiles.length > 0, 'sala tem tiles');
  assert.equal(map.getRoom('inexistente'), null);
  assert.equal(map.getRoomTiles('inexistente'), null);
});

test('DungeonMap: salas de DUNGEON_ONE são válidas e cobrem todo o piso', () => {
  const map = new DungeonMap(DUNGEON_ONE);

  let uncovered = 0;
  for (const t of map.tiles) {
    if (t.type === 'floor' && !map.getRoomId(t.x, t.y)) uncovered++;
  }
  assert.equal(uncovered, 0, 'todo piso pertence a uma sala');

  let wallCovered = 0;
  for (const r of map.rooms) {
    for (const rect of r.rects) {
      for (let y = rect.y; y < rect.y + rect.h; y++) {
        for (let x = rect.x; x < rect.x + rect.w; x++) {
          const t = map.getTile(x, y);
          if (t.type !== 'floor') wallCovered++;
        }
      }
    }
  }
  assert.equal(wallCovered, 0, 'nenhuma sala cobre parede');

  const ids = new Set(map.rooms.map((r) => r.id));
  assert.equal(ids.size, map.rooms.length, 'ids de sala são únicos');
});
