/**
 * Catálogo de inimigos e parâmetros de IA/visão (dados separados da lógica).
 *
 * Cada tipo descreve atributos, velocidade, campo de visão, comportamento de
 * patrulha/perseguição, animações e dimensões visuais. Os sistemas puros
 * (`stats.js`, `combat.js`, `vision.js`, `skeletonAI.js`) recebem estes dados
 * por injeção, sem conhecer Phaser nem DOM.
 */

export const ENEMY_TYPES = Object.freeze({
  skeleton: Object.freeze({
    id: 'skeleton',
    name: 'Esqueleto',
    /** 60 HP, 10 ATK, 3 DEF, 5% de evasão. */
    stats: Object.freeze({
      maxHp: 60,
      atk: 10,
      def: 3,
      eva: 5,
    }),
    /** Duração de cada passo do esqueleto (mais lento que o herói: 0.24 s). */
    tileDurationSeconds: 0.36,
    /** Campo de visão em células lógicas (cone + alcance + linha de visão). */
    vision: Object.freeze({
      range: 8,
      fovDegrees: 120,
    }),
    ai: Object.freeze({
      initialWaitSeconds: 0.6,
      /** Tempo parado em alerta ao avistar o herói antes de perseguir. */
      alertSeconds: 0.26,
      patrolPauseSeconds: 1.0,
      attackCooldownSeconds: 1.05,
      /** Distância ortogonal (em células) para atacar corpo a corpo. */
      attackRangeCells: 1,
      /** Por quanto tempo o esqueleto lembra da última posição vista do herói. */
      memorySeconds: 2.6,
      /** Tempo parado no último ponto conhecido antes de desistir. */
      searchPauseSeconds: 0.7,
      /** Intervalo entre recálculos de rota (perseguição/busca/retorno). */
      repathSeconds: 0.4,
      /** Intervalo entre tentativas de rota de patrulha (se algo bloquear). */
      patrolRetrySeconds: 1.0,
    }),
    animations: Object.freeze({
      idleFrameRate: 4,
      walkFrameRate: 7,
      attackFrameRate: 12,
      deathFrameRate: 7,
    }),
    attackAnimationSeconds: 0.34,
    /** Caixa de clique do esqueleto em pixels do mundo, relativa à âncora. */
    pick: Object.freeze({
      halfWidth: 16,
      top: 54,
      bottom: 8,
    }),
    shadow: Object.freeze({
      offsetY: 1,
      width: 32,
      height: 12,
      alpha: 0.36,
      depthOffset: -0.1,
    }),
    /** Barra de vida desenhada acima do esqueleto (imagens 36x7 e 32x3). */
    hpBar: Object.freeze({
      offsetY: -58,
      backgroundTexture: 'fx_enemy_bar_bg',
      fillTexture: 'fx_enemy_bar_fill',
      fillOffsetX: -16,
      fillWidth: 32,
      highColor: 0x7ddc7a,
      lowColor: 0xe0604f,
      lowThreshold: 0.35,
    }),
    /** Origem visual do sprite (mesmo quadro 64x80 do herói). */
    frameWidth: 64,
    frameHeight: 80,
    originY: 74 / 80,
  }),
});
