/**
 * Catálogo de inimigos e parâmetros de IA/visão (dados separados da lógica).
 *
 * Cada tipo descreve atributos-base (PV, ATK, DEF, EVA, ACC, CRIT, INT e MDEF
 * quando aplicável), nível-base e teto de escalonamento com crescimento por
 * atributo (`baseLevel`, `maxScalingLevel`, `growth`), recompensas (`xpReward`
 * e `gpReward`, sendo GP reservado para o sistema monetário futuro),
 * velocidade, campo de visão, comportamento de patrulha/perseguição em turnos,
 * animações, quadros por estado e dimensões visuais. Os sistemas puros
 * (`stats.js`, `enemyScaling.js`, `progression.js`, `combat.js`, `vision.js`,
 * `enemyAI.js`, `turns.js`) recebem estes dados por injeção, sem conhecer
 * Phaser nem DOM.
 *
 * O Esqueleto Comum usa sprites do pacote gratuito *Skeleton | FREE*
 * (Pixiblop, 80×80, 6 quadros) adaptadas por `tools/import_skeleton.py`. Os
 * cinco demais tipos usam sprites derivados dos pacotes gratuitos de monstros
 * de "elie automata" (ver `assets/characters/CREDITS.md`): quadros 128×128,
 * 4 direções e animações `idle`, `walk`, `attack` e `death`.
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
  baseLevel = 1,
  maxScalingLevel = baseLevel,
  stats,
  growth = {},
  xpReward,
  gpReward = 0,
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
  if (!Number.isInteger(xpReward) || xpReward < 0) {
    throw new RangeError(`xpReward inválido para o inimigo "${id}": use um inteiro não negativo.`);
  }
  if (!Number.isInteger(gpReward) || gpReward < 0) {
    throw new RangeError(`gpReward inválido para o inimigo "${id}": use um inteiro não negativo.`);
  }
  if (!Number.isInteger(baseLevel) || baseLevel < 1) {
    throw new RangeError(`baseLevel inválido para o inimigo "${id}": use um inteiro >= 1.`);
  }
  if (!Number.isInteger(maxScalingLevel) || maxScalingLevel < baseLevel) {
    throw new RangeError(
      `maxScalingLevel inválido para o inimigo "${id}": use um inteiro >= baseLevel.`,
    );
  }
  if (!growth || typeof growth !== 'object' || Array.isArray(growth)) {
    throw new TypeError(`growth inválido para o inimigo "${id}": use um objeto por atributo.`);
  }
  const frozenGrowth = Object.freeze(
    Object.fromEntries(
      Object.entries(growth).map(([field, entry]) => [field, Object.freeze({ ...entry })]),
    ),
  );
  return Object.freeze({
    id,
    name,
    baseLevel,
    maxScalingLevel,
    stats: Object.freeze({ ...stats }),
    growth: frozenGrowth,
    xpReward,
    gpReward,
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
    name: 'Esqueleto Comum',
    /** Nível-base 1 e teto de escalonamento 10 para o Esqueleto Comum. */
    baseLevel: 1,
    maxScalingLevel: 10,
    /** Atributos-base no nível 1: 35 PV, 23 ATK, 8 DEF, 5% EVA, 15% ACC, 2% CRIT, 0 INT, 0 MDEF. */
    stats: { maxHp: 35, atk: 23, def: 8, eva: 5, acc: 15, crit: 2, int: 0, mdef: 0 },
    /**
     * Crescimento por nível adicional (herói acima do nível-base, limitado ao
     * teto 10): +5 PV e +1 ATK por nível; +1 DEF a cada 2; +1 ACC a cada 3;
     * +1 EVA a cada 5. CRIT, INT e MDEF não crescem automaticamente.
     */
    growth: {
      maxHp: { amount: 5, everyLevels: 1 },
      atk: { amount: 1, everyLevels: 1 },
      def: { amount: 1, everyLevels: 2 },
      acc: { amount: 1, everyLevels: 3 },
      eva: { amount: 1, everyLevels: 5 },
    },
    /** Recompensa fixa de XP ao ser derrotado (não escala com o nível). */
    xpReward: 4,
    /** Recompensa de GP reservada para o sistema monetário futuro. */
    gpReward: 2,
    /** Duração visual de cada passo (mais lento que o herói: 0.36 s). */
    tileDurationSeconds: 0.36,
    /** Campo de visão em células lógicas (cone + alcance + linha de visão). */
    vision: { range: 8, fovDegrees: 120 },
    ai: { memoryTurns: 4 },
    animations: {
      /** 6 quadros em 1,6 s (média das durações do pacote: 3,75 fps). */
      idleFrameRate: 3.75,
      walkFrameRate: 8,
      attackFrameRate: 12,
      deathFrameRate: 8,
    },
    /** O pacote gratuito traz idle (6); as demais folhas derivam dele (6). */
    frames: { idle: 6, walk: 6, attack: 6, death: 6 },
    pick: { halfWidth: 14, top: 48, bottom: 8 },
    shadow: { offsetY: 1, width: 26, height: 9, alpha: 0.34, depthOffset: -0.1 },
    hpBar: { offsetY: -50 },
    frameWidth: 80,
    frameHeight: 80,
    /** Pivô do pacote (40, 55.5) no quadro 80×80. */
    originY: 55.5 / 80,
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

  /** Vigia do Abismo: inimigo especial de perseguição persistente. */
  abyssal_watcher: defineEnemyType({
    id: 'abyssal_watcher',
    name: 'Vigia do Abismo',
    /** Extremamente poderoso: 500 PV, 60 ATK, 30 DEF, 10% EVA, 35% ACC, 10% CRIT, 30 MDEF. */
    stats: { maxHp: 500, atk: 60, def: 30, eva: 10, acc: 35, crit: 10, int: 0, mdef: 30 },
    /** Sem escalonamento: nível fixo, não cresce com o herói. */
    baseLevel: 10,
    maxScalingLevel: 10,
    growth: {},
    /** Sem recompensas: não concede XP nem GP. */
    xpReward: 0,
    gpReward: 0,
    /** Movimento deliberado (0.45 s por célula). */
    tileDurationSeconds: 0.45,
    /** Visão ampla e persistente: alcança 12 células, cone de 150°. */
    vision: { range: 12, fovDegrees: 150 },
    /** IA especial: não abandona perseguição, memória longa, sem patrulha. */
    ai: {
      alertWaitTurns: 0,
      patrolPauseTurns: 0,
      searchPauseTurns: 0,
      memoryTurns: 999,
      patrolRetryTurns: 0,
      attackRangeCells: 1,
    },
    animations: {
      idleFrameRate: 4,
      walkFrameRate: 8,
      attackFrameRate: 12,
      deathFrameRate: 6,
    },
    frames: { idle: 6, walk: 6, attack: 8, death: 6 },
    pick: { halfWidth: 48, top: 120, bottom: 12 },
    shadow: { offsetY: 4, width: 80, height: 24, alpha: 0.45, depthOffset: -0.2 },
    hpBar: { offsetY: -140 },
    frameWidth: 256,
    frameHeight: 256,
    originY: 1.0,
  }),
});
