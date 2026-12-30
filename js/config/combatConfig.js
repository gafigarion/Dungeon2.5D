/**
 * Parâmetros de combate, atributos e fórmulas (fonte única de configuração).
 *
 * Regras de atributos:
 * - herói: atributos-base vêm da tabela de progressão (`progressionConfig.js`)
 *   conforme o nível; no nível 1 são 50 PV, 15 ATK, 13 DEF, 3% EVA, 15% ACC,
 *   5 INT e 5 MDEF. CRIT é independente da tabela: base fixa de 5%, acrescida
 *   apenas por equipamentos;
 * - inimigos: atributos próprios em `enemyConfig.js` (incluem ACC e CRIT);
 * - dano base = max(1, ATK - DEF);
 * - chance de acerto = 80 + ACC do atacante - EVA do defensor, limitada a
 *   5%..95%;
 * - crítico só é sorteado depois de um acerto: chance = CRIT do atacante
 *   limitada a 0%..50%; dano crítico = Math.round(dano base × 1,5), mínimo 1.
 *
 * Valores percentuais (`eva`, `acc`, `crit`) são pontos percentuais (0..100)
 * para evitar erros de ponto flutuante nas regras e nos testes. INT e MDEF
 * crescem pela tabela e aceitam bônus de equipamentos, mas ainda não têm
 * efeito em combate físico/magia nesta etapa.
 */

import { HERO_LEVEL_TABLE } from './progressionConfig.js';

/** CRIT-base do herói: independente do nível (não existe na tabela). */
export const HERO_BASE_CRIT = 5;

const HERO_LEVEL_ONE = HERO_LEVEL_TABLE[0];

/**
 * Atributos-base do herói no nível 1 (fonte única usada pela cena e pelos
 * testes); níveis superiores vêm de `HERO_LEVEL_TABLE` via `progression.js`.
 */
export const HERO_COMBAT_STATS = Object.freeze({
  maxHp: HERO_LEVEL_ONE.maxHp,
  atk: HERO_LEVEL_ONE.atk,
  def: HERO_LEVEL_ONE.def,
  eva: HERO_LEVEL_ONE.eva,
  acc: HERO_LEVEL_ONE.acc,
  crit: HERO_BASE_CRIT,
  int: HERO_LEVEL_ONE.int,
  mdef: HERO_LEVEL_ONE.mdef,
});

/** Tempos, alcances, fórmulas e efeitos visuais do combate. */
export const COMBAT_CONFIG = Object.freeze({
  /** Distância de Manhattan (em células) para atacar corpo a corpo. */
  attackRangeCells: 1,
  /** Base percentual da chance de acerto antes de ACC e EVA. */
  hitChanceBase: 80,
  /** Limite mínimo da chance de acerto (%). */
  minHitChance: 5,
  /** Limite máximo da chance de acerto (%). */
  maxHitChance: 95,
  /** Multiplicador do dano crítico (arredondado com Math.round). */
  critMultiplier: 1.5,
  /** Limite mínimo da chance de crítico (%). */
  minCritChance: 0,
  /** Limite máximo da chance de crítico (%). */
  maxCritChance: 50,
  /** Intervalo mínimo entre duas tentativas de ataque do herói (segundos). */
  heroAttackCooldownSeconds: 0.6,
  /** Duração visual da animação de ataque do herói (segundos). */
  heroAttackAnimationSeconds: 0.34,
  /** Intervalo entre recálculos da rota de aproximação do herói (segundos). */
  heroRepathSeconds: 0.35,
  /** Duração do flash avermelhado ao sofrer dano (ms). */
  hitFlashMs: 130,
  heroHitFlashMs: 170,
  /** Tremor leve da câmera quando o herói é atingido. */
  cameraShakeMs: 140,
  cameraShakeIntensity: 0.004,
  /** Duração do número/economia de combate flutuante no DOM (ms). */
  floatingTextLifetimeMs: 850,
  /** Altura (em pixels do mundo) do texto flutuante acima do alvo. */
  floatingTextOffsetY: 58,
  /** Atraso entre a morte e o início do fade do esqueleto (ms). */
  enemyCorpseFadeDelayMs: 480,
  enemyCorpseFadeMs: 420,
  /** Cores do clarão (tint FILL) ao sofrer dano. */
  heroHitTint: 0xff6b5c,
  enemyHitTint: 0xff8f70,
});
