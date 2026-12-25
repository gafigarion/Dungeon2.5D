import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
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
  enemyAnimationKey,
  enemyTextureKey,
  heroAnimationKey,
  skeletonAnimationKey,
} from '../js/config/animations.js';
import { ENEMY_ANIMATION_STATES, ENEMY_TYPES } from '../js/config/enemyConfig.js';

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
    'prop_rail_01',
    'prop_rail_15',
    'prop_minecart_gold',
    'prop_chest_wood',
    'prop_stalagmite_large',
    'prop_crystals_violet',
    'prop_mushrooms_glowing',
    'prop_cavewater',
    'prop_lantern',
  ]) {
    assert.ok(keys.includes(key), `chave ausente no manifesto: ${key}`);
  }

  // Spritesheets animadas do pacote Gridwright: 4 quadros na horizontal.
  for (const [key, width, height] of [
    ['prop_cavewater', 256, 64],
    ['prop_lantern', 256, 128],
  ]) {
    const asset = ASSET_MANIFEST.find((item) => item.key === key);
    assert.ok(asset && asset.type === 'spritesheet', `sheet ausente: ${key}`);
    const buffer = readFileSync(resolve(ROOT, asset.url));
    assert.equal(buffer.readUInt32BE(16), width, `${key}: largura`);
    assert.equal(buffer.readUInt32BE(20), height, `${key}: altura`);
    assert.equal(asset.frameWidth, 64);
    assert.equal(asset.frameHeight, height);
  }

  // Todo tipo de inimigo tem os quatro estados registrados no manifesto.
  for (const definition of Object.values(ENEMY_TYPES)) {
    for (const state of ENEMY_ANIMATION_STATES) {
      const texture = enemyTextureKey(definition.id, state);
      assert.ok(keys.includes(texture), `textura ausente no manifesto: ${texture}`);
    }
  }
});

test('spritesheets de inimigos têm a largura e a altura dos quadros declarados', () => {
  const manifestByKey = new Map(ASSET_MANIFEST.map((asset) => [asset.key, asset]));

  for (const definition of Object.values(ENEMY_TYPES)) {
    for (const state of ENEMY_ANIMATION_STATES) {
      const texture = enemyTextureKey(definition.id, state);
      const asset = manifestByKey.get(texture);
      assert.ok(asset && asset.type === 'spritesheet', `sheet ausente: ${texture}`);
      const buffer = readFileSync(resolve(ROOT, asset.url));
      const width = buffer.readUInt32BE(16);
      const height = buffer.readUInt32BE(20);
      assert.equal(asset.frameWidth, definition.frameWidth);
      assert.equal(asset.frameHeight, definition.frameHeight);
      assert.equal(
        width,
        definition.frames[state] * definition.frameWidth,
        `${texture}: largura deve corresponder a ${definition.frames[state]} quadros`,
      );
      assert.equal(height, 4 * definition.frameHeight, `${texture}: quatro direções`);
    }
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

test('animações dos inimigos cobrem idle, walk, attack e death nas quatro direções', () => {
  const byKey = new Map(buildAnimationDefinitions().map((definition) => [definition.key, definition]));
  const manifestKeys = new Set(ASSET_MANIFEST.map((asset) => asset.key));
  const expectedRepeat = { idle: -1, walk: -1, attack: 0, death: 0 };

  for (const enemyConfig of Object.values(ENEMY_TYPES)) {
    for (const [row, direction] of DIRECTIONS.entries()) {
      for (const state of ENEMY_ANIMATION_STATES) {
        const frameCount = enemyConfig.frames[state];
        const definition = byKey.get(enemyAnimationKey(enemyConfig.id, state, direction));
        assert.ok(definition, `${enemyConfig.id}: ${state} ${direction}`);
        assert.equal(definition.texture, enemyTextureKey(enemyConfig.id, state));
        assert.equal(definition.start, row * frameCount);
        assert.equal(definition.end - definition.start + 1, frameCount);
        assert.equal(definition.repeat, expectedRepeat[state]);
        assert.equal(definition.frameRate, enemyConfig.animations[`${state}FrameRate`]);
        assert.ok(manifestKeys.has(definition.texture));
      }
    }
  }
});

test('animações do esqueleto mantêm os nomes e faixas históricas', () => {
  const byKey = new Map(buildAnimationDefinitions().map((definition) => [definition.key, definition]));
  const states = [
    ['idle', SKELETON_IDLE_FRAME_COUNT, -1],
    ['walk', SKELETON_WALK_FRAME_COUNT, -1],
    ['attack', SKELETON_ATTACK_FRAME_COUNT, 0],
    ['death', SKELETON_DEATH_FRAME_COUNT, 0],
  ];
  for (const direction of DIRECTIONS) {
    for (const [state, frameCount, repeat] of states) {
      const definition = byKey.get(skeletonAnimationKey(state, direction));
      assert.ok(definition, `${state} ${direction}`);
      assert.equal(definition.key, enemyAnimationKey('skeleton', state, direction));
      assert.equal(definition.texture, `skeleton_${state}`);
      assert.equal(definition.end - definition.start + 1, frameCount);
      assert.equal(definition.repeat, repeat);
    }
  }
});

test('tocha mantém a animação de chama e todas as animações usam texturas do manifesto', () => {
  const definitions = buildAnimationDefinitions();
  const byKey = new Map(definitions.map((definition) => [definition.key, definition]));
  const manifestKeys = new Set(ASSET_MANIFEST.map((asset) => asset.key));

  const torch = byKey.get('torch_flame_burn');
  assert.ok(torch);
  assert.deepEqual([torch.start, torch.end], [0, 3]);
  assert.equal(torch.texture, 'fx_torch_flame');

  for (const [key, texture] of [
    ['prop_cavewater_flow', 'prop_cavewater'],
    ['prop_lantern_burn', 'prop_lantern'],
  ]) {
    const animatedProp = byKey.get(key);
    assert.ok(animatedProp, `animação ausente: ${key}`);
    assert.equal(animatedProp.texture, texture);
    assert.deepEqual([animatedProp.start, animatedProp.end], [0, 3]);
    assert.equal(animatedProp.frameRate, 8);
    assert.equal(animatedProp.repeat, -1);
  }

  const keys = definitions.map((definition) => definition.key);
  assert.equal(new Set(keys).size, keys.length, 'chaves de animação únicas');
  for (const definition of definitions) {
    assert.ok(manifestKeys.has(definition.texture), `textura fora do manifesto: ${definition.texture}`);
    assert.ok(definition.start <= definition.end);
  }
});
