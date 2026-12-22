/**
 * Catálogo de inimigos e parâmetros de IA/visão (dados separados da lógica).
 *
 * Cada tipo descreve atributos, velocidade, campo de visão, comportamento de
 * patrulha/perseguição em turnos, animações e dimensões visuais. Os sistemas puros
 * (`stats.js`, `combat.js`, `vision.js`, `skeletonAI.js`, `turns.js`) recebem
 * estes dados por injeção, sem conhecer Phaser nem DOM.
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
    /** Duração visual de cada passo do esqueleto (mais lento que o herói: 0.36 s). */
    tileDurationSeconds: 0.36,
    /** Campo de visão em células lógicas (cone + alcance + linha de visão). */
    vision: Object.freeze({
      range: 8,
      fovDegrees: 120,
    }),
    /**
     * Parâmetros em turnos: o esqueleto só age quando o herói conclui um passo
     * (movimento) ou ataca (alvo revida; demais dão um passo de IA).
     */
    ai: Object.freeze({
      /** Turnos extras parado em alerta; entrar em alerta já consome o turno. */
      alertWaitTurns: 0,
      /** Turnos parado ao chegar a um ponto de patrulha ou concluir o retorno. */
      patrolPauseTurns: 1,
      /** Turnos investigando a última posição conhecida antes de desistir. */
      searchPauseTurns: 1,
      /** Turnos sem ver o herói até abandonar a busca. */
      memoryTurns: 4,
      /** Turnos de espera após não encontrar rota de patrulha. */
      patrolRetryTurns: 1,
      /** Distância ortogonal (em células) para atacar corpo a corpo. */
      attackRangeCells: 1,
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
