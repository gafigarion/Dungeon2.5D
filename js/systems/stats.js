/**
 * Atributos de combate e regras puras de dano, acerto, crítico, evasão e
 * pontos de vida.
 *
 * Os objetos de atributos são imutáveis: cada ataque devolve um novo objeto
 * para o defensor, o que torna o combate determinístico e fácil de testar.
 * Nenhuma função aqui conhece Phaser, DOM ou cenas.
 *
 * Fórmulas:
 * - chance de acerto = 80 + ACC do atacante - EVA do defensor (5%..95%);
 * - chance de crítico = CRIT do atacante (0%..50%);
 * - dano base = max(1, ATK - DEF);
 * - dano crítico = max(1, Math.round(dano base × multiplicador crítico)).
 */

import { COMBAT_CONFIG } from '../config/combatConfig.js';

/** Campos obrigatórios de um conjunto de atributos. */
const STAT_FIELDS = Object.freeze(['maxHp', 'atk', 'def', 'eva']);

/**
 * Campos percentuais opcionais (ausentes valem zero por compatibilidade).
 */
const OPTIONAL_PERCENT_FIELDS = Object.freeze(['acc', 'crit']);

/**
 * Campos numéricos opcionais e não negativos (INT e MDEF; ausentes valem zero
 * para manter inimigos e atributos legados válidos).
 */
const OPTIONAL_NON_NEGATIVE_FIELDS = Object.freeze(['int', 'mdef']);

/**
 * @param {number} value
 * @returns {number} Valor limitado ao intervalo 0..100.
 */
function clampPercent(value) {
  return Math.max(0, Math.min(100, value));
}

/**
 * @param {unknown} value
 * @returns {number} Bônus finito ou zero quando ausente/inválido.
 */
function bonusOrZero(value) {
  return Number.isFinite(value) ? value : 0;
}

/**
 * Valida e cria um conjunto imutável de atributos de combate.
 *
 * Regras:
 * - `maxHp` deve ser inteiro positivo;
 * - `atk`, `def`, `int` e `mdef` devem ser números finitos maiores ou iguais
 *   a zero (`int` e `mdef` ausentes contam como zero por compatibilidade);
 * - `eva`, `acc` e `crit` são percentuais (0..100); `acc` e `crit` ausentes
 *   contam como zero;
 * - `hp` (opcional) começa em `maxHp` e deve ficar entre 0 e `maxHp`.
 *
 * @param {{
 *   maxHp: number,
 *   hp?: number,
 *   atk: number,
 *   def: number,
 *   eva: number,
 *   acc?: number,
 *   crit?: number,
 *   int?: number,
 *   mdef?: number,
 * }} base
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
 * }>}
 */
export function createStats(base) {
  if (!base || typeof base !== 'object') {
    throw new TypeError('createStats: atributos ausentes.');
  }
  for (const field of STAT_FIELDS) {
    if (!Number.isFinite(base[field])) {
      throw new TypeError(`createStats: campo "${field}" inválido.`);
    }
  }
  for (const field of OPTIONAL_PERCENT_FIELDS) {
    if (base[field] !== undefined && !Number.isFinite(base[field])) {
      throw new TypeError(`createStats: campo "${field}" inválido.`);
    }
  }
  for (const field of OPTIONAL_NON_NEGATIVE_FIELDS) {
    if (base[field] !== undefined && !Number.isFinite(base[field])) {
      throw new TypeError(`createStats: campo "${field}" inválido.`);
    }
  }
  if (!Number.isInteger(base.maxHp) || base.maxHp <= 0) {
    throw new RangeError('createStats: maxHp deve ser um inteiro positivo.');
  }
  if (base.atk < 0 || base.def < 0) {
    throw new RangeError('createStats: atk e def não podem ser negativos.');
  }
  if (base.eva < 0 || base.eva > 100) {
    throw new RangeError('createStats: eva deve estar entre 0 e 100.');
  }

  const acc = base.acc ?? 0;
  const crit = base.crit ?? 0;
  const int = base.int ?? 0;
  const mdef = base.mdef ?? 0;
  if (acc < 0 || acc > 100) {
    throw new RangeError('createStats: acc deve estar entre 0 e 100.');
  }
  if (crit < 0 || crit > 100) {
    throw new RangeError('createStats: crit deve estar entre 0 e 100.');
  }
  if (int < 0 || mdef < 0) {
    throw new RangeError('createStats: int e mdef não podem ser negativos.');
  }

  const hp = base.hp ?? base.maxHp;
  if (!Number.isFinite(hp) || hp < 0 || hp > base.maxHp) {
    throw new RangeError('createStats: hp deve ficar entre 0 e maxHp.');
  }

  return Object.freeze({
    maxHp: base.maxHp,
    hp,
    atk: base.atk,
    def: base.def,
    eva: base.eva,
    acc,
    crit,
    int,
    mdef,
  });
}

/**
 * Aplica bônus de itens equipados a um conjunto de atributos.
 *
 * - `atk`, `def`, `int` e `mdef` nunca ficam negativos;
 * - `eva` e `acc` são limitadas a 0..100;
 * - `crit` é limitado entre 0 e `COMBAT_CONFIG.maxCritChance`;
 * - bônus de PV máximo (`maxHp`, com alias `hp`) somam ao máximo; os PV atuais
 *   são preservados e limitados ao novo máximo (não há cura ao equipar);
 * - campos ausentes ou não finitos em `bonuses` contam como zero.
 *
 * @param {{
 *   maxHp: number,
 *   hp: number,
 *   atk: number,
 *   def: number,
 *   eva: number,
 *   acc?: number,
 *   crit?: number,
 *   int?: number,
 *   mdef?: number,
 * }} stats
 * @param {{
 *   maxHp?: number,
 *   hp?: number,
 *   atk?: number,
 *   def?: number,
 *   eva?: number,
 *   acc?: number,
 *   crit?: number,
 *   int?: number,
 *   mdef?: number,
 * }} [bonuses]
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
 * }>} Novo estado.
 */
export function withStatBonuses(stats, bonuses = {}) {
  const base = createStats(stats);
  const bonusMaxHp =
    bonusOrZero(bonuses?.maxHp) + bonusOrZero(bonuses?.hp);
  const bonusAtk = bonusOrZero(bonuses?.atk);
  const bonusDef = bonusOrZero(bonuses?.def);
  const bonusEva = bonusOrZero(bonuses?.eva);
  const bonusAcc = bonusOrZero(bonuses?.acc);
  const bonusCrit = bonusOrZero(bonuses?.crit);
  const bonusInt = bonusOrZero(bonuses?.int);
  const bonusMdef = bonusOrZero(bonuses?.mdef);
  const maxHp = Math.max(1, base.maxHp + bonusMaxHp);
  const hp = Math.min(base.hp, maxHp);
  return createStats({
    maxHp,
    hp,
    atk: Math.max(0, base.atk + bonusAtk),
    def: Math.max(0, base.def + bonusDef),
    eva: clampPercent(base.eva + bonusEva),
    acc: clampPercent(base.acc + bonusAcc),
    crit: Math.max(
      COMBAT_CONFIG.minCritChance,
      Math.min(COMBAT_CONFIG.maxCritChance, base.crit + bonusCrit),
    ),
    int: Math.max(0, base.int + bonusInt),
    mdef: Math.max(0, base.mdef + bonusMdef),
  });
}

/**
 * Transporta os PV atuais ao subir o PV máximo (evolução de nível): os PV
 * recebem apenas o acréscimo positivo do novo máximo, sem cura total, e ficam
 * limitados ao novo máximo. Ex.: 30/50 → 39/59.
 *
 * @param {{hp: number, maxHp: number}} previousStats Estado antes do aumento.
 * @param {{hp: number, maxHp: number}} nextStats Estado já com o novo máximo.
 * @returns {Readonly<object>} Novo estado com o HP ajustado.
 */
export function carryHpOnMaxHpIncrease(previousStats, nextStats) {
  const previous = createStats(previousStats);
  const next = createStats(nextStats);
  const increase = Math.max(0, next.maxHp - previous.maxHp);
  const hp = Math.max(0, Math.min(next.maxHp, previous.hp + increase));
  return Object.freeze({ ...next, hp });
}

/**
 * Dano físico corpo a corpo base: sempre pelo menos 1 ponto.
 *
 * @param {number} atk Ataque do atacante.
 * @param {number} def Defesa do defensor.
 * @returns {number}
 */
export function computeDamage(atk, def) {
  return Math.max(1, atk - def);
}

/**
 * Chance de acerto em percentual: base configurável (80) mais ACC do
 * atacante menos EVA do defensor, limitada entre o mínimo e o máximo
 * configuráveis (5..95). Valores não finitos de ACC/EVA contam como zero.
 *
 * @param {number} acc Precisão do atacante (pontos percentuais).
 * @param {number} eva Evasão do defensor (pontos percentuais).
 * @param {{hitChanceBase?: number, minHitChance?: number, maxHitChance?: number}} [rules]
 *   Regras opcionais; campos ausentes usam `COMBAT_CONFIG`.
 * @returns {number} Chance entre `minHitChance` e `maxHitChance`.
 */
export function computeHitChance(acc, eva, rules = COMBAT_CONFIG) {
  const base = Number.isFinite(rules?.hitChanceBase)
    ? rules.hitChanceBase
    : COMBAT_CONFIG.hitChanceBase;
  const min = Number.isFinite(rules?.minHitChance)
    ? rules.minHitChance
    : COMBAT_CONFIG.minHitChance;
  const max = Number.isFinite(rules?.maxHitChance)
    ? rules.maxHitChance
    : COMBAT_CONFIG.maxHitChance;
  const accuracy = Number.isFinite(acc) ? acc : 0;
  const evasion = Number.isFinite(eva) ? eva : 0;
  return Math.max(min, Math.min(max, base + accuracy - evasion));
}

/**
 * Chance de crítico em percentual, limitada entre o mínimo e o máximo
 * configuráveis (0..50). Valores não finitos contam como zero.
 *
 * @param {number} crit Crítico do atacante (pontos percentuais).
 * @param {{minCritChance?: number, maxCritChance?: number}} [rules]
 *   Regras opcionais; campos ausentes usam `COMBAT_CONFIG`.
 * @returns {number} Chance entre `minCritChance` e `maxCritChance`.
 */
export function computeCritChance(crit, rules = COMBAT_CONFIG) {
  const min = Number.isFinite(rules?.minCritChance)
    ? rules.minCritChance
    : COMBAT_CONFIG.minCritChance;
  const max = Number.isFinite(rules?.maxCritChance)
    ? rules.maxCritChance
    : COMBAT_CONFIG.maxCritChance;
  const critical = Number.isFinite(crit) ? crit : 0;
  return Math.max(min, Math.min(max, critical));
}

/**
 * Dano crítico: arredonda `dano base × multiplicador` para o inteiro mais
 * próximo (`Math.round`, meio para cima) e garante mínimo 1. Dano negativo ou
 * multiplicador inválido nunca gera valor negativo.
 *
 * @param {number} baseDamage Dano base (normalmente já >= 1).
 * @param {number} [multiplier=COMBAT_CONFIG.critMultiplier] Multiplicador crítico.
 * @returns {number} Dano crítico inteiro, no mínimo 1.
 */
export function computeCriticalDamage(
  baseDamage,
  multiplier = COMBAT_CONFIG.critMultiplier,
) {
  const base = Number.isFinite(baseDamage) ? Math.max(0, baseDamage) : 0;
  const factor = Number.isFinite(multiplier)
    ? Math.max(0, multiplier)
    : COMBAT_CONFIG.critMultiplier;
  return Math.max(1, Math.round(base * factor));
}

/**
 * Aplica dano a um conjunto de atributos, sem deixar os PV abaixo de zero.
 *
 * @param {{
 *   maxHp: number,
 *   hp: number,
 *   atk: number,
 *   def: number,
 *   eva: number,
 *   acc?: number,
 *   crit?: number,
 * }} stats
 * @param {number} amount Dano bruto (valores negativos contam como zero).
 * @returns {Readonly<typeof stats>} Novo estado.
 */
export function applyDamage(stats, amount) {
  if (!stats || typeof stats !== 'object' || !Number.isFinite(stats.hp)) {
    throw new TypeError('applyDamage: atributos inválidos.');
  }
  if (!Number.isFinite(amount)) {
    throw new TypeError('applyDamage: dano inválido.');
  }
  const damage = Math.max(0, Math.floor(amount));
  const hp = Math.max(0, stats.hp - damage);
  return Object.freeze({ ...stats, hp });
}

/**
 * @param {{hp: number}} stats
 * @returns {boolean} true quando os PV chegaram a zero.
 */
export function isDefeated(stats) {
  return Boolean(stats) && stats.hp <= 0;
}

/**
 * Fração de vida restante (0..1), usada por barras de vida e HUD.
 *
 * @param {{hp: number, maxHp: number}} stats
 * @returns {number}
 */
export function hpFraction(stats) {
  if (!stats || !Number.isFinite(stats.maxHp) || stats.maxHp <= 0) return 0;
  return Math.max(0, Math.min(1, stats.hp / stats.maxHp));
}
