/**
 * Resolução pura de ataques corpo a corpo.
 *
 * Regras do projeto:
 * - chance de acerto = base (80) + ACC do atacante - EVA do defensor,
 *   limitada a 5%..95%;
 * - dano base = max(1, ATK - DEF);
 * - crítico só é sorteado depois de um acerto: chance = CRIT do atacante
 *   limitada a 0%..50%; dano crítico = Math.round(dano base × 1,5), mínimo 1;
 * - erro nunca causa dano nem crítico;
 * - o gerador aleatório é injetado para permitir testes determinísticos:
 *   um sorteio para acerto e, se houver acerto e chance de crítico > 0, um
 *   segundo sorteio independente para crítico.
 *
 * O ataque só é permitido entre células ortogonalmente vizinhas (alcance 1),
 * o que corresponde às quatro direções isométricas SE, SW, NE e NW.
 */

import {
  applyDamage,
  computeCritChance,
  computeCriticalDamage,
  computeDamage,
  computeHitChance,
  isDefeated,
} from './stats.js';
import { manhattanDistance } from './pathfinder.js';
import { COMBAT_CONFIG } from '../config/combatConfig.js';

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
 * @param {{atk: number, acc?: number, crit?: number}} attacker Atributos do atacante.
 * @param {{
 *   maxHp: number,
 *   hp: number,
 *   atk: number,
 *   def: number,
 *   eva: number,
 *   acc?: number,
 *   crit?: number,
 * }} defender Atributos do defensor.
 * @param {() => number} [random] Gerador em [0, 1); padrão `Math.random`.
 *   Pode ser chamado uma vez (erro ou crítico 0) ou duas (acerto com chance de
 *   crítico maior que zero).
 * @param {typeof COMBAT_CONFIG} [rules] Fórmulas/limites; padrão `COMBAT_CONFIG`.
 * @returns {Readonly<{
 *   outcome: string,
 *   hit: boolean,
 *   critical: boolean,
 *   roll: number,
 *   chance: number,
 *   critRoll: number | null,
 *   critChance: number,
 *   damage: number,
 *   hpBefore: number,
 *   hpAfter: number,
 *   defeated: boolean,
 *   defender: Readonly<object>,
 * }>}
 */
export function resolveAttack(
  attacker,
  defender,
  random = Math.random,
  rules = COMBAT_CONFIG,
) {
  if (!attacker || !Number.isFinite(attacker.atk)) {
    throw new TypeError('resolveAttack: atacante inválido.');
  }
  if (!defender || !Number.isFinite(defender.hp) || !Number.isFinite(defender.def) || !Number.isFinite(defender.eva)) {
    throw new TypeError('resolveAttack: defensor inválido.');
  }
  if (typeof random !== 'function') {
    throw new TypeError('resolveAttack: random precisa ser uma função.');
  }

  const accuracy = Number.isFinite(attacker.acc) ? attacker.acc : 0;
  const crit = Number.isFinite(attacker.crit) ? attacker.crit : 0;
  const chance = computeHitChance(accuracy, defender.eva, rules);
  const critChance = computeCritChance(crit, rules);
  const roll = random() * 100;

  if (roll >= chance) {
    return Object.freeze({
      outcome: ATTACK_OUTCOMES.MISS,
      hit: false,
      critical: false,
      roll,
      chance,
      critRoll: null,
      critChance,
      damage: 0,
      hpBefore: defender.hp,
      hpAfter: defender.hp,
      defeated: isDefeated(defender),
      defender,
    });
  }

  let critRoll = null;
  let critical = false;
  if (critChance > 0) {
    critRoll = random() * 100;
    critical = critRoll < critChance;
  }

  const baseDamage = computeDamage(attacker.atk, defender.def);
  const critMultiplier = Number.isFinite(rules?.critMultiplier)
    ? rules.critMultiplier
    : COMBAT_CONFIG.critMultiplier;
  const damage = critical
    ? computeCriticalDamage(baseDamage, critMultiplier)
    : baseDamage;
  const nextDefender = applyDamage(defender, damage);
  const defeated = isDefeated(nextDefender);
  return Object.freeze({
    outcome: defeated ? ATTACK_OUTCOMES.DEFEATED : ATTACK_OUTCOMES.HIT,
    hit: true,
    critical,
    roll,
    chance,
    critRoll,
    critChance,
    damage,
    hpBefore: defender.hp,
    hpAfter: nextDefender.hp,
    defeated,
    defender: nextDefender,
  });
}
