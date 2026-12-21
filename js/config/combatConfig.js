/**
 * Parâmetros de combate da Etapa 2 (herói x esqueleto).
 *
 * Os números de atributos seguem a especificação do projeto:
 * - herói: 100 HP, 15 ATK, 5 DEF, 10% de evasão;
 * - esqueleto: 60 HP, 10 ATK, 3 DEF, 5% de evasão (em `enemyConfig.js`);
 * - dano = max(1, ATK - DEF); chance de acerto = 100% - EVA do defensor.
 *
 * Valores de `eva` são percentuais (0..100) para evitar erros de ponto
 * flutuante nas regras e nos testes.
 */

/** Atributos-base do herói (fonte única usada pela cena e pelos testes). */
export const HERO_COMBAT_STATS = Object.freeze({
  maxHp: 100,
  atk: 15,
  def: 5,
  eva: 10,
});

/** Tempos, alcances e efeitos visuais do combate. */
export const COMBAT_CONFIG = Object.freeze({
  /** Distância de Manhattan (em células) para atacar corpo a corpo. */
  attackRangeCells: 1,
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
