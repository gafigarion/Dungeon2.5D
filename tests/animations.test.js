import test from 'node:test';
import assert from 'node:assert/strict';

import { ASSET_MANIFEST } from '../js/config/assets.js';
import {
  HERO_IDLE_FRAME_COUNT,
  HERO_WALK_FRAME_COUNT,
  buildAnimationDefinitions,
  heroAnimationKey,
} from '../js/config/animations.js';

test('manifesto de recursos não tem chaves duplicadas e usa caminhos relativos', () => {
  const keys = ASSET_MANIFEST.map((asset) => asset.key);
  assert.equal(new Set(keys).size, keys.length);
  for (const asset of ASSET_MANIFEST) {
    assert.match(asset.url, /^assets\/[a-z0-9_/-]+\.png$/);
    assert.ok(asset.type === 'image' || asset.type === 'spritesheet');
    if (asset.type === 'spritesheet') {
      assert.ok(asset.frameWidth > 0 && asset.frameHeight > 0);
    }
  }
});

test('animações do herói cobrem as quatro direções e os dois estados', () => {
  const definitions = buildAnimationDefinitions();
  const byKey = new Map(definitions.map((definition) => [definition.key, definition]));

  for (const direction of ['se', 'sw', 'ne', 'nw']) {
    const idle = byKey.get(heroAnimationKey('idle', direction));
    const walk = byKey.get(heroAnimationKey('walk', direction));
    assert.ok(idle, `idle ${direction}`);
    assert.ok(walk, `walk ${direction}`);
    assert.equal(idle.texture, 'hero_idle');
    assert.equal(walk.texture, 'hero_walk');
    assert.equal(idle.end - idle.start + 1, HERO_IDLE_FRAME_COUNT);
    assert.equal(walk.end - walk.start + 1, HERO_WALK_FRAME_COUNT);
    assert.equal(idle.repeat, -1);
    assert.equal(walk.repeat, -1);
  }

  // Linhas diferentes não compartilham quadros.
  const starts = ['se', 'sw', 'ne', 'nw'].map((d) => byKey.get(heroAnimationKey('walk', d)).start);
  assert.deepEqual(starts, [0, HERO_WALK_FRAME_COUNT, 2 * HERO_WALK_FRAME_COUNT, 3 * HERO_WALK_FRAME_COUNT]);

  const torch = byKey.get('torch_flame_burn');
  assert.ok(torch);
  assert.deepEqual([torch.start, torch.end], [0, 3]);
});
