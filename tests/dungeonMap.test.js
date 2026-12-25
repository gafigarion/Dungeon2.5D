import test from 'node:test';
import assert from 'node:assert/strict';

import { DungeonMap, cellKey, hashCell } from '../js/systems/dungeonMap.js';
import { FLOOR_VARIANT_COUNT, MAP_LEGEND, WALL_VARIANT_COUNT } from '../js/config/mapConfig.js';

/** Mapa 5x5 pequeno e válido para os testes unitários. */
function makeData(overrides = {}) {
  return {
    id: 'teste',
    name: 'Mapa de Teste',
    cols: 5,
    rows: 5,
    heroStart: { x: 1, y: 3, facing: 'ne' },
    layout: [
      '#####',
      '#...#',
      '#.#.#',
      '#.S.#',
      '#####',
    ],
    objects: [],
    torches: [],
    ...overrides,
  };
}

test('interpreta o layout, encontra o selo de saída e valida dimensões', () => {
  const map = new DungeonMap(makeData());
  assert.equal(map.cols, 5);
  assert.equal(map.rows, 5);
  assert.equal(map.tiles.length, 25);
  assert.deepEqual(map.exit, { x: 2, y: 3 });
  assert.deepEqual(map.heroStart, { x: 1, y: 3, facing: 'ne' });

  const wall = map.getTile(0, 0);
  assert.equal(wall.type, 'wall');
  assert.equal(wall.walkable, false);
  assert.equal(wall.wallFeature, null);

  const exitTile = map.getTile(2, 3);
  assert.equal(exitTile.type, 'floor');
  assert.equal(exitTile.isExit, true);
  assert.equal(exitTile.decal, 'exit_sigil');
});

test('colisão: pisos livres são transitáveis; paredes, objetos e fora do mapa não', () => {
  const map = new DungeonMap(makeData({
    objects: [
      { type: 'barrel', x: 3, y: 1 },
      { type: 'table', x: 1, y: 1 },
    ],
  }));

  assert.equal(map.isWalkable(1, 3), true);
  assert.equal(map.isWalkable(0, 0), false, 'parede');
  assert.equal(map.isWalkable(2, 2), false, 'parede interna');
  assert.equal(map.isWalkable(3, 1), false, 'barril');
  assert.equal(map.isWalkable(1, 1), false, 'primeira célula da mesa');
  assert.equal(map.isWalkable(2, 1), false, 'segunda célula da mesa');
  assert.equal(map.isWalkable(3, 3), true, 'piso ao lado do selo');
  assert.equal(map.isWalkable(-1, 0), false, 'fora do mapa');
  assert.equal(map.isWalkable(5, 5), false, 'fora do mapa');
  assert.equal(map.getTile(5, 5), null);

  assert.equal(map.isBlocked(3, 1), true);
  assert.equal(map.isBlocked(1, 3), false);

  assert.equal(map.objects.length, 2);
  const table = map.objects.find((object) => object.type === 'table');
  assert.deepEqual(table.cells, [{ x: 1, y: 1 }, { x: 2, y: 1 }]);
  assert.equal(map.getTile(2, 1).blockedBy, 'table');
  assert.equal(map.getTile(3, 1).blockedBy, 'barrel');
  assert.equal(map.getTile(1, 3).blockedBy, null);
});

test('getWalkableNeighbors devolve apenas vizinhos ortogonais livres', () => {
  const map = new DungeonMap(makeData({ objects: [{ type: 'crate', x: 2, y: 1 }] }));
  const neighbors = map.getWalkableNeighbors(1, 1);
  // (1,1) tem vizinhos: (2,1) caixote, (1,2) piso, (0,1) parede, (1,0) parede.
  assert.deepEqual(neighbors, [{ x: 1, y: 2 }]);
  assert.deepEqual(map.getWalkableNeighbors(0, 0), []);
});

test('variações visuais são determinísticas e ficam dentro dos catálogos', () => {
  const map = new DungeonMap(makeData());
  for (const tile of map.tiles) {
    assert.ok(tile.floorVariant >= 0 && tile.floorVariant < FLOOR_VARIANT_COUNT);
    assert.ok(tile.wallVariant >= 0 && tile.wallVariant < WALL_VARIANT_COUNT);

    const clone = new DungeonMap(makeData());
    const same = clone.getTile(tile.x, tile.y);
    assert.equal(same.floorVariant, tile.floorVariant);
    assert.equal(same.wallVariant, tile.wallVariant);
  }
  assert.equal(hashCell(3, 4, 7), hashCell(3, 4, 7));
  assert.notEqual(cellKey(1, 2), cellKey(2, 1));
});

test('trilhos: bitmask das conexões e validações', () => {
  const map = new DungeonMap(makeData({
    rails: [
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 1, y: 2 },
    ],
  }));
  assert.deepEqual(map.rails, [
    { x: 1, y: 1, joins: 6 }, // SE (2) + SW (4)
    { x: 2, y: 1, joins: 8 }, // NW
    { x: 1, y: 2, joins: 1 }, // NE
  ]);
  assert.equal(Object.isFrozen(map.rails[0]), true);
  // Trilhos são só visuais: o piso continua transitável e sem bloqueio.
  assert.equal(map.isWalkable(1, 1), true);
  assert.equal(map.getTile(1, 1).blockedBy, null);

  assert.throws(() => new DungeonMap(makeData({ rails: 'x' })), /"rails" deve ser uma lista/);
  assert.throws(() => new DungeonMap(makeData({ rails: [{ x: 1.5, y: 1 }] })), /trilho com coordenadas inválidas/);
  assert.throws(
    () => new DungeonMap(makeData({ rails: [{ x: 1, y: 1 }, { x: 1, y: 1 }] })),
    /trilhos sobrepostos/,
  );
  assert.throws(() => new DungeonMap(makeData({ rails: [{ x: 0, y: 1 }] })), /precisa ficar sobre piso/);
  assert.throws(() => new DungeonMap(makeData({ rails: [{ x: 9, y: 1 }] })), /sai do mapa/);
  assert.throws(
    () => new DungeonMap(makeData({ rails: [{ x: 2, y: 3 }] })),
    /não pode cobrir o selo de saída/,
  );
  assert.throws(() => new DungeonMap(makeData({ rails: [{ x: 3, y: 3 }] })), /precisa conectar a pelo menos um vizinho/);
});

test('lanternas: lado automático, face visível e duplicidade', () => {
  const map = new DungeonMap(makeData({
    lanterns: [
      { x: 1, y: 0 }, // piso abaixo (1,1) -> face esquerda
      { x: 0, y: 1 }, // piso à direita (1,1) -> face direita
    ],
  }));
  assert.deepEqual(map.lanterns, [
    { x: 1, y: 0, side: 'left' },
    { x: 0, y: 1, side: 'right' },
  ]);
  assert.equal(new DungeonMap(makeData()).lanterns.length, 0);

  assert.throws(() => new DungeonMap(makeData({ lanterns: [null] })), /coordenadas inválidas/);
  assert.throws(() => new DungeonMap(makeData({ lanterns: [{ x: 1, y: 1 }] })), /precisa estar sobre uma parede/);
  assert.throws(() => new DungeonMap(makeData({ lanterns: [{ x: 0, y: 0 }] })), /não tem piso visível/);
  assert.throws(
    () => new DungeonMap(makeData({ lanterns: [{ x: 0, y: 2, side: 'cima' }] })),
    /lado de lanterna inválido/,
  );
  assert.throws(
    () => new DungeonMap(makeData({ lanterns: [{ x: 1, y: 0 }, { x: 1, y: 0 }] })),
    /lanterna duplicada/,
  );
});

test('tochas: lado automático e lado explícito', () => {
  const map = new DungeonMap(makeData({
    torches: [
      { x: 2, y: 0 }, // piso abaixo (2,1) → face esquerda
      { x: 0, y: 2 }, // piso à direita (1,2) → face direita
      { x: 4, y: 2 }, // piso à direita? (5,2) não; abaixo (4,3) parede → inválido
    ].slice(0, 2),
  }));
  assert.deepEqual(map.torches, [
    { x: 2, y: 0, side: 'left' },
    { x: 0, y: 2, side: 'right' },
  ]);

  // (1,0) tem piso abaixo (1,1) e à direita (2,0) é parede; forçar 'right' deve falhar.
  assert.throws(() => new DungeonMap(makeData({ torches: [{ x: 1, y: 0, side: 'right' }] })), /não tem piso visível/);
  // (0,1) tem piso à direita e parede abaixo; forçar 'left' falha.
  assert.throws(() => new DungeonMap(makeData({ torches: [{ x: 0, y: 1, side: 'left' }] })), /não tem piso visível/);
});

test('erros de validação do mapa', () => {
  assert.throws(() => new DungeonMap(null), /dados do mapa ausentes/);
  assert.throws(() => new DungeonMap(makeData({ cols: 0 })), /inteiros positivos/);
  assert.throws(() => new DungeonMap(makeData({ layout: makeData().layout.slice(0, 4) })), /esperadas 5 linhas/);
  assert.throws(() => new DungeonMap(makeData({ layout: ['#####', '#...#', '#.#.#', '#..S.#', '#####'] })), /linha 3 deve ter 5/);
  assert.throws(() => new DungeonMap(makeData({ layout: ['#####', '#..?#', '#.#.#', '#.S.#', '#####'] })), /símbolo desconhecido "\?"/);
  assert.throws(
    () => new DungeonMap(makeData({ layout: ['#####', '#...#', '#.#.#', '#SS.#', '#####'] })),
    /mais de um selo de saída/,
  );
});

test('erros de validação de objetos, tochas e início do herói', () => {
  assert.throws(() => new DungeonMap(makeData({ objects: [{ type: 'bau', x: 1, y: 1 }] })), /tipo de objeto desconhecido/);
  assert.throws(() => new DungeonMap(makeData({ objects: [{ type: 'barrel', x: 0, y: 1 }] })), /precisa ficar sobre piso/);
  assert.throws(() => new DungeonMap(makeData({ objects: [{ type: 'barrel', x: 9, y: 1 }] })), /sai do mapa/);
  assert.throws(
    () => new DungeonMap(makeData({ objects: [{ type: 'barrel', x: 1, y: 1 }, { type: 'crate', x: 1, y: 1 }] })),
    /objetos sobrepostos/,
  );
  assert.throws(
    () => new DungeonMap(makeData({ objects: [{ type: 'table', x: 1, y: 1 }, { type: 'barrel', x: 2, y: 1 }] })),
    /objetos sobrepostos/,
  );
  assert.throws(
    () => new DungeonMap(makeData({ objects: [{ type: 'barrel', x: 2, y: 3 }] })),
    /não pode cobrir o selo de saída/,
  );

  assert.throws(() => new DungeonMap(makeData({ torches: [{ x: 1, y: 1 }] })), /precisa estar sobre uma parede/);
  assert.throws(() => new DungeonMap(makeData({ torches: [{ x: 0, y: 0 }] })), /não tem piso visível/);
  assert.throws(() => new DungeonMap(makeData({ torches: [{ x: 0, y: 2, side: 'cima' }] })), /lado de tocha inválido/);
  assert.throws(
    () => new DungeonMap(makeData({ torches: [{ x: 2, y: 0 }, { x: 2, y: 0 }] })),
    /tocha duplicada/,
  );

  assert.throws(() => new DungeonMap(makeData({ heroStart: { x: 0, y: 0 } })), /não é um piso livre/);
  assert.throws(() => new DungeonMap(makeData({ heroStart: { x: 2, y: 2 } })), /não é um piso livre/);
  assert.throws(() => new DungeonMap(makeData({ heroStart: { x: 1, y: 3, facing: 'norte' } })), /direção inicial inválida/);
  assert.throws(() => new DungeonMap(makeData({ heroStart: undefined })), /heroStart ausente/);
});

test('aceita legenda e catálogo de objetos personalizados', () => {
  const legend = {
    ...MAP_LEGEND,
    '*': Object.freeze({ type: 'floor', walkable: true, decal: 'moss' }),
  };
  const map = new DungeonMap(makeData({
    layout: ['#####', '#***#', '#*#*#', '#*S*#', '#####'],
  }), { legend });
  assert.equal(map.getTile(1, 1).decal, 'moss');
  assert.equal(map.getTile(1, 1).walkable, true);
});

test('inimigos: valida posição, direção, patrulha e gera ids estáveis', () => {
  const map = new DungeonMap(makeData({
    enemies: [
      { type: 'skeleton', x: 3, y: 1, facing: 'sw', patrol: [{ x: 1, y: 1 }, { x: 3, y: 3 }] },
      { type: 'skeleton', x: 1, y: 1 },
    ],
  }));
  assert.equal(map.enemies.length, 2);

  const [first, second] = map.enemies;
  assert.equal(first.id, 'skeleton-0');
  assert.equal(first.type, 'skeleton');
  assert.equal(first.x, 3);
  assert.equal(first.y, 1);
  assert.equal(first.facing, 'sw');
  assert.deepEqual(first.patrol, [{ x: 1, y: 1 }, { x: 3, y: 3 }]);
  assert.equal(Object.isFrozen(first), true);
  assert.equal(Object.isFrozen(first.patrol), true);
  assert.ok(first.definition && first.definition.id === 'skeleton');

  assert.equal(second.id, 'skeleton-1');
  assert.equal(second.facing, 'se', 'direção padrão');
  assert.deepEqual(second.patrol, []);
});

test('erros de validação de inimigos', () => {
  assert.throws(() => new DungeonMap(makeData({ enemies: 'x' })), /"enemies" deve ser uma lista/);
  assert.throws(() => new DungeonMap(makeData({ enemies: [{ type: 'dragao', x: 1, y: 1 }] })), /tipo de inimigo desconhecido/);
  assert.throws(() => new DungeonMap(makeData({ enemies: [{ type: 'skeleton', x: 1.5, y: 1 }] })), /coordenadas inválidas/);
  assert.throws(() => new DungeonMap(makeData({ enemies: [{ type: 'skeleton', x: 0, y: 1 }] })), /precisa ficar sobre um piso livre/);
  assert.throws(() => new DungeonMap(makeData({ enemies: [{ type: 'skeleton', x: 1, y: 3 }] })), /não pode começar sobre o herói/);
  assert.throws(
    () => new DungeonMap(makeData({
      enemies: [
        { type: 'skeleton', x: 1, y: 1 },
        { type: 'skeleton', x: 1, y: 1 },
      ],
    })),
    /inimigos sobrepostos/,
  );
  assert.throws(
    () => new DungeonMap(makeData({ enemies: [{ type: 'skeleton', x: 1, y: 1, facing: 'norte' }] })),
    /direção inicial inválida/,
  );
  assert.throws(
    () => new DungeonMap(makeData({ enemies: [{ type: 'skeleton', x: 1, y: 1, patrol: 'x' }] })),
    /"patrol" do inimigo .* deve ser uma lista/,
  );
  assert.throws(
    () => new DungeonMap(makeData({ enemies: [{ type: 'skeleton', x: 1, y: 1, patrol: [{ x: 0.5, y: 1 }] }] })),
    /ponto de patrulha inválido/,
  );
  assert.throws(
    () => new DungeonMap(makeData({ enemies: [{ type: 'skeleton', x: 1, y: 1, patrol: [{ x: 0, y: 1 }] }] })),
    /ponto de patrulha .* precisa ficar sobre piso livre/,
  );
  // Objeto de cenário também bloqueia o piso para inimigo e patrulha.
  assert.throws(
    () => new DungeonMap(makeData({
      objects: [{ type: 'barrel', x: 3, y: 1 }],
      enemies: [{ type: 'skeleton', x: 3, y: 1 }],
    })),
    /precisa ficar sobre um piso livre/,
  );
  assert.equal(new DungeonMap(makeData()).enemies.length, 0, 'mapa sem inimigos continua válido');
});
