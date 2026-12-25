import test from 'node:test';
import assert from 'node:assert/strict';

import { ENEMY_ANIMATION_STATES, ENEMY_TYPES } from '../js/config/enemyConfig.js';
import { SkeletonAI } from '../js/systems/skeletonAI.js';

const MAP = { cols: 5, rows: 5, isWalkable: () => true };

test('ENEMY_TYPES reúne o esqueleto original e os cinco novos inimigos', () => {
  assert.deepEqual(Object.keys(ENEMY_TYPES), [
    'skeleton',
    'goblin_scout',
    'skeleton_guard',
    'wandering_zombie',
    'corrupted_forest_wolf',
    'stonehide_ogre',
  ]);
  assert.deepEqual(ENEMY_ANIMATION_STATES, ['idle', 'walk', 'attack', 'death']);

  const names = new Set();
  for (const [key, definition] of Object.entries(ENEMY_TYPES)) {
    assert.equal(definition.id, key);
    assert.equal(typeof definition.name, 'string');
    assert.ok(definition.name.length > 0);
    assert.equal(names.has(definition.name), false, `nome duplicado: ${definition.name}`);
    names.add(definition.name);

    assert.equal(Object.isFrozen(definition), true);
    for (const field of ['stats', 'vision', 'ai', 'animations', 'frames', 'pick', 'shadow', 'hpBar']) {
      assert.equal(Object.isFrozen(definition[field]), true, `${key}.${field} deve ser congelado`);
    }
  }
});

test('configurações dos inimigos têm atributos, IA, animações e caixas válidas', () => {
  for (const [key, definition] of Object.entries(ENEMY_TYPES)) {
    const { stats, vision, ai, animations, frames } = definition;

    assert.ok(stats.maxHp > 0 && Number.isInteger(stats.maxHp), `${key}.maxHp`);
    assert.ok(stats.atk >= 0 && Number.isInteger(stats.atk), `${key}.atk`);
    assert.ok(stats.def >= 0 && Number.isInteger(stats.def), `${key}.def`);
    assert.ok(stats.eva >= 0 && stats.eva <= 100, `${key}.eva`);

    assert.ok(definition.tileDurationSeconds > 0, `${key}.tileDurationSeconds`);
    assert.ok(vision.range > 0, `${key}.vision.range`);
    assert.ok(vision.fovDegrees > 0 && vision.fovDegrees <= 360, `${key}.vision.fovDegrees`);

    for (const field of [
      'alertWaitTurns',
      'patrolPauseTurns',
      'searchPauseTurns',
      'memoryTurns',
      'patrolRetryTurns',
    ]) {
      assert.ok(Number.isInteger(ai[field]) && ai[field] >= 0, `${key}.ai.${field}`);
    }
    assert.ok(Number.isInteger(ai.attackRangeCells) && ai.attackRangeCells >= 1);
    assert.ok(definition.attackAnimationSeconds > 0, `${key}.attackAnimationSeconds`);

    for (const state of ENEMY_ANIMATION_STATES) {
      assert.ok(Number.isInteger(frames[state]) && frames[state] > 0, `${key}.frames.${state}`);
      assert.ok(animations[`${state}FrameRate`] > 0, `${key}.animations.${state}FrameRate`);
    }

    assert.ok(definition.frameWidth > 0 && definition.frameHeight > 0);
    assert.ok(definition.originY > 0 && definition.originY < 1, `${key}.originY`);
    assert.ok(definition.pick.halfWidth > 0 && definition.pick.top > 0 && definition.pick.bottom >= 0);
    assert.ok(definition.shadow.width > 0 && definition.shadow.height > 0);
    assert.ok(definition.shadow.alpha > 0 && definition.shadow.alpha <= 1);
    assert.ok(definition.hpBar.fillWidth > 0);
    assert.equal(definition.hpBar.backgroundTexture, 'fx_enemy_bar_bg');
    assert.equal(definition.hpBar.fillTexture, 'fx_enemy_bar_fill');
  }
});

test('novos inimigos têm porte, velocidade e atributos coerentes com o papel', () => {
  const { goblin_scout: goblin, skeleton_guard: guard, wandering_zombie: zombie } = ENEMY_TYPES;
  const { corrupted_forest_wolf: wolf, stonehide_ogre: ogre, skeleton } = ENEMY_TYPES;

  // Sprites derivados dos pacotes usam quadros 128×128 e as mesmas contagens.
  for (const definition of [goblin, guard, zombie, wolf, ogre]) {
    assert.equal(definition.frameWidth, 128);
    assert.equal(definition.frameHeight, 128);
    assert.deepEqual(definition.frames, { idle: 6, walk: 6, attack: 8, death: 6 });
  }

  // Lobo é o mais rápido; ogro é o mais lento; goblin é o mais frágil.
  assert.ok(wolf.tileDurationSeconds < goblin.tileDurationSeconds);
  assert.ok(goblin.tileDurationSeconds < skeleton.tileDurationSeconds);
  assert.ok(skeleton.tileDurationSeconds < ogre.tileDurationSeconds);
  assert.ok(goblin.stats.maxHp < skeleton.stats.maxHp);
  assert.ok(ogre.stats.maxHp > guard.stats.maxHp);
  assert.ok(ogre.stats.atk > guard.stats.atk);
  assert.ok(ogre.pick.top > guard.pick.top);
  assert.ok(ogre.hpBar.offsetY < guard.hpBar.offsetY);
  assert.ok(wolf.stats.eva > goblin.stats.eva);
});

test('SkeletonAI aceita a configuração de todos os tipos de inimigo', () => {
  for (const [key, definition] of Object.entries(ENEMY_TYPES)) {
    const ai = new SkeletonAI({
      id: `${key}-0`,
      x: 2,
      y: 2,
      facing: 'se',
      map: MAP,
      config: definition,
    });
    assert.equal(ai.id, `${key}-0`);
    assert.equal(ai.config, definition);
    assert.equal(ai.movement.tileDuration, definition.tileDurationSeconds);
    // Um turno sem herói não lança e mantém a IA em patrulha.
    assert.deepEqual(ai.takeTurn({ hero: null }), []);
    assert.equal(ai.state, 'patrol');
  }
});
