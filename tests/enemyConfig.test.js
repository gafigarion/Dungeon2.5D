import test from 'node:test';
import assert from 'node:assert/strict';

import { ENEMY_ANIMATION_STATES, ENEMY_TYPES } from '../js/config/enemyConfig.js';
import { EnemyAI } from '../js/systems/enemyAI.js';

const MAP = { cols: 5, rows: 5, isWalkable: () => true };

test('ENEMY_TYPES reúne o esqueleto original, os cinco novos inimigos e o Vigia do Abismo', () => {
  assert.deepEqual(Object.keys(ENEMY_TYPES), [
    'skeleton',
    'goblin_scout',
    'skeleton_guard',
    'wandering_zombie',
    'corrupted_forest_wolf',
    'stonehide_ogre',
    'abyssal_watcher',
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
    assert.ok(
      Number.isInteger(stats.acc) && stats.acc >= 0 && stats.acc <= 100,
      `${key}.acc`,
    );
    assert.ok(
      Number.isInteger(stats.crit) && stats.crit >= 0 && stats.crit <= 100,
      `${key}.crit`,
    );

    // Vigia do Abismo não concede XP (xpReward: 0), demais devem ser positivos.
    if (key === 'abyssal_watcher') {
      assert.equal(definition.xpReward, 0, `${key}.xpReward deve ser 0`);
    } else {
      assert.ok(
        Number.isInteger(definition.xpReward) && definition.xpReward > 0,
        `${key}.xpReward`,
      );
    }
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
    assert.ok(definition.originY > 0 && definition.originY <= 1, `${key}.originY`);
    assert.ok(definition.pick.halfWidth > 0 && definition.pick.top > 0 && definition.pick.bottom >= 0);
    assert.ok(definition.shadow.width > 0 && definition.shadow.height > 0);
    assert.ok(definition.shadow.alpha > 0 && definition.shadow.alpha <= 1);
    assert.ok(definition.hpBar.fillWidth > 0);
    assert.equal(definition.hpBar.backgroundTexture, 'fx_enemy_bar_bg');
    assert.equal(definition.hpBar.fillTexture, 'fx_enemy_bar_fill');
  }
});

test('inimigos preservam PV/ATK/DEF/EVA e recebem ACC/CRIT moderados', () => {
  assert.deepEqual(ENEMY_TYPES.skeleton.stats, {
    maxHp: 35,
    atk: 23,
    def: 8,
    eva: 5,
    acc: 15,
    crit: 2,
    int: 0,
    mdef: 0,
  });
  const expected = Object.freeze({
    skeleton: { maxHp: 35, atk: 23, def: 8, eva: 5, acc: 15, crit: 2, int: 0, mdef: 0 },
    goblin_scout: { maxHp: 35, atk: 8, def: 2, eva: 15, acc: 12, crit: 8 },
    skeleton_guard: { maxHp: 75, atk: 12, def: 5, eva: 5, acc: 12, crit: 4 },
    wandering_zombie: { maxHp: 80, atk: 11, def: 4, eva: 0, acc: 6, crit: 1 },
    corrupted_forest_wolf: { maxHp: 50, atk: 12, def: 2, eva: 20, acc: 15, crit: 10 },
    stonehide_ogre: { maxHp: 110, atk: 15, def: 6, eva: 0, acc: 8, crit: 6 },
  });
  for (const [key, stats] of Object.entries(expected)) {
    assert.deepEqual(ENEMY_TYPES[key].stats, stats, `${key}.stats`);
    assert.ok(stats.acc >= 5 && stats.acc <= 20, `${key}.acc moderado`);
    assert.ok(stats.crit >= 0 && stats.crit <= 15, `${key}.crit moderado`);
  }
  // Vigia do Abismo tem atributos extremos (fora da faixa "moderada"); não incluído acima.

  // O lobo e o esqueleto dividem a maior precisão; o zumbi é o menos preciso.
  const regularTypes = Object.entries(ENEMY_TYPES).filter(([k]) => k !== 'abyssal_watcher');
  const accs = regularTypes.map(([, def]) => def.stats.acc);
  const crits = regularTypes.map(([, def]) => def.stats.crit);
  assert.equal(Math.max(...accs), ENEMY_TYPES.corrupted_forest_wolf.stats.acc);
  assert.equal(Math.min(...accs), ENEMY_TYPES.wandering_zombie.stats.acc);
  assert.equal(Math.max(...crits), ENEMY_TYPES.corrupted_forest_wolf.stats.crit);
});

test('esqueleto comum configura nível-base, teto 10, crescimento, XP 4 e GP 2', () => {
  const skeleton = ENEMY_TYPES.skeleton;
  assert.equal(skeleton.id, 'skeleton');
  assert.equal(skeleton.name, 'Esqueleto Comum');
  assert.equal(skeleton.baseLevel, 1);
  assert.equal(skeleton.maxScalingLevel, 10);
  assert.equal(skeleton.xpReward, 4);
  assert.equal(skeleton.gpReward, 2);
  assert.deepEqual(skeleton.growth, {
    maxHp: { amount: 5, everyLevels: 1 },
    atk: { amount: 1, everyLevels: 1 },
    def: { amount: 1, everyLevels: 2 },
    acc: { amount: 1, everyLevels: 3 },
    eva: { amount: 1, everyLevels: 5 },
  });
  assert.equal(Object.isFrozen(skeleton.growth), true);
  for (const entry of Object.values(skeleton.growth)) {
    assert.equal(Object.isFrozen(entry), true);
  }
  assert.equal(skeleton.frames.idle, 6);
  assert.equal(skeleton.frameWidth, 80);
  assert.equal(skeleton.frameHeight, 80);
  assert.equal(skeleton.originY, 55.5 / 80);

  // Os demais tipos permanecem sem escalonamento e sem GP por enquanto.
  for (const [key, definition] of Object.entries(ENEMY_TYPES)) {
    if (key === 'skeleton' || key === 'abyssal_watcher') continue;
    assert.equal(definition.baseLevel, 1, `${key}.baseLevel`);
    assert.equal(definition.maxScalingLevel, 1, `${key}.maxScalingLevel`);
    assert.deepEqual(definition.growth, {}, `${key}.growth`);
    assert.equal(definition.gpReward, 0, `${key}.gpReward`);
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
  assert.ok(goblin.stats.maxHp <= skeleton.stats.maxHp);
  assert.ok(goblin.stats.maxHp < guard.stats.maxHp);
  assert.ok(ogre.stats.maxHp > guard.stats.maxHp);
  assert.ok(ogre.stats.atk > guard.stats.atk);
  assert.ok(ogre.pick.top > guard.pick.top);
  assert.ok(ogre.hpBar.offsetY < guard.hpBar.offsetY);
  assert.ok(wolf.stats.eva > goblin.stats.eva);
});

test('EnemyAI aceita a configuração de todos os tipos de inimigo', () => {
  for (const [key, definition] of Object.entries(ENEMY_TYPES)) {
    const ai = new EnemyAI({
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
