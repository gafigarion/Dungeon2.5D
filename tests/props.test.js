import test from 'node:test';
import assert from 'node:assert/strict';

import { ASSET_MANIFEST } from '../js/config/assets.js';
import { TILE_LABELS } from '../js/config/mapConfig.js';
import {
  PROP_TYPES,
  RAIL_JOIN_BITS,
  railOriginY,
  railTextureKey,
} from '../js/config/props.js';

test('catálogo de props do Gridwright está congelado e usa texturas do manifesto', () => {
  const manifestKeys = new Set(ASSET_MANIFEST.map((asset) => asset.key));
  const newTypes = [
    'minecart_gold',
    'chest_wood',
    'stalagmite_large',
    'crystals_violet',
    'glowing_mushrooms',
    'cave_water',
  ];

  for (const type of newTypes) {
    const definition = PROP_TYPES[type];
    assert.ok(definition, `tipo ausente: ${type}`);
    assert.equal(Object.isFrozen(definition), true);
    assert.ok(manifestKeys.has(definition.texture), `textura fora do manifesto: ${definition.texture}`);
    assert.equal(definition.footprint.length, 1);
    assert.deepEqual(definition.footprint[0], { dx: 0, dy: 0 });
    assert.ok(definition.pick.halfWidth > 0);
    assert.equal(TILE_LABELS[type], definition.label);
  }

  assert.equal(PROP_TYPES.cave_water.animation, 'prop_cavewater_flow');
  // Origens = âncora 2x do pacote / altura do quadro (64x64 centrado; estalagmite 64x96 com âncora em y=64).
  assert.equal(PROP_TYPES.minecart_gold.originY, 0.5);
  assert.equal(PROP_TYPES.chest_wood.originY, 0.5);
  assert.equal(PROP_TYPES.crystals_violet.originY, 0.5);
  assert.equal(PROP_TYPES.glowing_mushrooms.originY, 0.5);
  assert.equal(PROP_TYPES.cave_water.originY, 0.5);
  assert.equal(PROP_TYPES.stalagmite_large.originY, 64 / 96);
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
