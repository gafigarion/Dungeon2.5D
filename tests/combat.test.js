import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ATTACK_OUTCOMES,
  canMeleeAttack,
  resolveAttack,
} from '../js/systems/combat.js';
import { createStats } from '../js/systems/stats.js';
import { ENEMY_TYPES } from '../js/config/enemyConfig.js';
import { HERO_COMBAT_STATS } from '../js/config/combatConfig.js';

const hero = createStats(HERO_COMBAT_STATS);
const skeleton = createStats(ENEMY_TYPES.skeleton.stats);

test('ataque do herói no esqueleto acerta, causa 12 e atualiza os PV', () => {
  const result = resolveAttack(hero, skeleton, () => 0);
  assert.equal(result.outcome, ATTACK_OUTCOMES.HIT);
  assert.equal(result.hit, true);
  assert.equal(result.chance, 95);
  assert.equal(result.roll, 0);
  assert.equal(result.damage, 12, '15 ATK - 3 DEF');
  assert.equal(result.hpBefore, 60);
  assert.equal(result.hpAfter, 48);
  assert.equal(result.defeated, false);
  assert.equal(result.defender.hp, 48);
  assert.equal(skeleton.hp, 60, 'defensor original não é alterado');
  assert.equal(Object.isFrozen(result), true);
});

test('ataque do esqueleto no herói causa 5 e respeita a evasão de 10%', () => {
  const hit = resolveAttack(skeleton, hero, () => 0.5);
  assert.equal(hit.outcome, ATTACK_OUTCOMES.HIT);
  assert.equal(hit.chance, 90);
  assert.equal(hit.damage, 5, '10 ATK - 5 DEF');
  assert.equal(hit.hpAfter, 95);

  const miss = resolveAttack(skeleton, hero, () => 0.9);
  assert.equal(miss.outcome, ATTACK_OUTCOMES.MISS);
  assert.equal(miss.hit, false);
  assert.equal(miss.chance, 90);
  assert.equal(miss.damage, 0);
  assert.equal(miss.hpAfter, 100);
  assert.equal(miss.defender, hero);
});

test('limite da evasão: rolagem igual à chance é esquiva', () => {
  const barelyHit = resolveAttack(hero, skeleton, () => 0.9499);
  assert.equal(barelyHit.hit, true);

  const exactMiss = resolveAttack(hero, skeleton, () => 0.95);
  assert.equal(exactMiss.hit, false);
  assert.equal(exactMiss.roll, 95);
});

test('dano mínimo de 1 mesmo com defesa maior que ataque', () => {
  const tank = createStats({ maxHp: 20, atk: 1, def: 99, eva: 0 });
  const result = resolveAttack(hero, tank, () => 0);
  assert.equal(result.damage, 1);
  assert.equal(result.hpAfter, 19);
});

test('ataque que zera os PV retorna DEFEATED', () => {
  const weakHero = createStats({ maxHp: 100, hp: 5, atk: 15, def: 5, eva: 10 });
  const result = resolveAttack(skeleton, weakHero, () => 0);
  assert.equal(result.damage, 5);
  assert.equal(result.hpAfter, 0);
  assert.equal(result.defeated, true);
  assert.equal(result.outcome, ATTACK_OUTCOMES.DEFEATED);

  const dyingSkeleton = createStats({ maxHp: 60, hp: 12, atk: 10, def: 3, eva: 5 });
  const kill = resolveAttack(hero, dyingSkeleton, () => 0);
  assert.equal(kill.defeated, true);
  assert.equal(kill.outcome, ATTACK_OUTCOMES.DEFEATED);
});

test('herói derrota o esqueleto em 5 golpes e o esqueleto derrota o herói em 20', () => {
  let enemyState = skeleton;
  let hits = 0;
  while (enemyState.hp > 0) {
    const result = resolveAttack(hero, enemyState, () => 0);
    enemyState = result.defender;
    hits += 1;
    assert.ok(hits <= 20, 'combate deveria terminar');
  }
  assert.equal(hits, 5);
  assert.equal(enemyState.hp, 0);

  let heroState = hero;
  let enemyHits = 0;
  while (heroState.hp > 0) {
    const result = resolveAttack(skeleton, heroState, () => 0);
    heroState = result.defender;
    enemyHits += 1;
    assert.ok(enemyHits <= 50, 'combate deveria terminar');
  }
  assert.equal(enemyHits, 20);
  assert.equal(heroState.hp, 0);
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

test('resolveAttack valida entradas', () => {
  assert.throws(() => resolveAttack(null, skeleton, () => 0), TypeError);
  assert.throws(() => resolveAttack(hero, null, () => 0), TypeError);
  assert.throws(() => resolveAttack(hero, skeleton, 0.5), TypeError);
});
