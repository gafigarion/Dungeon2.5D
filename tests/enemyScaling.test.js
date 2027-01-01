import test from 'node:test';
import assert from 'node:assert/strict';

import { ENEMY_TYPES } from '../js/config/enemyConfig.js';
import { COMBAT_CONFIG } from '../js/config/combatConfig.js';
import {
  ENEMY_SCALING_FIELDS,
  computeScaledEnemyStats,
  getEffectiveEnemyLevel,
  resolveEnemyScaling,
} from '../js/systems/enemyScaling.js';

/**
 * Definição sintética congelada para cenários fora do catálogo.
 * @param {object} overrides Campos que substituem os padrões.
 * @returns {object}
 */
function makeDefinition(overrides = {}) {
  return Object.freeze({
    id: 'teste',
    baseLevel: 1,
    maxScalingLevel: 10,
    stats: Object.freeze({
      maxHp: 20,
      atk: 10,
      def: 5,
      eva: 10,
      acc: 10,
      crit: 5,
      int: 1,
      mdef: 2,
    }),
    growth: Object.freeze({
      maxHp: Object.freeze({ amount: 5, everyLevels: 1 }),
      atk: Object.freeze({ amount: 1, everyLevels: 1 }),
    }),
    ...overrides,
  });
}

test('escalonamento do esqueleto nos níveis 1, 5, 8, 10, 20 e 99 segue a tabela pedida', () => {
  const skeleton = ENEMY_TYPES.skeleton;
  const expected = {
    1: { maxHp: 35, hp: 35, atk: 23, def: 8, eva: 5, acc: 15, crit: 2, int: 0, mdef: 0 },
    5: { maxHp: 55, hp: 55, atk: 27, def: 10, eva: 5, acc: 16, crit: 2, int: 0, mdef: 0 },
    8: { maxHp: 70, hp: 70, atk: 30, def: 11, eva: 6, acc: 17, crit: 2, int: 0, mdef: 0 },
    10: { maxHp: 80, hp: 80, atk: 32, def: 12, eva: 6, acc: 18, crit: 2, int: 0, mdef: 0 },
    20: { maxHp: 80, hp: 80, atk: 32, def: 12, eva: 6, acc: 18, crit: 2, int: 0, mdef: 0 },
    99: { maxHp: 80, hp: 80, atk: 32, def: 12, eva: 6, acc: 18, crit: 2, int: 0, mdef: 0 },
  };

  for (const [heroLevel, stats] of Object.entries(expected)) {
    const scaled = computeScaledEnemyStats(skeleton, Number(heroLevel));
    assert.deepEqual(scaled, stats, `herói nível ${heroLevel}`);
    assert.equal(Object.isFrozen(scaled), true, `resultado congelado no nível ${heroLevel}`);
  }
});

test('resolveEnemyScaling aplica nível-base, teto 10 e níveis adicionais', () => {
  const skeleton = ENEMY_TYPES.skeleton;
  assert.deepEqual(resolveEnemyScaling(skeleton, 1), {
    baseLevel: 1,
    maxScalingLevel: 10,
    heroLevel: 1,
    effectiveLevel: 1,
    additionalLevels: 0,
  });
  assert.deepEqual(resolveEnemyScaling(skeleton, 5), {
    baseLevel: 1,
    maxScalingLevel: 10,
    heroLevel: 5,
    effectiveLevel: 5,
    additionalLevels: 4,
  });
  assert.deepEqual(resolveEnemyScaling(skeleton, 10), {
    baseLevel: 1,
    maxScalingLevel: 10,
    heroLevel: 10,
    effectiveLevel: 10,
    additionalLevels: 9,
  });
  assert.deepEqual(resolveEnemyScaling(skeleton, 20), {
    baseLevel: 1,
    maxScalingLevel: 10,
    heroLevel: 20,
    effectiveLevel: 10,
    additionalLevels: 9,
  });
  assert.equal(getEffectiveEnemyLevel(skeleton, 1), 1);
  assert.equal(getEffectiveEnemyLevel(skeleton, 5), 5);
  assert.equal(getEffectiveEnemyLevel(skeleton, 8), 8);
  assert.equal(getEffectiveEnemyLevel(skeleton, 10), 10);
  assert.equal(getEffectiveEnemyLevel(skeleton, 20), 10);
  assert.equal(getEffectiveEnemyLevel(skeleton, 99), 10);
  assert.equal(Object.isFrozen(resolveEnemyScaling(skeleton, 5)), true);
});

test('crescimento fracionado só soma quando completa o intervalo de níveis', () => {
  const skeleton = ENEMY_TYPES.skeleton;
  // additionalLevels = heroLevel - 1 para o esqueleto (base 1).
  const cases = [
    // nível 2: +1 nível adicional → DEF 1/2, ACC 1/3, EVA 1/5 ainda não somam
    { heroLevel: 2, expected: { maxHp: 40, atk: 24, def: 8, acc: 15, eva: 5 } },
    // nível 3: +2 → DEF já soma 1
    { heroLevel: 3, expected: { maxHp: 45, atk: 25, def: 9, acc: 15, eva: 5 } },
    // nível 4: +3 → ACC já soma 1
    { heroLevel: 4, expected: { maxHp: 50, atk: 26, def: 9, acc: 16, eva: 5 } },
    // nível 6: +5 → EVA já soma 1
    { heroLevel: 6, expected: { maxHp: 60, atk: 28, def: 10, acc: 16, eva: 6 } },
    // nível 7: +6 → DEF soma 3
    { heroLevel: 7, expected: { maxHp: 65, atk: 29, def: 11, acc: 17, eva: 6 } },
    // nível 9: +8 → DEF soma 4 (8/2); ACC soma 2 (8/3); EVA soma 1 (8/5)
    { heroLevel: 9, expected: { maxHp: 75, atk: 31, def: 12, acc: 17, eva: 6 } },
  ];
  for (const { heroLevel, expected } of cases) {
    const scaled = computeScaledEnemyStats(skeleton, heroLevel);
    for (const [field, value] of Object.entries(expected)) {
      assert.equal(scaled[field], value, `nível ${heroLevel} → ${field}`);
    }
    assert.equal(scaled.crit, 2, `CRIT não cresce no nível ${heroLevel}`);
    assert.equal(scaled.int, 0, `INT não cresce no nível ${heroLevel}`);
    assert.equal(scaled.mdef, 0, `MDEF não cresce no nível ${heroLevel}`);
  }
});

test('nível-base acima do nível do herói não reduz atributos e o teto do tipo é respeitado', () => {
  const definition = makeDefinition({
    baseLevel: 3,
    maxScalingLevel: 6,
    growth: Object.freeze({
      maxHp: Object.freeze({ amount: 5, everyLevels: 1 }),
      atk: Object.freeze({ amount: 2, everyLevels: 2 }),
    }),
  });

  const atHeroOne = computeScaledEnemyStats(definition, 1);
  assert.equal(atHeroOne.maxHp, 20, 'abaixo do nível-base usa o nível-base');
  assert.equal(atHeroOne.atk, 10);
  assert.equal(getEffectiveEnemyLevel(definition, 1), 3);

  const atBase = computeScaledEnemyStats(definition, 3);
  assert.deepEqual(atBase, {
    maxHp: 20,
    hp: 20,
    atk: 10,
    def: 5,
    eva: 10,
    acc: 10,
    crit: 5,
    int: 1,
    mdef: 2,
  });

  const atFour = computeScaledEnemyStats(definition, 4);
  assert.equal(atFour.maxHp, 25);
  assert.equal(atFour.atk, 10, 'ATK cresce a cada 2 níveis adicionais');

  const atCap = computeScaledEnemyStats(definition, 6);
  assert.equal(atCap.maxHp, 35, '+3 níveis adicionais × 5');
  assert.equal(atCap.atk, 12, 'floor(3/2) × 2');

  const beyondCap = computeScaledEnemyStats(definition, 99);
  assert.deepEqual(beyondCap, atCap, 'herói acima do teto não escala além do limite');
});

test('escalonamento não altera a configuração original nem resultados anteriores', () => {
  const skeleton = ENEMY_TYPES.skeleton;
  const statsBefore = JSON.stringify(skeleton.stats);
  const growthBefore = JSON.stringify(skeleton.growth);
  const configBefore = {
    baseLevel: skeleton.baseLevel,
    maxScalingLevel: skeleton.maxScalingLevel,
    xpReward: skeleton.xpReward,
    gpReward: skeleton.gpReward,
  };

  const low = computeScaledEnemyStats(skeleton, 1);
  const high = computeScaledEnemyStats(skeleton, 10);

  assert.notDeepEqual(low, high);
  assert.equal(low.maxHp, 35, 'resultado anterior permanece um retrato imutável');
  assert.equal(high.maxHp, 80);
  assert.equal(JSON.stringify(skeleton.stats), statsBefore);
  assert.equal(JSON.stringify(skeleton.growth), growthBefore);
  assert.deepEqual(
    {
      baseLevel: skeleton.baseLevel,
      maxScalingLevel: skeleton.maxScalingLevel,
      xpReward: skeleton.xpReward,
      gpReward: skeleton.gpReward,
    },
    configBefore,
  );
  assert.equal(Object.isFrozen(skeleton.stats), true);
  assert.equal(Object.isFrozen(skeleton.growth), true);
  assert.equal(Object.isFrozen(low), true);
  assert.equal(Object.isFrozen(high), true);
});

test('outros tipos sem escalonamento mantêm exatamente os atributos-base em qualquer nível', () => {
  for (const [id, definition] of Object.entries(ENEMY_TYPES)) {
    if (id === 'skeleton' || id === 'abyssal_watcher') continue;
    assert.equal(definition.baseLevel, 1, `${id}.baseLevel`);
    assert.equal(definition.maxScalingLevel, 1, `${id}.maxScalingLevel`);
    for (const heroLevel of [1, 5, 10, 99]) {
      const scaled = computeScaledEnemyStats(definition, heroLevel);
      assert.equal(scaled.maxHp, definition.stats.maxHp, `${id} nível ${heroLevel} maxHp`);
      assert.equal(scaled.hp, definition.stats.maxHp);
      assert.equal(scaled.atk, definition.stats.atk);
      assert.equal(scaled.def, definition.stats.def);
      assert.equal(scaled.eva, definition.stats.eva);
      assert.equal(scaled.acc, definition.stats.acc);
      assert.equal(scaled.crit, definition.stats.crit);
      assert.equal(scaled.int, 0);
      assert.equal(scaled.mdef, 0);
    }
  }
});

test('limites de ACC/EVA/CRIT, piso de atributos e crescimento configurável são respeitados', () => {
  const definition = makeDefinition({
    baseLevel: 1,
    maxScalingLevel: 50,
    stats: Object.freeze({
      maxHp: 10,
      atk: 100,
      def: 0,
      eva: 95,
      acc: 98,
      crit: 45,
      int: 0,
      mdef: 0,
    }),
    growth: Object.freeze({
      maxHp: Object.freeze({ amount: 5, everyLevels: 1 }),
      atk: Object.freeze({ amount: 5, everyLevels: 1 }),
      eva: Object.freeze({ amount: 10, everyLevels: 1 }),
      acc: Object.freeze({ amount: 10, everyLevels: 1 }),
      crit: Object.freeze({ amount: 10, everyLevels: 1 }),
    }),
  });

  const scaled = computeScaledEnemyStats(definition, 2);
  assert.equal(scaled.maxHp, 15);
  assert.equal(scaled.hp, 15);
  assert.equal(scaled.atk, 105);
  assert.equal(scaled.def, 0);
  assert.equal(scaled.eva, 100, 'EVA limitada a 100');
  assert.equal(scaled.acc, 100, 'ACC limitado a 100');
  assert.equal(scaled.crit, COMBAT_CONFIG.maxCritChance, 'CRIT limitado a 50');
  assert.equal(COMBAT_CONFIG.maxCritChance, 50);
  assert.equal(scaled.int, 0);
  assert.equal(scaled.mdef, 0);

  // Sem crescimento para um atributo, ele permanece no valor-base.
  const noGrowth = makeDefinition();
  const same = computeScaledEnemyStats(noGrowth, 10);
  assert.equal(same.eva, 10);
  assert.equal(same.acc, 10);
  assert.equal(same.crit, 5);
  assert.equal(same.int, 1);
  assert.equal(same.mdef, 2);
});

test('campos de escalonamento conhecidos cobrem todos os atributos de combate', () => {
  assert.deepEqual(ENEMY_SCALING_FIELDS, [
    'maxHp',
    'atk',
    'def',
    'eva',
    'acc',
    'crit',
    'int',
    'mdef',
  ]);
  assert.equal(Object.isFrozen(ENEMY_SCALING_FIELDS), true);
});

test('nível do herói, definição, atributos-base e crescimento inválidos lançam erro', () => {
  const skeleton = ENEMY_TYPES.skeleton;
  for (const invalidLevel of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, '5', null, undefined]) {
    assert.throws(
      () => computeScaledEnemyStats(skeleton, invalidLevel),
      (error) => error instanceof TypeError || error instanceof RangeError,
      `nível inválido: ${String(invalidLevel)}`,
    );
    assert.throws(
      () => resolveEnemyScaling(skeleton, invalidLevel),
      (error) => error instanceof TypeError || error instanceof RangeError,
    );
  }

  assert.throws(() => computeScaledEnemyStats(null, 1), TypeError);
  assert.throws(() => computeScaledEnemyStats({ stats: skeleton.stats }, 1), TypeError);
  assert.throws(
    () => computeScaledEnemyStats(makeDefinition({ baseLevel: 0 }), 1),
    RangeError,
  );
  assert.throws(
    () => computeScaledEnemyStats(makeDefinition({ maxScalingLevel: 0 }), 1),
    RangeError,
  );
  assert.throws(
    () => computeScaledEnemyStats(makeDefinition({ baseLevel: 5, maxScalingLevel: 4 }), 1),
    RangeError,
  );
  assert.throws(
    () => computeScaledEnemyStats(makeDefinition({ growth: null }), 1),
    TypeError,
  );
  assert.throws(
    () => computeScaledEnemyStats(makeDefinition({ growth: [] }), 1),
    TypeError,
  );
  assert.throws(
    () =>
      computeScaledEnemyStats(
        makeDefinition({ growth: { luck: { amount: 1, everyLevels: 1 } } }),
        1,
      ),
    RangeError,
  );
  assert.throws(
    () =>
      computeScaledEnemyStats(
        makeDefinition({ growth: { atk: { amount: -1, everyLevels: 1 } } }),
        1,
      ),
    RangeError,
  );
  assert.throws(
    () =>
      computeScaledEnemyStats(
        makeDefinition({ growth: { atk: { amount: Number.NaN, everyLevels: 1 } } }),
        1,
      ),
    TypeError,
  );
  assert.throws(
    () =>
      computeScaledEnemyStats(
        makeDefinition({ growth: { atk: { amount: 1, everyLevels: 0 } } }),
        1,
      ),
    RangeError,
  );
  assert.throws(
    () =>
      computeScaledEnemyStats(
        makeDefinition({ growth: { atk: { amount: 1, everyLevels: 1.5 } } }),
        1,
      ),
    RangeError,
  );

  const missingStats = makeDefinition({
    stats: Object.freeze({ maxHp: 35, atk: 23, def: 8 }),
  });
  assert.throws(() => computeScaledEnemyStats(missingStats, 1), TypeError);

  const nanStats = makeDefinition({
    stats: Object.freeze({ maxHp: 35, atk: Number.NaN, def: 8, eva: 5, acc: 15 }),
  });
  assert.throws(() => computeScaledEnemyStats(nanStats, 1), TypeError);

  const negativeMaxHp = makeDefinition({
    stats: Object.freeze({ maxHp: 0, atk: 10, def: 5, eva: 5, acc: 10 }),
  });
  assert.throws(() => computeScaledEnemyStats(negativeMaxHp, 1), RangeError);
});
