/**
 * Escalonamento parcial de inimigos baseado no nível do herói.
 *
 * Cada tipo de inimigo declara sua própria configuração em `ENEMY_TYPES`
 * (`baseLevel`, `stats` base, `maxScalingLevel` e `growth` por atributo), sem
 * fórmula global rígida. O cálculo é puro e acontece apenas na criação do
 * inimigo: um inimigo já vivo nunca muda quando o herói sobe de nível, e os
 * atributos-base configurados jamais são alterados.
 *
 * Regras:
 * - `effectiveLevel = max(baseLevel, min(heroLevel, maxScalingLevel))`;
 * - `additionalLevels = effectiveLevel - baseLevel` (nunca negativo);
 * - cada atributo em `growth` soma `amount` a cada `everyLevels` níveis
 *   adicionais (`Math.floor(additionalLevels / everyLevels) * amount`);
 * - atributos sem entrada em `growth` (CRIT/INT/MDEF do esqueleto, por
 *   exemplo) não crescem automaticamente;
 * - ACC/EVA ficam limitados a 0..100 e CRIT a 0..maxCritChance (50); PV
 *   máximo nunca fica negativo; entradas inválidas (`NaN`, níveis fracionários
 *   ou ausentes) lançam erro.
 *
 * O módulo não conhece Phaser, DOM, cenas nem progressão de herói: recebe o
 * nível do herói já resolvido pela cena.
 */

import { COMBAT_CONFIG } from '../config/combatConfig.js';

/** Atributos que aceitam crescimento por nível adicional. */
export const ENEMY_SCALING_FIELDS = Object.freeze([
  'maxHp',
  'atk',
  'def',
  'eva',
  'acc',
  'crit',
  'int',
  'mdef',
]);

const REQUIRED_BASE_FIELDS = Object.freeze(['maxHp', 'atk', 'def', 'eva']);
const OPTIONAL_BASE_FIELDS = Object.freeze(['acc', 'crit', 'int', 'mdef']);

/**
 * @param {unknown} value
 * @returns {boolean} true para objeto simples (não nulo e não array).
 */
function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * @param {unknown} value
 * @param {string} label
 * @returns {number} Valor validado.
 * @throws {TypeError|RangeError} Quando não é inteiro >= 1.
 */
function assertPositiveInteger(value, label) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new TypeError(`${label} deve ser um número inteiro positivo.`);
  }
  if (!Number.isInteger(value) || value < 1) {
    throw new RangeError(`${label} deve ser um inteiro maior ou igual a 1.`);
  }
  return value;
}

/**
 * Valida os campos de nível/escalonamento de uma definição de inimigo.
 *
 * @param {unknown} definition Definição de inimigo (com `baseLevel`, `maxScalingLevel` e `growth`).
 * @returns {{baseLevel: number, maxScalingLevel: number, growth: object}}
 * @throws {TypeError|RangeError} Quando a definição ou o crescimento são inválidos.
 */
function validateScalingConfig(definition) {
  if (!isRecord(definition)) {
    throw new TypeError('Escalonamento inválido: definição do inimigo ausente.');
  }
  const baseLevel = assertPositiveInteger(
    definition.baseLevel,
    'Escalonamento inválido: baseLevel',
  );
  const maxScalingLevel = assertPositiveInteger(
    definition.maxScalingLevel,
    'Escalonamento inválido: maxScalingLevel',
  );
  if (maxScalingLevel < baseLevel) {
    throw new RangeError(
      'Escalonamento inválido: maxScalingLevel não pode ser menor que baseLevel.',
    );
  }

  const growth = definition.growth === undefined ? {} : definition.growth;
  if (!isRecord(growth)) {
    throw new TypeError('Escalonamento inválido: growth deve ser um objeto.');
  }
  for (const [field, entry] of Object.entries(growth)) {
    if (!ENEMY_SCALING_FIELDS.includes(field)) {
      throw new RangeError(`Escalonamento inválido: atributo de crescimento desconhecido "${field}".`);
    }
    if (!isRecord(entry)) {
      throw new TypeError(`Escalonamento inválido: growth.${field} deve ser um objeto.`);
    }
    const { amount, everyLevels = 1 } = entry;
    if (typeof amount !== 'number' || !Number.isFinite(amount)) {
      throw new TypeError(`Escalonamento inválido: growth.${field}.amount deve ser um número finito.`);
    }
    if (amount < 0) {
      throw new RangeError(`Escalonamento inválido: growth.${field}.amount não pode ser negativo.`);
    }
    if (typeof everyLevels !== 'number' || !Number.isFinite(everyLevels)) {
      throw new TypeError(`Escalonamento inválido: growth.${field}.everyLevels deve ser inteiro >= 1.`);
    }
    if (!Number.isInteger(everyLevels) || everyLevels < 1) {
      throw new RangeError(`Escalonamento inválido: growth.${field}.everyLevels deve ser inteiro >= 1.`);
    }
  }
  return { baseLevel, maxScalingLevel, growth };
}

/**
 * Valida o nível do herói usado como referência para o escalonamento.
 *
 * @param {unknown} heroLevel Nível do herói (inteiro >= 1; valores acima do teto são limitados por `maxScalingLevel`).
 * @returns {number}
 * @throws {TypeError|RangeError} Quando o nível é inválido.
 */
function validateHeroLevel(heroLevel) {
  if (typeof heroLevel !== 'number' || Number.isNaN(heroLevel)) {
    throw new TypeError('Escalonamento inválido: nível do herói deve ser um número.');
  }
  if (!Number.isFinite(heroLevel)) {
    throw new RangeError('Escalonamento inválido: nível do herói deve ser finito.');
  }
  if (!Number.isInteger(heroLevel) || heroLevel < 1) {
    throw new RangeError('Escalonamento inválido: nível do herói deve ser um inteiro >= 1.');
  }
  return heroLevel;
}

/**
 * Valida os atributos-base (`definition.stats`) usados no cálculo.
 *
 * @param {unknown} stats Atributos-base configurados.
 * @returns {{maxHp: number, atk: number, def: number, eva: number, acc: number, crit: number, int: number, mdef: number}}
 * @throws {TypeError|RangeError} Quando há atributo ausente, `NaN` ou fora da faixa.
 */
function validateBaseStats(stats) {
  if (!isRecord(stats)) {
    throw new TypeError('Escalonamento inválido: atributos-base ausentes.');
  }
  for (const field of REQUIRED_BASE_FIELDS) {
    if (typeof stats[field] !== 'number' || !Number.isFinite(stats[field])) {
      throw new TypeError(`Escalonamento inválido: atributo-base "${field}" inválido.`);
    }
  }
  for (const field of OPTIONAL_BASE_FIELDS) {
    if (
      stats[field] !== undefined &&
      (typeof stats[field] !== 'number' || !Number.isFinite(stats[field]))
    ) {
      throw new TypeError(`Escalonamento inválido: atributo-base "${field}" inválido.`);
    }
  }
  if (!Number.isInteger(stats.maxHp) || stats.maxHp <= 0) {
    throw new RangeError('Escalonamento inválido: maxHp base deve ser um inteiro positivo.');
  }
  if (stats.atk < 0 || stats.def < 0) {
    throw new RangeError('Escalonamento inválido: atk e def base não podem ser negativos.');
  }
  if (stats.eva < 0 || stats.acc < 0 || stats.crit < 0) {
    throw new RangeError('Escalonamento inválido: eva, acc e crit base não podem ser negativos.');
  }
  if ((stats.int ?? 0) < 0 || (stats.mdef ?? 0) < 0) {
    throw new RangeError('Escalonamento inválido: int e mdef base não podem ser negativos.');
  }
  return {
    maxHp: stats.maxHp,
    atk: stats.atk,
    def: stats.def,
    eva: stats.eva,
    acc: stats.acc ?? 0,
    crit: stats.crit ?? 0,
    int: stats.int ?? 0,
    mdef: stats.mdef ?? 0,
  };
}

/**
 * Resolve nível-base, teto, nível efetivo e níveis adicionais do escalonamento.
 *
 * O nível efetivo nunca fica abaixo do nível-base nem acima do teto do tipo;
 * o herói acima do teto não aumenta o escalonamento.
 *
 * @param {object} definition Definição do tipo de inimigo em `ENEMY_TYPES`.
 * @param {number} heroLevel Nível atual do herói (inteiro >= 1).
 * @returns {Readonly<{
 *   baseLevel: number,
 *   maxScalingLevel: number,
 *   heroLevel: number,
 *   effectiveLevel: number,
 *   additionalLevels: number,
 * }>}
 * @throws {TypeError|RangeError} Quando a definição ou o nível são inválidos.
 */
export function resolveEnemyScaling(definition, heroLevel) {
  const { baseLevel, maxScalingLevel } = validateScalingConfig(definition);
  const level = validateHeroLevel(heroLevel);
  const bounded = Math.min(level, maxScalingLevel);
  const effectiveLevel = Math.max(baseLevel, bounded);
  const additionalLevels = effectiveLevel - baseLevel;
  return Object.freeze({
    baseLevel,
    maxScalingLevel,
    heroLevel: level,
    effectiveLevel,
    additionalLevels,
  });
}

/**
 * Nível efetivo do inimigo para o nível do herói (atalho para
 * `resolveEnemyScaling(...).effectiveLevel`).
 *
 * @param {object} definition Definição do tipo de inimigo.
 * @param {number} heroLevel Nível atual do herói.
 * @returns {number} Nível efetivo entre `baseLevel` e `maxScalingLevel`.
 */
export function getEffectiveEnemyLevel(definition, heroLevel) {
  return resolveEnemyScaling(definition, heroLevel).effectiveLevel;
}

/**
 * Calcula os atributos escalonados e imutáveis de um inimigo para o nível do
 * herói, sem alterar a definição nem os atributos-base configurados.
 *
 * Deve ser chamada apenas na criação do inimigo: como o resultado é um
 * retrato do nível do herói naquele momento, inimigos já vivos não mudam
 * quando o herói sobe de nível.
 *
 * @param {object} definition Definição do tipo de inimigo (`stats`, `baseLevel`, `maxScalingLevel`, `growth`).
 * @param {number} heroLevel Nível atual do herói (inteiro >= 1).
 * @returns {Readonly<{
 *   maxHp: number,
 *   hp: number,
 *   atk: number,
 *   def: number,
 *   eva: number,
 *   acc: number,
 *   crit: number,
 *   int: number,
 *   mdef: number,
 * }>} Atributos finais congelados, com `hp` cheio (`maxHp`).
 * @throws {TypeError|RangeError} Quando a definição, o nível ou os atributos são inválidos.
 */
export function computeScaledEnemyStats(definition, heroLevel) {
  const scaling = resolveEnemyScaling(definition, heroLevel);
  const base = validateBaseStats(definition.stats);
  const { growth } = validateScalingConfig(definition);

  const bonuses = {};
  for (const field of ENEMY_SCALING_FIELDS) {
    const entry = growth[field];
    if (!entry) {
      bonuses[field] = 0;
      continue;
    }
    const everyLevels = entry.everyLevels ?? 1;
    bonuses[field] = Math.floor(scaling.additionalLevels / everyLevels) * entry.amount;
  }

  const maxHp = base.maxHp + bonuses.maxHp;
  if (!Number.isInteger(maxHp) || maxHp <= 0) {
    throw new RangeError(
      'Escalonamento inválido: maxHp resultante deve ser um inteiro positivo.',
    );
  }

  const clampPercent = (value) => Math.max(0, Math.min(100, value));
  const clampCrit = (value) => Math.max(0, Math.min(COMBAT_CONFIG.maxCritChance, value));

  return Object.freeze({
    maxHp,
    hp: maxHp,
    atk: Math.max(0, base.atk + bonuses.atk),
    def: Math.max(0, base.def + bonuses.def),
    eva: clampPercent(base.eva + bonuses.eva),
    acc: clampPercent(base.acc + bonuses.acc),
    crit: clampCrit(base.crit + bonuses.crit),
    int: Math.max(0, base.int + bonuses.int),
    mdef: Math.max(0, base.mdef + bonuses.mdef),
  });
}
