/**
 * Parâmetros de combate, atributos e fórmulas (fonte única de configuração).
 *
 * Regras de atributos:
 * - herói: 100 PV, 15 ATK, 5 DEF, 10% EVA, 15% ACC e 5% CRIT;
 * - inimigos: atributos próprios em `enemyConfig.js` (incluem ACC e CRIT);
 * - dano base = max(1, ATK - DEF);
 * - chance de acerto = 80 + ACC do atacante - EVA do defensor, limitada a
 *   5%..95%;
 * - crítico só é sorteado depois de um acerto: chance = CRIT do atacante
 *   limitada a 0%..50%; dano crítico = Math.round(dano base × 1,5), mínimo 1.
 *
 * Valores percentuais (`eva`, `acc`, `crit`) são pontos percentuais (0..100)
 * para evitar erros de ponto flutuante nas regras e nos testes.
 */

/** Atributos-base do herói (fonte única usada pela cena e pelos testes). */
export const HERO_COMBAT_STATS = Object.freeze({
  maxHp: 100,
  atk: 15,
  def: 5,
  eva: 10,
  acc: 15,
  crit: 5,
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
