/**
 * Resolução pura de ataques corpo a corpo.
 *
 * Regras do projeto:
 * - dano = max(1, ATK - DEF);
 * - chance de acerto = 100% - EVA do defensor;
 * - o gerador aleatório é injetado para permitir testes determinísticos.
 *
 * O ataque só é permitido entre células ortogonalmente vizinhas (alcance 1),
 * o que corresponde às quatro direções isométricas SE, SW, NE e NW.
 */

import { applyDamage, computeDamage, computeHitChance, isDefeated } from './stats.js';
import { manhattanDistance } from './pathfinder.js';

/** Resultados possíveis de uma tentativa de ataque. */
export const ATTACK_OUTCOMES = Object.freeze({
  MISS: 'miss',
  HIT: 'hit',
  DEFEATED: 'defeated',
});

/**
 * Verifica se o alvo está ao alcance corpo a corpo (distância de Manhattan).
 *
 * @param {{x: number, y: number}} from Célula do atacante.
 * @param {{x: number, y: number}} target Célula do alvo.
 * @param {number} [range=1] Alcance máximo em células.
 * @returns {boolean} true para células distintas dentro do alcance.
 */
export function canMeleeAttack(from, target, range = 1) {
  if (!from || !target) return false;
  if (!Number.isInteger(from.x) || !Number.isInteger(from.y)) return false;
  if (!Number.isInteger(target.x) || !Number.isInteger(target.y)) return false;
  const distance = manhattanDistance(from, target);
  return distance >= 1 && distance <= range;
}

/**
 * Resolve uma tentativa de ataque sem efeitos colaterais.
 *
 * @param {{atk: number}} attacker Atributos do atacante.
 * @param {{maxHp: number, hp: number, atk: number, def: number, eva: number}} defender Atributos do defensor.
 * @param {() => number} [random] Gerador em [0, 1); padrão `Math.random`.
 * @returns {Readonly<{
 *   outcome: string,
 *   hit: boolean,
 *   roll: number,
 *   chance: number,
 *   damage: number,
 *   hpBefore: number,
 *   hpAfter: number,
 *   defeated: boolean,
 *   defender: Readonly<object>,
 * }>}
 */
export function resolveAttack(attacker, defender, random = Math.random) {
  if (!attacker || !Number.isFinite(attacker.atk)) {
    throw new TypeError('resolveAttack: atacante inválido.');
  }
  if (!defender || !Number.isFinite(defender.hp) || !Number.isFinite(defender.def) || !Number.isFinite(defender.eva)) {
    throw new TypeError('resolveAttack: defensor inválido.');
  }
  if (typeof random !== 'function') {
    throw new TypeError('resolveAttack: random precisa ser uma função.');
  }

  const chance = computeHitChance(defender.eva);
  const roll = random() * 100;

  if (roll >= chance) {
    return Object.freeze({
      outcome: ATTACK_OUTCOMES.MISS,
      hit: false,
      roll,
      chance,
      damage: 0,
      hpBefore: defender.hp,
      hpAfter: defender.hp,
      defeated: isDefeated(defender),
      defender,
    });
  }

  const damage = computeDamage(attacker.atk, defender.def);
  const nextDefender = applyDamage(defender, damage);
  const defeated = isDefeated(nextDefender);
  return Object.freeze({
    outcome: defeated ? ATTACK_OUTCOMES.DEFEATED : ATTACK_OUTCOMES.HIT,
    hit: true,
    roll,
    chance,
    damage,
    hpBefore: defender.hp,
    hpAfter: nextDefender.hp,
    defeated,
    defender: nextDefender,
  });
}
