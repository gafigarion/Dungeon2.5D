import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ASSET_MANIFEST } from '../js/config/assets.js';
import { TILE_LABELS } from '../js/config/mapConfig.js';
import {
  PROP_TYPES,
  RAIL_JOIN_BITS,
  railOriginY,
  railTextureKey,
} from '../js/config/props.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function pngSize(relativePath) {
  const buffer = readFileSync(resolve(ROOT, relativePath));
  return [buffer.readUInt32BE(16), buffer.readUInt32BE(20)];
}

test('catálogo de props do Gridwright está congelado e usa texturas do manifesto', () => {
  const manifestKeys = new Set(ASSET_MANIFEST.map((asset) => asset.key));
  const newTypes = [
    'minecart_gold',
    'chest_wood',
    'stalagmite_large',
    'crystals_violet',
    'glowing_mushrooms',
  ];

  for (const type of newTypes) {
    const definition = PROP_TYPES[type];
    assert.ok(definition, `tipo ausente: ${type}`);
    assert.equal(Object.isFrozen(definition), true);
    assert.ok(manifestKeys.has(definition.texture), `textura fora do manifesto: ${definition.texture}`);
    assert.equal(definition.footprint.length, 1);
    assert.deepEqual(definition.footprint[0], { dx: 0, dy: 0 });
    assert.equal(definition.pick.shape, 'polygon');
    assert.ok(definition.pick.points.length >= 3);
    assert.ok(definition.pick.points.every((point) => Object.isFrozen(point)));
    assert.equal(TILE_LABELS[type], definition.label);
  }

  // A água da caverna virou decalque de piso animado (símbolo `w` em
  // mapConfig/dungeon1), não um prop: o catálogo não guarda mais o tipo antigo.
  assert.equal(PROP_TYPES.cave_water, undefined);
  assert.ok(manifestKeys.has('decal_cave_water'));
  assert.equal(TILE_LABELS.cave_water, 'Água da caverna');

  // Origens = âncora 2x do pacote / altura do quadro (64x64 centrado; estalagmite 64x96 com âncora em y=64).
  assert.equal(PROP_TYPES.minecart_gold.originY, 0.5);
  assert.equal(PROP_TYPES.chest_wood.originY, 0.5);
  assert.equal(PROP_TYPES.crystals_violet.originY, 0.5);
  assert.equal(PROP_TYPES.glowing_mushrooms.originY, 0.5);
  assert.equal(PROP_TYPES.stalagmite_large.originY, 64 / 96);
});

test('props do pacote Village Tavern: mesa, banco, suporte e barril', () => {
  const manifestKeys = new Set(ASSET_MANIFEST.map((asset) => asset.key));

  const expected = {
    table: {
      texture: 'prop_table',
      url: 'assets/objects/table.png',
      size: [112, 95],
      originX: 40 / 112,
      originY: 59 / 95,
      cells: 1,
      label: 'Mesa',
    },
    bench: {
      texture: 'prop_bench',
      url: 'assets/objects/bench.png',
      size: [96, 78],
      originX: 32 / 96,
      originY: 48 / 78,
      cells: 2,
      label: 'Banco',
    },
    keg_rack: {
      texture: 'prop_keg_rack',
      url: 'assets/objects/keg_rack.png',
      size: [52, 59],
      originX: 0.5,
      originY: 54 / 59,
      cells: 1,
      label: 'Suporte de barris',
    },
    barrel: {
      texture: 'prop_barrel',
      url: 'assets/objects/barrel.png',
      size: [42, 56],
      originX: 0.5,
      originY: 50 / 56,
      cells: 1,
      label: 'Barril',
    },
  };

  for (const [type, config] of Object.entries(expected)) {
    const definition = PROP_TYPES[type];
    assert.ok(definition, `tipo ausente: ${type}`);
    assert.equal(Object.isFrozen(definition), true);
    assert.equal(definition.texture, config.texture);
    assert.ok(manifestKeys.has(definition.texture), `textura fora do manifesto: ${config.texture}`);
    assert.equal(definition.originX, config.originX);
    assert.equal(definition.originY, config.originY);
    assert.equal(definition.footprint.length, config.cells);
    assert.deepEqual(definition.footprint[0], { dx: 0, dy: 0 });
    assert.equal(definition.label, config.label);
    assert.equal(TILE_LABELS[type], config.label);
    const asset = ASSET_MANIFEST.find((item) => item.key === config.texture);
    assert.equal(asset.url, config.url);
    assert.deepEqual(pngSize(asset.url), config.size, `${type}: dimensões do PNG`);
  }

  // A mesa foi reduzida para uma célula (escala 0,5) e mantém o item atrás;
  // o banco continua com duas células; barril e suporte ocupam uma.
  assert.equal(PROP_TYPES.table.footprint.length, 1);
  assert.equal(PROP_TYPES.table.scale, 0.5);
  assert.equal(PROP_TYPES.table.pick.shape, 'polygon');
  // A área de clique acompanha a imagem escalada (x de -20 a +36), sem o
  // retângulo antigo deslocado para a esquerda.
  const tableXs = PROP_TYPES.table.pick.points.map((point) => point.x);
  assert.equal(Math.min(...tableXs), -20);
  assert.equal(Math.max(...tableXs), 36);
  assert.deepEqual(PROP_TYPES.bench.footprint[1], { dx: 1, dy: 0 });
  assert.equal(PROP_TYPES.bench.pick.shape, 'polygon');
  assert.equal(PROP_TYPES.table.depthOffset, 1);
  assert.equal(PROP_TYPES.bench.depthOffset, 1);
  assert.equal(PROP_TYPES.barrel.depthOffset, 0);
  assert.equal(PROP_TYPES.keg_rack.depthOffset, 0);
});

test('todos os props usam silhueta poligonal congelada para clique', () => {
  for (const [type, definition] of Object.entries(PROP_TYPES)) {
    assert.equal(definition.pick.shape, 'polygon', `${type}: forma`);
    assert.ok(definition.pick.points.length >= 3, `${type}: vértices`);
    assert.equal(Object.isFrozen(definition.pick), true, `${type}: pick congelado`);
    assert.equal(Object.isFrozen(definition.pick.points), true, `${type}: pontos congelados`);
    for (const point of definition.pick.points) {
      assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y), `${type}: vértice finito`);
      assert.equal(Object.isFrozen(point), true, `${type}: vértice congelado`);
    }
  }
});

test('trilhos: bits NE/SE/SW/NW, textura e origem por peça', () => {
  assert.deepEqual(RAIL_JOIN_BITS, { ne: 1, se: 2, sw: 4, nw: 8 });
  assert.equal(railTextureKey(1), 'prop_rail_01');
  assert.equal(railTextureKey(10), 'prop_rail_10');
  assert.equal(railTextureKey(15), 'prop_rail_15');
  assert.equal(railOriginY(2), 0);
  assert.equal(railOriginY(4), 0);
  assert.equal(railOriginY(6), 0);
  assert.equal(railOriginY(1), 0.5);
  assert.equal(railOriginY(10), 0.5);
  assert.equal(railOriginY(15), 0.5);
  assert.throws(() => railTextureKey(0), RangeError);
  assert.throws(() => railTextureKey(16), RangeError);
  assert.throws(() => railTextureKey(1.5), RangeError);
});
