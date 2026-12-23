/**
 * Atributos de combate e regras puras de dano, evasão e pontos de vida.
 *
 * Os objetos de atributos são imutáveis: cada ataque devolve um novo objeto
 * para o defensor, o que torna o combate determinístico e fácil de testar.
 * Nenhuma função aqui conhece Phaser, DOM ou cenas.
 */

/** Campos obrigatórios de um conjunto de atributos. */
const STAT_FIELDS = Object.freeze(['maxHp', 'atk', 'def', 'eva']);

/**
 * Valida e cria um conjunto imutável de atributos de combate.
 *
 * Regras:
 * - `maxHp` deve ser inteiro positivo;
 * - `atk` e `def` devem ser números finitos maiores ou iguais a zero;
 * - `eva` é percentual (0..100);
 * - `hp` (opcional) começa em `maxHp` e deve ficar entre 0 e `maxHp`.
 *
 * @param {{maxHp: number, hp?: number, atk: number, def: number, eva: number}} base
 * @returns {Readonly<{maxHp: number, hp: number, atk: number, def: number, eva: number}>}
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
  if (!Number.isInteger(base.maxHp) || base.maxHp <= 0) {
    throw new RangeError('createStats: maxHp deve ser um inteiro positivo.');
  }
  if (base.atk < 0 || base.def < 0) {
    throw new RangeError('createStats: atk e def não podem ser negativos.');
  }
  if (base.eva < 0 || base.eva > 100) {
    throw new RangeError('createStats: eva deve estar entre 0 e 100.');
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
  });
}

/**
 * Aplica bônus de itens equipados a um conjunto de atributos, preservando os
 * PV atuais e o máximo. `atk`/`def` nunca ficam negativos e `eva` é limitada a
 * 0..100 (itens pesados podem ter bônus negativo de evasão). Campos ausentes ou
 * não finitos em `bonuses` contam como zero.
 *
 * @param {{maxHp: number, hp: number, atk: number, def: number, eva: number}} stats
 * @param {{atk?: number, def?: number, eva?: number}} [bonuses]
 * @returns {Readonly<{maxHp: number, hp: number, atk: number, def: number, eva: number}>} Novo estado.
 */
export function withStatBonuses(stats, bonuses = {}) {
  const base = createStats(stats);
  const bonusAtk = Number.isFinite(bonuses?.atk) ? bonuses.atk : 0;
  const bonusDef = Number.isFinite(bonuses?.def) ? bonuses.def : 0;
  const bonusEva = Number.isFinite(bonuses?.eva) ? bonuses.eva : 0;
  return createStats({
    maxHp: base.maxHp,
    hp: base.hp,
    atk: Math.max(0, base.atk + bonusAtk),
    def: Math.max(0, base.def + bonusDef),
    eva: Math.max(0, Math.min(100, base.eva + bonusEva)),
  });
}

/**
 * Dano físico corpo a corpo: sempre pelo menos 1 ponto.
 *
 * @param {number} atk Ataque do atacante.
 * @param {number} def Defesa do defensor.
 * @returns {number}
 */
export function computeDamage(atk, def) {
  return Math.max(1, atk - def);
}

/**
 * Chance de acerto em percentual: 100% menos a evasão do defensor.
 *
 * @param {number} eva Evasão do defensor (0..100).
 * @returns {number} Chance entre 0 e 100.
 */
export function computeHitChance(eva) {
  return Math.max(0, Math.min(100, 100 - eva));
}

/**
 * Aplica dano a um conjunto de atributos, sem deixar os PV abaixo de zero.
 *
 * @param {{maxHp: number, hp: number, atk: number, def: number, eva: number}} stats
 * @param {number} amount Dano bruto (valores negativos contam como zero).
 * @returns {Readonly<{maxHp: number, hp: number, atk: number, def: number, eva: number}>} Novo estado.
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
