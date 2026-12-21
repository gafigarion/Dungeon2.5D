import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ASSET_MANIFEST } from '../js/config/assets.js';
import {
  HERO_ATTACK_FRAME_COUNT,
  HERO_ATTACK_FRAME_RATE,
  HERO_IDLE_FRAME_COUNT,
  HERO_WALK_FRAME_COUNT,
  SKELETON_ATTACK_FRAME_COUNT,
  SKELETON_DEATH_FRAME_COUNT,
  SKELETON_IDLE_FRAME_COUNT,
  SKELETON_WALK_FRAME_COUNT,
  buildAnimationDefinitions,
  heroAnimationKey,
  skeletonAnimationKey,
} from '../js/config/animations.js';
import { ENEMY_TYPES } from '../js/config/enemyConfig.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIRECTIONS = ['se', 'sw', 'ne', 'nw'];

test('manifesto de recursos não tem chaves duplicadas, usa caminhos relativos e os arquivos existem', () => {
  const keys = ASSET_MANIFEST.map((asset) => asset.key);
  assert.equal(new Set(keys).size, keys.length);
  for (const asset of ASSET_MANIFEST) {
    assert.match(asset.url, /^assets\/[a-z0-9_/-]+\.png$/);
    assert.ok(asset.type === 'image' || asset.type === 'spritesheet');
    if (asset.type === 'spritesheet') {
      assert.ok(asset.frameWidth > 0 && asset.frameHeight > 0);
    }
    assert.equal(
      existsSync(resolve(ROOT, asset.url)),
      true,
      `arquivo ausente para "${asset.key}": ${asset.url}`,
    );
  }

  for (const key of [
    'hero_attack',
    'skeleton_idle',
    'skeleton_walk',
    'skeleton_attack',
    'skeleton_death',
    'fx_hit_spark',
    'fx_enemy_bar_bg',
    'fx_enemy_bar_fill',
  ]) {
    assert.ok(keys.includes(key), `chave ausente no manifesto: ${key}`);
  }
});

test('animações do herói cobrem as quatro direções e os três estados', () => {
  const definitions = buildAnimationDefinitions();
  const byKey = new Map(definitions.map((definition) => [definition.key, definition]));
  const manifestKeys = new Set(ASSET_MANIFEST.map((asset) => asset.key));

  for (const direction of DIRECTIONS) {
    const idle = byKey.get(heroAnimationKey('idle', direction));
    const walk = byKey.get(heroAnimationKey('walk', direction));
    const attack = byKey.get(heroAnimationKey('attack', direction));
    assert.ok(idle, `idle ${direction}`);
    assert.ok(walk, `walk ${direction}`);
    assert.ok(attack, `attack ${direction}`);
    assert.equal(idle.texture, 'hero_idle');
    assert.equal(walk.texture, 'hero_walk');
    assert.equal(attack.texture, 'hero_attack');
    assert.equal(idle.end - idle.start + 1, HERO_IDLE_FRAME_COUNT);
    assert.equal(walk.end - walk.start + 1, HERO_WALK_FRAME_COUNT);
    assert.equal(attack.end - attack.start + 1, HERO_ATTACK_FRAME_COUNT);
    assert.equal(idle.repeat, -1);
    assert.equal(walk.repeat, -1);
    assert.equal(attack.repeat, 0, 'ataque toca uma vez');
    assert.equal(attack.frameRate, HERO_ATTACK_FRAME_RATE);
    assert.ok(manifestKeys.has(idle.texture));
    assert.ok(manifestKeys.has(walk.texture));
    assert.ok(manifestKeys.has(attack.texture));
  }

  // Linhas diferentes não compartilham quadros.
  const starts = DIRECTIONS.map((d) => byKey.get(heroAnimationKey('walk', d)).start);
  assert.deepEqual(starts, [0, HERO_WALK_FRAME_COUNT, 2 * HERO_WALK_FRAME_COUNT, 3 * HERO_WALK_FRAME_COUNT]);
  const attackStarts = DIRECTIONS.map((d) => byKey.get(heroAnimationKey('attack', d)).start);
  assert.deepEqual(attackStarts, [
    0,
    HERO_ATTACK_FRAME_COUNT,
    2 * HERO_ATTACK_FRAME_COUNT,
    3 * HERO_ATTACK_FRAME_COUNT,
  ]);
});

test('animações do esqueleto cobrem idle, walk, attack e death nas quatro direções', () => {
  const byKey = new Map(buildAnimationDefinitions().map((definition) => [definition.key, definition]));
  const manifestKeys = new Set(ASSET_MANIFEST.map((asset) => asset.key));
  const fps = ENEMY_TYPES.skeleton.animations;
  const states = [
    ['idle', SKELETON_IDLE_FRAME_COUNT, fps.idleFrameRate, -1],
    ['walk', SKELETON_WALK_FRAME_COUNT, fps.walkFrameRate, -1],
    ['attack', SKELETON_ATTACK_FRAME_COUNT, fps.attackFrameRate, 0],
    ['death', SKELETON_DEATH_FRAME_COUNT, fps.deathFrameRate, 0],
  ];

  for (const direction of DIRECTIONS) {
    for (const [state, frameCount, frameRate, repeat] of states) {
      const definition = byKey.get(skeletonAnimationKey(state, direction));
      assert.ok(definition, `${state} ${direction}`);
      assert.equal(definition.texture, `skeleton_${state}`);
      assert.equal(definition.end - definition.start + 1, frameCount);
      assert.equal(definition.repeat, repeat);
      assert.equal(definition.frameRate, frameRate);
      assert.ok(manifestKeys.has(definition.texture));
    }
  }

  // Cada estado usa uma faixa própria de linhas no spritesheet.
  const deathStarts = DIRECTIONS.map((d) => byKey.get(skeletonAnimationKey('death', d)).start);
  assert.deepEqual(deathStarts, [
    0,
    SKELETON_DEATH_FRAME_COUNT,
    2 * SKELETON_DEATH_FRAME_COUNT,
    3 * SKELETON_DEATH_FRAME_COUNT,
  ]);
});

test('tocha mantém a animação de chama e todas as animações usam texturas do manifesto', () => {
  const definitions = buildAnimationDefinitions();
  const byKey = new Map(definitions.map((definition) => [definition.key, definition]));
  const manifestKeys = new Set(ASSET_MANIFEST.map((asset) => asset.key));

  const torch = byKey.get('torch_flame_burn');
  assert.ok(torch);
  assert.deepEqual([torch.start, torch.end], [0, 3]);
  assert.equal(torch.texture, 'fx_torch_flame');

  const keys = definitions.map((definition) => definition.key);
  assert.equal(new Set(keys).size, keys.length, 'chaves de animação únicas');
  for (const definition of definitions) {
    assert.ok(manifestKeys.has(definition.texture), `textura fora do manifesto: ${definition.texture}`);
    assert.ok(definition.start <= definition.end);
  }
});
