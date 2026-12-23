import test from 'node:test';
import assert from 'node:assert/strict';

import {
  applyDamage,
  computeDamage,
  computeHitChance,
  createStats,
  hpFraction,
  isDefeated,
  withStatBonuses,
} from '../js/systems/stats.js';
import { ENEMY_TYPES } from '../js/config/enemyConfig.js';
import { HERO_COMBAT_STATS } from '../js/config/combatConfig.js';

test('atributos do herói e do esqueleto seguem a especificação', () => {
  const hero = createStats(HERO_COMBAT_STATS);
  assert.deepEqual(hero, { maxHp: 100, hp: 100, atk: 15, def: 5, eva: 10 });
  assert.equal(Object.isFrozen(hero), true);

  const skeleton = createStats(ENEMY_TYPES.skeleton.stats);
  assert.deepEqual(skeleton, { maxHp: 60, hp: 60, atk: 10, def: 3, eva: 5 });
});

test('createStats aceita hp inicial e rejeita valores inválidos', () => {
  const wounded = createStats({ maxHp: 50, hp: 12, atk: 4, def: 2, eva: 0 });
  assert.equal(wounded.hp, 12);

  assert.throws(() => createStats(null), TypeError);
  assert.throws(() => createStats({ maxHp: 10, atk: 1, def: 1 }), TypeError);
  assert.throws(() => createStats({ maxHp: 0, atk: 1, def: 1, eva: 0 }), RangeError);
  assert.throws(() => createStats({ maxHp: 10, atk: -1, def: 1, eva: 0 }), RangeError);
  assert.throws(() => createStats({ maxHp: 10, atk: 1, def: 1, eva: 101 }), RangeError);
  assert.throws(() => createStats({ maxHp: 10, hp: 11, atk: 1, def: 1, eva: 0 }), RangeError);
  assert.throws(() => createStats({ maxHp: 10, hp: -1, atk: 1, def: 1, eva: 0 }), RangeError);
});

test('dano é max(1, ATK - DEF)', () => {
  assert.equal(computeDamage(15, 3), 12);
  assert.equal(computeDamage(10, 5), 5);
  assert.equal(computeDamage(5, 5), 1, 'dano mínimo 1');
  assert.equal(computeDamage(1, 20), 1, 'defesa alta não zera o dano');
});

test('chance de acerto é 100% menos a evasão, limitada entre 0 e 100', () => {
  assert.equal(computeHitChance(5), 95);
  assert.equal(computeHitChance(10), 90);
  assert.equal(computeHitChance(0), 100);
  assert.equal(computeHitChance(150), 0);
  assert.equal(computeHitChance(-20), 100);
});

test('applyDamage devolve novo estado, não passa de zero e preserva o original', () => {
  const stats = createStats({ maxHp: 60, atk: 10, def: 3, eva: 5 });
  const afterHit = applyDamage(stats, 12);
  assert.equal(stats.hp, 60, 'original imutável');
  assert.equal(afterHit.hp, 48);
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

test('withStatBonuses soma bônus, preserva PV e limita defesa/evasão', () => {
  const base = createStats({ maxHp: 100, hp: 73, atk: 15, def: 5, eva: 10 });
  const armored = withStatBonuses(base, { atk: 1, def: 6, eva: -6 });
  assert.deepEqual(armored, { maxHp: 100, hp: 73, atk: 16, def: 11, eva: 4 });
  assert.equal(Object.isFrozen(armored), true);
  assert.equal(base.atk, 15, 'original preservado');

  assert.deepEqual(withStatBonuses(base, {}), base);
  assert.deepEqual(withStatBonuses(base, { atk: Number.NaN, def: 0, eva: 0 }), base);
  assert.equal(withStatBonuses(base, { eva: 200 }).eva, 100, 'evasão limitada a 100');
  assert.equal(withStatBonuses(base, { eva: -200 }).eva, 0, 'evasão limitada a 0');
  assert.equal(withStatBonuses(base, { atk: -50 }).atk, 0, 'ataque não fica negativo');
  assert.equal(withStatBonuses(base, { def: -50 }).def, 0, 'defesa não fica negativa');
  assert.throws(() => withStatBonuses(null, {}), TypeError);
  assert.deepEqual(withStatBonuses(base, { eva: Infinity }), base, 'bônus não finito é ignorado');
});
