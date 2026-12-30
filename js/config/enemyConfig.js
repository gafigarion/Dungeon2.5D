/**
 * Catálogo de inimigos e parâmetros de IA/visão (dados separados da lógica).
 *
 * Cada tipo descreve atributos (PV, ATK, DEF, EVA, ACC e CRIT), recompensa de
 * XP (`xpReward`, valores provisórios), velocidade, campo de visão,
 * comportamento de patrulha/perseguição em turnos, animações, quadros por
 * estado e dimensões visuais. Os sistemas puros (`stats.js`, `progression.js`, `combat.js`, `vision.js`,
 * `enemyAI.js`, `turns.js`) recebem estes dados por injeção, sem conhecer
 * Phaser nem DOM.
 *
 * Os cinco tipos além do esqueleto usam sprites derivados dos pacotes gratuitos
 * de monstros de "elie automata" (ver `assets/characters/CREDITS.md`): quadros
 * 128×128, 4 direções e animações `idle`, `walk`, `attack` e `death`.
 */

/** Estados de animação suportados para todo tipo de inimigo. */
export const ENEMY_ANIMATION_STATES = Object.freeze(['idle', 'walk', 'attack', 'death']);

/** Quadros por direção dos sprites derivados dos pacotes de monstros. */
const PACK_FRAMES = Object.freeze({ idle: 6, walk: 6, attack: 8, death: 6 });

/** FPS padrão das animações dos sprites derivados dos pacotes. */
const PACK_ANIMATIONS = Object.freeze({
  idleFrameRate: 6,
  walkFrameRate: 10,
  attackFrameRate: 12,
  deathFrameRate: 9,
});

/** Aparência padrão da barra de vida (imagens 36x7 e 32x3). */
const HP_BAR_DEFAULTS = Object.freeze({
  backgroundTexture: 'fx_enemy_bar_bg',
  fillTexture: 'fx_enemy_bar_fill',
  fillOffsetX: -16,
  fillWidth: 32,
  highColor: 0x7ddc7a,
  lowColor: 0xe0604f,
  lowThreshold: 0.35,
});

/** Parâmetros de IA padrão (sobrescritos por tipo quando necessário). */
const AI_DEFAULTS = Object.freeze({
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
});

/**
 * Monta um tipo de inimigo congelado, preenchendo padrões visuais/IA.
 * @param {object} options
 * @returns {object}
 */
function defineEnemyType({
  id,
  name,
  stats,
  xpReward,
  tileDurationSeconds,
  vision,
  ai = {},
  animations = PACK_ANIMATIONS,
  frames = PACK_FRAMES,
  attackAnimationSeconds = null,
  pick,
  shadow,
  hpBar = {},
  frameWidth = 128,
  frameHeight = 128,
  originY,
}) {
  if (!Number.isInteger(xpReward) || xpReward <= 0) {
    throw new RangeError(`xpReward inválido para o inimigo "${id}": use um inteiro positivo.`);
  }
  return Object.freeze({
    id,
    name,
    stats: Object.freeze({ ...stats }),
    xpReward,
    tileDurationSeconds,
    vision: Object.freeze({ ...vision }),
    ai: Object.freeze({ ...AI_DEFAULTS, ...ai }),
    animations: Object.freeze({ ...animations }),
    frames: Object.freeze({ ...frames }),
    attackAnimationSeconds:
      attackAnimationSeconds ??
      Math.round((frames.attack / animations.attackFrameRate) * 100) / 100,
    pick: Object.freeze({ ...pick }),
    shadow: Object.freeze({ ...shadow }),
    hpBar: Object.freeze({ ...HP_BAR_DEFAULTS, ...hpBar }),
    frameWidth,
    frameHeight,
    originY,
  });
}

export const ENEMY_TYPES = Object.freeze({
  skeleton: defineEnemyType({
    id: 'skeleton',
    name: 'Esqueleto',
    /** 60 PV, 10 ATK, 3 DEF, 5% EVA, 10% ACC, 3% CRIT. */
    stats: { maxHp: 60, atk: 10, def: 3, eva: 5, acc: 10, crit: 3 },
    /** Recompensa provisória de XP ao ser derrotado. */
    xpReward: 18,
    /** Duração visual de cada passo (mais lento que o herói: 0.36 s). */
    tileDurationSeconds: 0.36,
    /** Campo de visão em células lógicas (cone + alcance + linha de visão). */
    vision: { range: 8, fovDegrees: 120 },
    ai: { memoryTurns: 4 },
    animations: {
      idleFrameRate: 4,
      walkFrameRate: 7,
      attackFrameRate: 12,
      deathFrameRate: 7,
    },
    frames: { idle: 4, walk: 6, attack: 4, death: 4 },
    attackAnimationSeconds: 0.34,
    pick: { halfWidth: 16, top: 54, bottom: 8 },
    shadow: { offsetY: 1, width: 32, height: 12, alpha: 0.36, depthOffset: -0.1 },
    hpBar: { offsetY: -58 },
    frameWidth: 64,
    frameHeight: 80,
    originY: 74 / 80,
  }),

  goblin_scout: defineEnemyType({
    id: 'goblin_scout',
    name: 'Goblin Batedor',
    /** Pequeno, rápido e frágil; ágil e preciso (12% ACC, 8% CRIT). */
    stats: { maxHp: 35, atk: 8, def: 2, eva: 15, acc: 12, crit: 8 },
    /** Recompensa provisória de XP ao ser derrotado. */
    xpReward: 12,
    tileDurationSeconds: 0.26,
    vision: { range: 7, fovDegrees: 130 },
    ai: { patrolPauseTurns: 0, memoryTurns: 3 },
    pick: { halfWidth: 16, top: 42, bottom: 6 },
    shadow: { offsetY: 1, width: 26, height: 9, alpha: 0.3, depthOffset: -0.1 },
    hpBar: { offsetY: -48 },
    originY: 0.6484,
  }),

  skeleton_guard: defineEnemyType({
    id: 'skeleton_guard',
    name: 'Guarda Esqueleto',
    /** Versão mais resistente do esqueleto, disciplinada (12% ACC, 4% CRIT). */
    stats: { maxHp: 75, atk: 12, def: 5, eva: 5, acc: 12, crit: 4 },
    /** Recompensa provisória de XP ao ser derrotado. */
    xpReward: 24,
    tileDurationSeconds: 0.4,
    vision: { range: 8, fovDegrees: 120 },
    ai: { memoryTurns: 4 },
    animations: {
      idleFrameRate: 6,
      walkFrameRate: 9,
      attackFrameRate: 12,
      deathFrameRate: 8,
    },
    pick: { halfWidth: 22, top: 66, bottom: 8 },
    shadow: { offsetY: 1, width: 34, height: 12, alpha: 0.38, depthOffset: -0.1 },
    hpBar: { offsetY: -72 },
    originY: 0.7422,
  }),

  wandering_zombie: defineEnemyType({
    id: 'wandering_zombie',
    name: 'Zumbi Errante',
    /** Lento, resistente e desajeitado (6% ACC, 1% CRIT); enxerga menos e demora a desistir. */
    stats: { maxHp: 80, atk: 11, def: 4, eva: 0, acc: 6, crit: 1 },
    /** Recompensa provisória de XP ao ser derrotado. */
    xpReward: 26,
    tileDurationSeconds: 0.48,
    vision: { range: 6, fovDegrees: 100 },
    ai: { patrolPauseTurns: 2, searchPauseTurns: 2, memoryTurns: 5 },
    animations: {
      idleFrameRate: 5,
      walkFrameRate: 7,
      attackFrameRate: 11,
      deathFrameRate: 7,
    },
    attackAnimationSeconds: 0.72,
    pick: { halfWidth: 20, top: 66, bottom: 8 },
    shadow: { offsetY: 1, width: 32, height: 12, alpha: 0.36, depthOffset: -0.1 },
    hpBar: { offsetY: -72 },
    originY: 0.7383,
  }),

  corrupted_forest_wolf: defineEnemyType({
    id: 'corrupted_forest_wolf',
    name: 'Lobo Corrompido',
    /** Muito rápido, preciso e de visão ampla (15% ACC, 10% CRIT); frágil em troca. */
    stats: { maxHp: 50, atk: 12, def: 2, eva: 20, acc: 15, crit: 10 },
    /** Recompensa provisória de XP ao ser derrotado. */
    xpReward: 16,
    tileDurationSeconds: 0.24,
    vision: { range: 9, fovDegrees: 140 },
    ai: { patrolPauseTurns: 0, memoryTurns: 5 },
    animations: {
      idleFrameRate: 7,
      walkFrameRate: 13,
      attackFrameRate: 14,
      deathFrameRate: 9,
    },
    attackAnimationSeconds: 0.56,
    pick: { halfWidth: 26, top: 50, bottom: 7 },
    shadow: { offsetY: 1, width: 38, height: 11, alpha: 0.32, depthOffset: -0.1 },
    hpBar: { offsetY: -56 },
    originY: 0.6797,
  }),

  stonehide_ogre: defineEnemyType({
    id: 'stonehide_ogre',
    name: 'Ogro Pele-de-Pedra',
    /** Grande e lento: muita vida, ataque alto e defesa sólida (8% ACC, 6% CRIT). */
    stats: { maxHp: 110, atk: 15, def: 6, eva: 0, acc: 8, crit: 6 },
    /** Recompensa provisória de XP ao ser derrotado. */
    xpReward: 40,
    tileDurationSeconds: 0.55,
    vision: { range: 7, fovDegrees: 110 },
    ai: { patrolPauseTurns: 2, memoryTurns: 5 },
    animations: {
      idleFrameRate: 5,
      walkFrameRate: 7,
      attackFrameRate: 11,
      deathFrameRate: 7,
    },
    attackAnimationSeconds: 0.72,
    pick: { halfWidth: 34, top: 90, bottom: 10 },
    shadow: { offsetY: 2, width: 54, height: 17, alpha: 0.4, depthOffset: -0.1 },
    hpBar: { offsetY: -98 },
    originY: 0.8125,
  }),
});
