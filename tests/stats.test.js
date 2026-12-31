import test from 'node:test';
import assert from 'node:assert/strict';

import {
  applyDamage,
  carryHpOnMaxHpIncrease,
  computeCritChance,
  computeCriticalDamage,
  computeDamage,
  computeHitChance,
  createStats,
  hpFraction,
  isDefeated,
  withStatBonuses,
} from '../js/systems/stats.js';
import { ENEMY_TYPES } from '../js/config/enemyConfig.js';
import {
  COMBAT_CONFIG,
  HERO_COMBAT_STATS,
} from '../js/config/combatConfig.js';

test('atributos do herói no nível 1 e do esqueleto seguem a especificação', () => {
  const hero = createStats(HERO_COMBAT_STATS);
  assert.deepEqual(hero, {
    maxHp: 50,
    hp: 50,
    atk: 15,
    def: 13,
    eva: 3,
    acc: 15,
    crit: 5,
    int: 5,
    mdef: 5,
  });
  assert.equal(Object.isFrozen(hero), true);

  const skeleton = createStats(ENEMY_TYPES.skeleton.stats);
  assert.deepEqual(skeleton, {
    maxHp: 35,
    hp: 35,
    atk: 23,
    def: 8,
    eva: 5,
    acc: 15,
    crit: 2,
    int: 0,
    mdef: 0,
  });
});

test('createStats aceita hp inicial, completa acc/crit ausentes com zero e rejeita valores inválidos', () => {
  const wounded = createStats({ maxHp: 50, hp: 12, atk: 4, def: 2, eva: 0 });
  assert.equal(wounded.hp, 12);
  assert.equal(wounded.acc, 0);
  assert.equal(wounded.crit, 0);
  assert.equal(wounded.int, 0);
  assert.equal(wounded.mdef, 0);

  const caster = createStats({ maxHp: 50, atk: 4, def: 2, eva: 0, int: 7, mdef: 9 });
  assert.equal(caster.int, 7);
  assert.equal(caster.mdef, 9);

  const extremes = createStats({
    maxHp: 10,
    atk: 1,
    def: 1,
    eva: 0,
    acc: 100,
    crit: 100,
  });
  assert.equal(extremes.acc, 100);
  assert.equal(extremes.crit, 100);

  assert.throws(() => createStats(null), TypeError);
  assert.throws(() => createStats({ maxHp: 10, atk: 1, def: 1 }), TypeError);
  assert.throws(() => createStats({ maxHp: 0, atk: 1, def: 1, eva: 0 }), RangeError);
  assert.throws(() => createStats({ maxHp: 10, atk: -1, def: 1, eva: 0 }), RangeError);
  assert.throws(() => createStats({ maxHp: 10, atk: 1, def: 1, eva: 101 }), RangeError);
  assert.throws(() => createStats({ maxHp: 10, hp: 11, atk: 1, def: 1, eva: 0 }), RangeError);
  assert.throws(() => createStats({ maxHp: 10, hp: -1, atk: 1, def: 1, eva: 0 }), RangeError);
  assert.throws(
    () => createStats({ maxHp: 10, atk: 1, def: 1, eva: 0, acc: -1 }),
    RangeError,
  );
  assert.throws(
    () => createStats({ maxHp: 10, atk: 1, def: 1, eva: 0, acc: 101 }),
    RangeError,
  );
  assert.throws(
    () => createStats({ maxHp: 10, atk: 1, def: 1, eva: 0, crit: -1 }),
    RangeError,
  );
  assert.throws(
    () => createStats({ maxHp: 10, atk: 1, def: 1, eva: 0, crit: 101 }),
    RangeError,
  );
  assert.throws(
    () => createStats({ maxHp: 10, atk: 1, def: 1, eva: 0, acc: Number.NaN }),
    TypeError,
  );
  assert.throws(
    () => createStats({ maxHp: 10, atk: 1, def: 1, eva: 0, crit: '5' }),
    TypeError,
  );
  assert.throws(
    () => createStats({ maxHp: 10, atk: 1, def: 1, eva: 0, int: -1 }),
    RangeError,
  );
  assert.throws(
    () => createStats({ maxHp: 10, atk: 1, def: 1, eva: 0, mdef: -1 }),
    RangeError,
  );
  assert.throws(
    () => createStats({ maxHp: 10, atk: 1, def: 1, eva: 0, int: Number.NaN }),
    TypeError,
  );
});

test('dano é max(1, ATK - DEF)', () => {
  assert.equal(computeDamage(15, 3), 12);
  assert.equal(computeDamage(10, 5), 5);
  assert.equal(computeDamage(5, 5), 1, 'dano mínimo 1');
  assert.equal(computeDamage(1, 20), 1, 'defesa alta não zera o dano');
});

test('chance de acerto é 80 + ACC - EVA, limitada entre 5% e 95%', () => {
  assert.equal(computeHitChance(15, 5), 90);
  assert.equal(computeHitChance(10, 10), 80);
  assert.equal(computeHitChance(0, 0), 80);

  // ACC aumenta o acerto; EVA reduz.
  assert.ok(computeHitChance(20, 10) > computeHitChance(5, 10));
  assert.ok(computeHitChance(15, 30) < computeHitChance(15, 5));

  // Extremos válidos (0..100) e limites configuráveis (5..95).
  assert.equal(computeHitChance(100, 0), 95, 'não passa de 95%');
  assert.equal(computeHitChance(0, 100), 5, 'não cai abaixo de 5%');
  assert.equal(computeHitChance(0, 95), 5);
  assert.equal(computeHitChance(95, 0), 95);
  assert.equal(computeHitChance(-50, 200), 5, 'extremos fora da faixa continuam limitados');
  assert.equal(computeHitChance(Number.NaN, 20), 60, 'ACC inválido conta como zero');

  // Limites configuráveis via parâmetro de regras.
  assert.equal(
    computeHitChance(0, 0, {
      hitChanceBase: 100,
      minHitChance: 0,
      maxHitChance: 100,
    }),
    100,
  );
  assert.equal(
    computeHitChance(0, 100, {
      hitChanceBase: 100,
      minHitChance: 10,
      maxHitChance: 90,
    }),
    10,
  );
  assert.equal(COMBAT_CONFIG.hitChanceBase, 80);
  assert.equal(COMBAT_CONFIG.minHitChance, 5);
  assert.equal(COMBAT_CONFIG.maxHitChance, 95);
});

test('chance de crítico é o CRIT do atacante, limitada entre 0% e 50%', () => {
  assert.equal(computeCritChance(0), 0);
  assert.equal(computeCritChance(5), 5);
  assert.equal(computeCritChance(50), 50);
  assert.equal(computeCritChance(51), 50, 'não passa de 50%');
  assert.equal(computeCritChance(100), 50);
  assert.equal(computeCritChance(-10), 0, 'não fica negativa');
  assert.equal(computeCritChance(Number.NaN), 0);

  assert.equal(
    computeCritChance(75, { minCritChance: 0, maxCritChance: 75 }),
    75,
    'limite máximo configurável',
  );
  assert.equal(COMBAT_CONFIG.minCritChance, 0);
  assert.equal(COMBAT_CONFIG.maxCritChance, 50);
  assert.equal(COMBAT_CONFIG.critMultiplier, 1.5);
});

test('dano crítico arredonda dano base × multiplicador e nunca fica abaixo de 1', () => {
  assert.equal(computeCriticalDamage(12, 1.5), 18);
  assert.equal(computeCriticalDamage(5, 1.5), 8, '7,5 arredonda para 8');
  assert.equal(computeCriticalDamage(1, 1.5), 2);
  assert.equal(computeCriticalDamage(12, 2), 24, 'multiplicador configurado');
  assert.equal(computeCriticalDamage(12), 18, 'multiplicador padrão 1,5');
  assert.equal(computeCriticalDamage(1, 0.1), 1, 'dano mínimo 1');
  assert.equal(computeCriticalDamage(-10, 1.5), 1, 'dano negativo vira mínimo 1');
  assert.equal(computeCriticalDamage(12, -2), 1, 'multiplicador negativo vira mínimo 1');
});

test('applyDamage devolve novo estado, não passa de zero e preserva o original', () => {
  const stats = createStats({ maxHp: 60, atk: 10, def: 3, eva: 5, acc: 10, crit: 3 });
  const afterHit = applyDamage(stats, 12);
  assert.equal(stats.hp, 60, 'original imutável');
  assert.equal(afterHit.hp, 48);
  assert.equal(afterHit.acc, 10, 'ACC preservado no novo estado');
  assert.equal(afterHit.crit, 3, 'CRIT preservado no novo estado');
  assert.equal(Object.isFrozen(afterHit), true);

  const dead = applyDamage(stats, 999);
  assert.equal(dead.hp, 0);
  assert.equal(isDefeated(dead), true);
  assert.equal(isDefeated(stats), false);

  assert.equal(applyDamage(stats, -5).hp, 60, 'dano negativo não cura');
  assert.equal(hpFraction(stats), 1);
  assert.equal(hpFraction(afterHit), 48 / 60);
  assert.equal(hpFraction(dead), 0);
  assert.equal(hpFraction(null), 0);
  assert.throws(() => applyDamage(null, 5), TypeError);
  assert.throws(() => applyDamage(stats, Number.NaN), TypeError);
});

test('withStatBonuses soma bônus, preserva PV e limita defesa/evasão/ACC/CRIT', () => {
  const base = createStats({
    maxHp: 100,
    hp: 73,
    atk: 15,
    def: 5,
    eva: 10,
    acc: 15,
    crit: 5,
    int: 5,
    mdef: 5,
  });
  const armored = withStatBonuses(base, {
    atk: 1,
    def: 6,
    eva: -6,
    acc: 7,
    crit: 3,
    int: 2,
    mdef: 4,
  });
  assert.deepEqual(armored, {
    maxHp: 100,
    hp: 73,
    atk: 16,
    def: 11,
    eva: 4,
    acc: 22,
    crit: 8,
    int: 7,
    mdef: 9,
  });
  assert.equal(Object.isFrozen(armored), true);
  assert.equal(base.atk, 15, 'original preservado');

  assert.deepEqual(withStatBonuses(base, {}), base);
  assert.deepEqual(withStatBonuses(base, { atk: Number.NaN, def: 0, eva: 0 }), base);
  assert.equal(withStatBonuses(base, { eva: 200 }).eva, 100, 'evasão limitada a 100');
  assert.equal(withStatBonuses(base, { eva: -200 }).eva, 0, 'evasão limitada a 0');
  assert.equal(withStatBonuses(base, { acc: 200 }).acc, 100, 'ACC limitado a 100');
  assert.equal(withStatBonuses(base, { acc: -200 }).acc, 0, 'ACC limitado a 0');
  assert.equal(withStatBonuses(base, { crit: 200 }).crit, 50, 'CRIT limitado a 50');
  assert.equal(withStatBonuses(base, { crit: -200 }).crit, 0, 'CRIT limitado a 0');
  assert.equal(withStatBonuses(base, { atk: -50 }).atk, 0, 'ataque não fica negativo');
  assert.equal(withStatBonuses(base, { def: -50 }).def, 0, 'defesa não fica negativa');
  assert.throws(() => withStatBonuses(null, {}), TypeError);
  assert.deepEqual(withStatBonuses(base, { eva: Infinity }), base, 'bônus não finito é ignorado');
  assert.deepEqual(withStatBonuses(base, { acc: Number.NaN, crit: Infinity }), base);

  // INT/MDEF aceitam bônus e nunca ficam negativos.
  assert.equal(withStatBonuses(base, { int: -50 }).int, 0);
  assert.equal(withStatBonuses(base, { mdef: -50 }).mdef, 0);
  assert.equal(withStatBonuses(base, { int: 3, mdef: 4 }).int, 8);
  assert.equal(withStatBonuses(base, { int: 3, mdef: 4 }).mdef, 9);

  // Bônus de PV máximo (maxHp ou alias hp) preservam os PV atuais e limitam
  // ao novo máximo quando o bônus é removido.
  const withHp = withStatBonuses(base, { maxHp: 20 });
  assert.equal(withHp.maxHp, 120);
  assert.equal(withHp.hp, 73, 'equipar PV não cura');
  const withAlias = withStatBonuses(base, { hp: 10 });
  assert.equal(withAlias.maxHp, 110);
  assert.equal(withAlias.hp, 73);
  const fullWithHp = withStatBonuses(
    createStats({ maxHp: 50, atk: 1, def: 1, eva: 0 }),
    { maxHp: 10 },
  );
  assert.equal(fullWithHp.maxHp, 60);
  assert.equal(fullWithHp.hp, 50);
  const damagedWithBonus = createStats({ ...withHp, hp: 115 });
  assert.equal(withStatBonuses(damagedWithBonus, { maxHp: -20 }).hp, 100);
});

test('carryHpOnMaxHpIncrease soma apenas o ganho positivo de PV máximo sem curar', () => {
  const before = createStats({ maxHp: 50, hp: 30, atk: 1, def: 1, eva: 0 });
  const after = createStats({ maxHp: 59, hp: 59, atk: 1, def: 1, eva: 0 });
  const levelled = carryHpOnMaxHpIncrease(before, after);
  assert.equal(levelled.hp, 39, '30/50 → 39/59');
  assert.equal(levelled.maxHp, 59);
  assert.equal(Object.isFrozen(levelled), true);

  const wounded = createStats({ maxHp: 50, hp: 12, atk: 1, def: 1, eva: 0 });
  assert.equal(
    carryHpOnMaxHpIncrease(wounded, after).hp,
    21,
    '12/50 → 21/59',
  );

  // Sem aumento de PV máximo, os PV atuais não mudam (nem curam).
  const same = createStats({ maxHp: 50, hp: 12, atk: 1, def: 1, eva: 0 });
  assert.equal(carryHpOnMaxHpIncrease(wounded, same).hp, 12);

  // Redução de máximo limita os PV atuais ao novo teto.
  const smaller = createStats({ maxHp: 40, hp: 40, atk: 1, def: 1, eva: 0 });
  assert.equal(carryHpOnMaxHpIncrease(before, smaller).hp, 30);
});
