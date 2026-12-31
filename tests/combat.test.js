import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ATTACK_OUTCOMES,
  canMeleeAttack,
  resolveAttack,
} from '../js/systems/combat.js';
import { createStats } from '../js/systems/stats.js';
import { ENEMY_TYPES } from '../js/config/enemyConfig.js';
import {
  COMBAT_CONFIG,
  HERO_COMBAT_STATS,
} from '../js/config/combatConfig.js';

const hero = createStats(HERO_COMBAT_STATS);
const skeleton = createStats(ENEMY_TYPES.skeleton.stats);

/**
 * Gerador determinístico que devolve as rolagens em sequência; repete a última
 * quando a lista termina.
 * @param {...number} values Valores em [0, 1).
 * @returns {() => number}
 */
function scriptedRandom(...values) {
  let index = 0;
  return () => {
    const value = values[Math.min(index, values.length - 1)] ?? 0;
    index += 1;
    return value;
  };
}

/**
 * Simula sempre acerto (rolagem 0) e nunca crítico (rolagem 0,999),
 * consumindo dois sorteios por ataque.
 * @param {number} [hitRoll=0]
 * @returns {() => number}
 */
function alwaysHitNoCrit(hitRoll = 0) {
  let call = 0;
  return () => {
    const value = call % 2 === 0 ? hitRoll : 0.999;
    call += 1;
    return value;
  };
}

test('ataque do herói no esqueleto acerta pela fórmula 80 + ACC - EVA e causa dano normal', () => {
  const result = resolveAttack(hero, skeleton, scriptedRandom(0, 0.99));
  assert.equal(result.outcome, ATTACK_OUTCOMES.HIT);
  assert.equal(result.hit, true);
  assert.equal(result.critical, false);
  assert.equal(result.chance, 90, '80 + 15 ACC - 5 EVA');
  assert.equal(result.critChance, 5);
  assert.equal(result.roll, 0);
  assert.equal(result.critRoll, 99);
  assert.equal(result.damage, 7, '15 ATK - 8 DEF');
  assert.equal(result.hpBefore, 35);
  assert.equal(result.hpAfter, 28);
  assert.equal(result.defeated, false);
  assert.equal(result.defender.hp, 28);
  assert.equal(skeleton.hp, 35, 'defensor original não é alterado');
  assert.equal(Object.isFrozen(result), true);
});

test('ataque do esqueleto no herói usa 80 + 15 ACC - 3 EVA e respeita a esquiva', () => {
  const hit = resolveAttack(skeleton, hero, scriptedRandom(0.5, 0.99));
  assert.equal(hit.outcome, ATTACK_OUTCOMES.HIT);
  assert.equal(hit.critical, false);
  assert.equal(hit.chance, 92, '80 + 15 ACC - 3 EVA');
  assert.equal(hit.critChance, 2);
  assert.equal(hit.damage, 10, '23 ATK - 13 DEF');
  assert.equal(hit.hpAfter, 40);

  const miss = resolveAttack(skeleton, hero, scriptedRandom(0.95, 0));
  assert.equal(miss.outcome, ATTACK_OUTCOMES.MISS);
  assert.equal(miss.hit, false);
  assert.equal(miss.critical, false);
  assert.equal(miss.chance, 92);
  assert.equal(miss.critRoll, null);
  assert.equal(miss.damage, 0);
  assert.equal(miss.hpAfter, 50);
  assert.equal(miss.defender, hero);
});

test('ACC aumenta o acerto, EVA reduz e os limites 5%..95% são respeitados', () => {
  const noAcc = createStats({ ...HERO_COMBAT_STATS, acc: 0 });
  const highAcc = createStats({ ...HERO_COMBAT_STATS, acc: 20 });
  const slowTarget = createStats({ ...HERO_COMBAT_STATS, eva: 0 });
  const evasiveTarget = createStats({ ...HERO_COMBAT_STATS, eva: 100 });

  const low = resolveAttack(noAcc, slowTarget, scriptedRandom(0.79, 0.99));
  assert.equal(low.chance, 80);
  assert.equal(low.hit, true);

  const lowMiss = resolveAttack(noAcc, slowTarget, scriptedRandom(0.8));
  assert.equal(lowMiss.chance, 80);
  assert.equal(lowMiss.hit, false);

  const cappedHigh = resolveAttack(highAcc, slowTarget, scriptedRandom(0.94, 0.99));
  assert.equal(cappedHigh.chance, 95, '80 + 20 ACC limitado a 95%');
  assert.equal(cappedHigh.hit, true);

  const cappedMiss = resolveAttack(highAcc, slowTarget, scriptedRandom(0.95));
  assert.equal(cappedMiss.chance, 95);
  assert.equal(cappedMiss.hit, false);

  const floorHit = resolveAttack(noAcc, evasiveTarget, scriptedRandom(0.0499, 0.99));
  assert.equal(floorHit.chance, 5, '80 + 0 ACC - 100 EVA limitado a 5%');
  assert.equal(floorHit.hit, true);

  const floorMiss = resolveAttack(noAcc, evasiveTarget, scriptedRandom(0.05));
  assert.equal(floorMiss.chance, 5);
  assert.equal(floorMiss.hit, false);
});

test('crítico do herói multiplica o dano base por 1,5 e arredonda', () => {
  const result = resolveAttack(hero, skeleton, scriptedRandom(0, 0.01));
  assert.equal(result.hit, true);
  assert.equal(result.critical, true);
  assert.equal(result.critChance, 5);
  assert.equal(result.critRoll, 1);
  assert.equal(result.damage, 11, 'Math.round(7 × 1,5) = 11');
  assert.equal(result.hpAfter, 24);
  assert.equal(result.outcome, ATTACK_OUTCOMES.HIT);
});

test('crítico de dano ímpar arredonda para cima e funciona para inimigos', () => {
  // Alvo com DEF 4 para o esqueleto causar dano base ímpar (23 - 4 = 19).
  const oddTarget = createStats({
    maxHp: 50,
    atk: 15,
    def: 4,
    eva: 3,
    acc: 15,
  });
  const result = resolveAttack(skeleton, oddTarget, scriptedRandom(0, 0.01));
  assert.equal(result.hit, true);
  assert.equal(result.critical, true);
  assert.equal(result.critChance, 2);
  assert.equal(result.critRoll, 1);
  assert.equal(result.damage, 29, 'Math.round(19 × 1,5) = 29');
  assert.equal(result.hpAfter, 21);
});

test('erro nunca é crítico e não sorteia o crítico', () => {
  let calls = 0;
  const random = () => {
    calls += 1;
    return calls === 1 ? 0.95 : 0;
  };
  const result = resolveAttack(hero, skeleton, random);
  assert.equal(result.outcome, ATTACK_OUTCOMES.MISS);
  assert.equal(result.hit, false);
  assert.equal(result.critical, false);
  assert.equal(result.critRoll, null);
  assert.equal(result.damage, 0);
  assert.equal(result.chance, 90);
  assert.equal(calls, 1, 'crítico não é sorteado quando o ataque erra');
});

test('CRIT 0 nunca causa crítico e não consome o segundo sorteio', () => {
  let calls = 0;
  const attacker = createStats({ ...HERO_COMBAT_STATS, crit: 0 });
  const random = () => {
    calls += 1;
    return 0;
  };
  const result = resolveAttack(attacker, skeleton, random);
  assert.equal(result.hit, true);
  assert.equal(result.critical, false);
  assert.equal(result.critChance, 0);
  assert.equal(result.critRoll, null);
  assert.equal(result.damage, 7);
  assert.equal(calls, 1);
});

test('chance de crítico máxima de 50% é respeitada e configurável', () => {
  const highCrit = createStats({ ...HERO_COMBAT_STATS, crit: 90 });

  const belowCap = resolveAttack(highCrit, skeleton, scriptedRandom(0, 0.4999));
  assert.equal(belowCap.critChance, 50, '90% limitado a 50%');
  assert.equal(belowCap.critical, true);
  assert.equal(belowCap.damage, 11);

  const atCap = resolveAttack(highCrit, skeleton, scriptedRandom(0, 0.5));
  assert.equal(atCap.critChance, 50);
  assert.equal(atCap.critical, false, 'rolagem igual à chance não é crítico');
  assert.equal(atCap.damage, 7);

  const customRules = { ...COMBAT_CONFIG, maxCritChance: 100 };
  const custom = resolveAttack(highCrit, skeleton, scriptedRandom(0, 0.89), customRules);
  assert.equal(custom.critChance, 90);
  assert.equal(custom.critical, true);
});

test('multiplicador crítico configurável é aplicado no cálculo do dano', () => {
  const customRules = { ...COMBAT_CONFIG, critMultiplier: 2 };
  const result = resolveAttack(hero, skeleton, scriptedRandom(0, 0.01), customRules);
  assert.equal(result.critical, true);
  assert.equal(result.damage, 14, '7 × 2');
});

test('dano mínimo de 1 e crítico mínimo de 2 mesmo com defesa maior que ataque', () => {
  const tank = createStats({ maxHp: 20, atk: 1, def: 99, eva: 0 });
  const normal = resolveAttack(hero, tank, scriptedRandom(0, 0.99));
  assert.equal(normal.damage, 1);
  assert.equal(normal.hpAfter, 19);

  const critical = resolveAttack(hero, tank, scriptedRandom(0, 0));
  assert.equal(critical.critical, true);
  assert.equal(critical.damage, 2, 'Math.round(1 × 1,5) = 2');
  assert.equal(critical.hpAfter, 18);
});

test('ataque que zera os PV retorna DEFEATED e nunca deixa HP negativo', () => {
  const weakHero = createStats({
    maxHp: 100,
    hp: 5,
    atk: 15,
    def: 5,
    eva: 10,
    acc: 15,
    crit: 5,
  });
  const result = resolveAttack(skeleton, weakHero, alwaysHitNoCrit());
  assert.equal(result.damage, 18, '23 ATK - 5 DEF');
  assert.equal(result.hpAfter, 0);
  assert.equal(result.defeated, true);
  assert.equal(result.outcome, ATTACK_OUTCOMES.DEFEATED);

  const dyingSkeleton = createStats({ ...ENEMY_TYPES.skeleton.stats, hp: 7 });
  const kill = resolveAttack(hero, dyingSkeleton, alwaysHitNoCrit());
  assert.equal(kill.defeated, true);
  assert.equal(kill.outcome, ATTACK_OUTCOMES.DEFEATED);

  const fragile = createStats({
    maxHp: 10,
    hp: 10,
    atk: 1,
    def: 0,
    eva: 0,
    acc: 0,
    crit: 0,
  });
  const criticalKill = resolveAttack(hero, fragile, scriptedRandom(0, 0));
  assert.equal(criticalKill.critical, true);
  assert.equal(criticalKill.damage, 23, 'Math.round(15 × 1,5) = 23');
  assert.equal(criticalKill.hpAfter, 0);
  assert.equal(criticalKill.defeated, true);
  assert.equal(criticalKill.outcome, ATTACK_OUTCOMES.DEFEATED);
});

test('herói e esqueleto se derrotam em 5 golpes sem críticos', () => {
  let enemyState = skeleton;
  let hits = 0;
  while (enemyState.hp > 0) {
    const result = resolveAttack(hero, enemyState, alwaysHitNoCrit());
    enemyState = result.defender;
    hits += 1;
    assert.ok(hits <= 20, 'combate deveria terminar');
  }
  assert.equal(hits, 5, '35 PV / 7 de dano por golpe');
  assert.equal(enemyState.hp, 0);

  let heroState = hero;
  let enemyHits = 0;
  while (heroState.hp > 0) {
    const result = resolveAttack(skeleton, heroState, alwaysHitNoCrit());
    heroState = result.defender;
    enemyHits += 1;
    assert.ok(enemyHits <= 50, 'combate deveria terminar');
  }
  assert.equal(enemyHits, 5, '50 PV / 10 de dano por golpe');
  assert.equal(heroState.hp, 0);
});

test('limite de acerto: rolagem igual à chance é esquiva', () => {
  const barelyHit = resolveAttack(hero, skeleton, scriptedRandom(0.8999, 0.99));
  assert.equal(barelyHit.hit, true);

  const exactMiss = resolveAttack(hero, skeleton, scriptedRandom(0.9));
  assert.equal(exactMiss.hit, false);
  assert.equal(exactMiss.roll, 90);
});

test('canMeleeAttack aceita apenas vizinhos ortogonais dentro do alcance', () => {
  const origin = { x: 5, y: 5 };
  for (const target of [
    { x: 6, y: 5 }, // SE
    { x: 5, y: 6 }, // SW
    { x: 5, y: 4 }, // NE
    { x: 4, y: 5 }, // NW
  ]) {
    assert.equal(canMeleeAttack(origin, target), true, `vizinho (${target.x}, ${target.y})`);
  }
  assert.equal(canMeleeAttack(origin, origin), false, 'mesma célula');
  assert.equal(canMeleeAttack(origin, { x: 6, y: 6 }), false, 'diagonal');
  assert.equal(canMeleeAttack(origin, { x: 7, y: 5 }), false, 'distância 2');
  assert.equal(canMeleeAttack(origin, { x: 7, y: 5 }, 2), true, 'alcance customizado');
  assert.equal(canMeleeAttack(null, origin), false);
  assert.equal(canMeleeAttack(origin, { x: 5.5, y: 5 }), false);
});

test('resolveAttack valida entradas e aceita atacante legado sem acc/crit', () => {
  assert.throws(() => resolveAttack(null, skeleton, () => 0), TypeError);
  assert.throws(() => resolveAttack(hero, null, () => 0), TypeError);
  assert.throws(() => resolveAttack(hero, skeleton, 0.5), TypeError);

  const legacyAttacker = { atk: 15 };
  const result = resolveAttack(legacyAttacker, skeleton, scriptedRandom(0, 0.99));
  assert.equal(result.chance, 75, 'ACC ausente conta como 0');
  assert.equal(result.critChance, 0, 'CRIT ausente conta como 0');
  assert.equal(result.hit, true);
  assert.equal(result.critical, false);
  assert.equal(result.damage, 7);
});
