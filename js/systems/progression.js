/**
 * Progressão pura do herói: XP acumulado, níveis de 1 a 99 e consultas à
 * tabela oficial de `progressionConfig.js`.
 *
 * O estado é imutável (`{ level, xp }`, congelado) e a XP é sempre acumulada:
 * o nível é derivado do maior limiar da tabela que a XP já alcançou. Assim,
 * uma recompensa grande pode subir vários níveis de uma vez sem perder o
 * excedente e o nível nunca passa de 99 (não existe nível 100).
 *
 * Nenhuma função aqui conhece Phaser, DOM, cenas, inventário ou atributos de
 * combate; a integração com `stats.js`/`inventory.js` é feita pela cena.
 */

import {
  HERO_LEVEL_TABLE,
  MAX_LEVEL,
  MIN_XP,
} from '../config/progressionConfig.js';

/** Campos da tabela que variam ao subir de nível (CRIT fica de fora). */
export const LEVEL_STAT_FIELDS = Object.freeze([
  'maxHp',
  'atk',
  'def',
  'acc',
  'eva',
  'int',
  'mdef',
]);

/**
 * @param {unknown} value
 * @returns {boolean} true quando o valor é um número finito e não negativo.
 */
function isNonNegativeNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

/**
 * Valida e devolve uma cópia congelada do estado de progressão.
 *
 * @param {{level: number, xp: number}} progression
 * @returns {Readonly<{level: number, xp: number}>}
 * @throws {TypeError|RangeError} Quando o formato ou os valores são inválidos.
 */
function assertProgression(progression) {
  if (!progression || typeof progression !== 'object') {
    throw new TypeError('Progressão inválida: estado ausente.');
  }
  const { level, xp } = progression;
  if (!Number.isInteger(level) || level < 1 || level > MAX_LEVEL) {
    throw new RangeError(`Progressão inválida: nível deve estar entre 1 e ${MAX_LEVEL}.`);
  }
  if (!isNonNegativeNumber(xp)) {
    throw new RangeError('Progressão inválida: xp deve ser um número finito não negativo.');
  }
  return progression;
}

/**
 * Cria o estado inicial da progressão: nível 1 com 0 XP.
 *
 * @returns {Readonly<{level: 1, xp: 0}>}
 */
export function createProgression() {
  return Object.freeze({ level: 1, xp: MIN_XP });
}

/**
 * Consulta o registro exato da tabela para um nível.
 *
 * @param {number} level Nível entre 1 e 99.
 * @returns {Readonly<{
 *   level: number,
 *   xp: number,
 *   maxHp: number,
 *   atk: number,
 *   acc: number,
 *   def: number,
 *   eva: number,
 *   int: number,
 *   mdef: number,
 *   con: number,
 *   wis: number,
 *   hit: number,
 * }>}
 * @throws {RangeError} Quando o nível está fora de 1..99.
 */
export function getLevelEntry(level) {
  if (!Number.isInteger(level) || level < 1 || level > MAX_LEVEL) {
    throw new RangeError(`Nível inválido: esperado inteiro entre 1 e ${MAX_LEVEL}.`);
  }
  return HERO_LEVEL_TABLE[level - 1];
}

/**
 * Limiar de XP acumulado necessário para alcançar o nível.
 *
 * @param {number} level Nível entre 1 e 99.
 * @returns {number}
 */
export function getXpThreshold(level) {
  return getLevelEntry(level).xp;
}

/**
 * XP acumulado necessário para o próximo nível, ou `null` no nível máximo.
 *
 * @param {number} level Nível entre 1 e 99.
 * @returns {number | null}
 */
export function getXpToNextLevel(level) {
  getLevelEntry(level);
  if (level >= MAX_LEVEL) return null;
  return HERO_LEVEL_TABLE[level].xp;
}

/**
 * Deriva o nível correspondente a uma XP acumulada (limitado a 99).
 *
 * @param {number} xp XP acumulada, finita e não negativa.
 * @returns {number} Nível entre 1 e `MAX_LEVEL`.
 * @throws {RangeError} Quando a XP é inválida.
 */
export function getLevelForXp(xp) {
  if (!isNonNegativeNumber(xp)) {
    throw new RangeError('XP inválida: esperado número finito não negativo.');
  }
  let level = 1;
  for (let index = 1; index < HERO_LEVEL_TABLE.length; index += 1) {
    if (HERO_LEVEL_TABLE[index].xp <= xp) level = HERO_LEVEL_TABLE[index].level;
    else break;
  }
  return level;
}

/**
 * Descreve o preenchimento da barra de XP no estado atual.
 *
 * No nível máximo não existe próximo requisito: `xpForNext` é `null`,
 * `fraction` é 1 e `isMaxLevel` é true.
 *
 * @param {{level: number, xp: number}} progression
 * @returns {Readonly<{
 *   level: number,
 *   xp: number,
 *   xpInLevel: number,
 *   xpSpan: number,
 *   xpForNext: number | null,
 *   xpRemaining: number,
 *   fraction: number,
 *   isMaxLevel: boolean,
 * }>}
 */
export function getXpProgress(progression) {
  const { level, xp } = assertProgression(progression);
  if (level >= MAX_LEVEL) {
    return Object.freeze({
      level,
      xp,
      xpInLevel: 0,
      xpSpan: 0,
      xpForNext: null,
      xpRemaining: 0,
      fraction: 1,
      isMaxLevel: true,
    });
  }
  const currentThreshold = HERO_LEVEL_TABLE[level - 1].xp;
  const nextThreshold = HERO_LEVEL_TABLE[level].xp;
  const span = nextThreshold - currentThreshold;
  const xpInLevel = Math.max(0, Math.min(span, xp - currentThreshold));
  const xpRemaining = Math.max(0, nextThreshold - xp);
  const fraction = span > 0 ? Math.max(0, Math.min(1, xpInLevel / span)) : 0;
  return Object.freeze({
    level,
    xp,
    xpInLevel,
    xpSpan: span,
    xpForNext: nextThreshold,
    xpRemaining,
    fraction,
    isMaxLevel: false,
  });
}

/**
 * Concede XP ao herói, subindo um ou vários níveis e preservando o excedente.
 *
 * A XP acumulada nunca diminui e continua sendo somada no nível 99, mas o
 * nível fica limitado a `MAX_LEVEL` (não existe nível 100). A quantidade deve
 * ser finita e não negativa; zero é aceito e não altera o estado.
 *
 * @param {{level: number, xp: number}} progression Estado atual.
 * @param {number} amount XP concedida (finita e >= 0).
 * @returns {Readonly<{
 *   progression: Readonly<{level: number, xp: number}>,
 *   previousLevel: number,
 *   level: number,
 *   levelsGained: number,
 *   xpBefore: number,
 *   xpAfter: number,
 *   xpGained: number,
 * }>}
 * @throws {TypeError|RangeError} Quando o estado ou a quantidade são inválidos.
 */
export function grantExperience(progression, amount) {
  const current = assertProgression(progression);
  if (typeof amount !== 'number' || !Number.isFinite(amount)) {
    throw new TypeError('grantExperience: a quantidade de XP deve ser um número finito.');
  }
  if (amount < 0) {
    throw new RangeError('grantExperience: a quantidade de XP não pode ser negativa.');
  }
  const xpAfter = current.xp + amount;
  const level = getLevelForXp(xpAfter);
  return Object.freeze({
    progression: Object.freeze({ level, xp: xpAfter }),
    previousLevel: current.level,
    level,
    levelsGained: Math.max(0, level - current.level),
    xpBefore: current.xp,
    xpAfter,
    xpGained: amount,
  });
}

/**
 * Calcula o aumento de cada atributo-base entre dois níveis (para feedback).
 * CRIT não entra porque é independente da tabela.
 *
 * @param {number} previousLevel Nível anterior (1..99).
 * @param {number} newLevel Novo nível (1..99).
 * @returns {Readonly<Record<string, number>>} Diferenças por campo de `LEVEL_STAT_FIELDS`.
 */
export function getLevelStatDeltas(previousLevel, newLevel) {
  const previous = getLevelEntry(previousLevel);
  const next = getLevelEntry(newLevel);
  const deltas = {};
  for (const field of LEVEL_STAT_FIELDS) {
    deltas[field] = next[field] - previous[field];
  }
  return Object.freeze(deltas);
}

/**
 * Concede a XP de um inimigo somente quando a derrota foi confirmada e a
 * recompensa ainda não foi paga. Estados vivos/derrotados já pagos não geram
 * XP novamente.
 *
 * @param {{level: number, xp: number}} progression Estado atual.
 * @param {{xpReward?: number}} definition Definição do inimigo (com `xpReward`).
 * @param {{defeated?: boolean, alreadyAwarded?: boolean}} [status]
 * @returns {Readonly<{
 *   progression: Readonly<{level: number, xp: number}>,
 *   awarded: boolean,
 *   xpGained: number,
 *   outcome: object | null,
 * }>}
 * @throws {TypeError|RangeError} Quando a definição não tem recompensa válida
 *   e a derrota precisaria pagar XP.
 */
export function awardDefeatExperience(
  progression,
  definition,
  { defeated = false, alreadyAwarded = false } = {},
) {
  const current = assertProgression(progression);
  if (!defeated || alreadyAwarded) {
    return Object.freeze({
      progression: current,
      awarded: false,
      xpGained: 0,
      outcome: null,
    });
  }
  const reward = definition?.xpReward;
  if (typeof reward !== 'number' || !Number.isFinite(reward)) {
    throw new TypeError('awardDefeatExperience: definição sem xpReward válido.');
  }
  if (reward < 0) {
    throw new RangeError('awardDefeatExperience: xpReward não pode ser negativo.');
  }
  if (reward === 0) {
    // Inimigo sem recompensa de XP (ex.: Vigia do Abismo)
    return Object.freeze({
      progression: current,
      awarded: false,
      xpGained: 0,
      outcome: null,
    });
  }
  const outcome = grantExperience(current, reward);
  return Object.freeze({
    progression: outcome.progression,
    awarded: true,
    xpGained: reward,
    outcome,
  });
}
