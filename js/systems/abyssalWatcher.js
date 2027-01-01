/**
 * Sistema do Vigia do Abismo: contador de turnos por andar, avisos progressivos
 * e controle de surgimento/perseguição.
 *
 * Lógica pura (sem Phaser/DOM): recebe eventos de turno consumido e decide
 * quando emitir avisos, despertar e fazer surgir o Vigia.
 */

import { ENEMY_TYPES } from '../config/enemyConfig.js';
import { DIRECTION_DELTAS } from './directions.js';
import { hasLineOfSight } from './vision.js';

/** Identificador do inimigo especial. */
export const ABYSSAL_WATCHER_TYPE = 'abyssal_watcher';

/** Chaves dos avisos progressivos (para evitar duplicação). */
export const WARNING_KEYS = Object.freeze([
  'first',   // turno 100
  'second',  // turno 125
  'final',   // turno 140
  'awakening', // turno 150
  'spawn',   // turno 155
]);

/** Configuração padrão do sistema do Vigia. */
export const ABYSSAL_WATCHER_CONFIG = Object.freeze({
  /** Turnos para cada aviso/surgimento. */
  warningTurns: Object.freeze({
    first: 100,
    second: 125,
    final: 140,
    awakening: 150,
    spawn: 155,
  }),
  /** Mensagens dos avisos (ordem: first, second, final, awakening, spawn). */
  messages: Object.freeze([
    'Você escuta correntes sendo arrastadas nas profundezas...',
    'O ar fica pesado. Algo parece observar seus movimentos...',
    'Uma presença terrível se aproxima. É melhor encontrar a saída!',
    'O VIGIA DO ABISMO DESPERTOU!',
    'ELE SABE QUE VOCÊ ESTÁ AQUI!',
  ]),
  /** Habilita/desabilita o sistema. */
  enabled: true,
  /** Nível fixo do Vigia (não usa escalonamento). */
  fixedLevel: 10,
});

/** Estado imutável do sistema do Vigia. */
export function createAbyssalWatcherState(config = ABYSSAL_WATCHER_CONFIG) {
  return Object.freeze({
    config: Object.freeze({ ...config }),
    turnCount: 0,
    warningsShown: Object.freeze({}),
    awakened: false,
    spawned: false,
    watcherId: null,
    pendingSpawn: false,
    currentFloor: 0,
  });
}

/**
 * Verifica se o sistema está habilitado.
 * @param {ReturnType<typeof createAbyssalWatcherState>} state
 * @returns {boolean}
 */
export function isEnabled(state) {
  return Boolean(state?.config?.enabled);
}

/**
 * Reinicia o estado para um novo andar.
 * @param {ReturnType<typeof createAbyssalWatcherState>} state
 * @param {number} floorNumber Número do novo andar (1-based).
 * @returns {ReturnType<typeof createAbyssalWatcherState>}
 */
export function resetForNewFloor(state, floorNumber = 1) {
  if (!state) return createAbyssalWatcherState({ currentFloor: floorNumber });
  return Object.freeze({
    ...state,
    turnCount: 0,
    warningsShown: Object.freeze({}),
    awakened: false,
    spawned: false,
    watcherId: null,
    pendingSpawn: false,
    currentFloor: floorNumber,
  });
}

/**
 * Incrementa o contador de turnos e processa eventos.
 * Deve ser chamado uma única vez por turno consumido pelo herói.
 *
 * @param {ReturnType<typeof createAbyssalWatcherState>} state
 * @param {object} context Contexto do turno: { heroCell, map, enemies, rng? }
 * @returns {{ newState: ReturnType<typeof createAbyssalWatcherState>, events: Array<{type: string, message?: string, watcherId?: string}> }}
 */
export function advanceTurn(state, context) {
  if (!isEnabled(state)) {
    return { newState: state, events: [] };
  }

  const config = state.config;
  const newTurnCount = state.turnCount + 1;
  const events = [];

  // Verifica cada limiar de aviso/surgimento
  const thresholds = [
    { key: 'first', turn: config.warningTurns.first, msgIndex: 0 },
    { key: 'second', turn: config.warningTurns.second, msgIndex: 1 },
    { key: 'final', turn: config.warningTurns.final, msgIndex: 2 },
    { key: 'awakening', turn: config.warningTurns.awakening, msgIndex: 3 },
    { key: 'spawn', turn: config.warningTurns.spawn, msgIndex: 4 },
  ];

  const newWarningsShown = { ...state.warningsShown };

  for (const threshold of thresholds) {
    const alreadyShown = state.warningsShown[threshold.key];
    const shouldTrigger = newTurnCount >= threshold.turn && !alreadyShown;

    if (shouldTrigger) {
      newWarningsShown[threshold.key] = true;
      events.push({
        type: threshold.key === 'spawn' ? 'watcher_spawn' : 'warning',
        key: threshold.key,
        message: config.messages[threshold.msgIndex],
        turn: newTurnCount,
      });
    }
  }

  // Se atingiu o turno de surgimento e ainda não spawnou, marca como pendente
  let pendingSpawn = state.pendingSpawn;
  let awakened = state.awakened;
  let watcherId = state.watcherId;
  let spawned = state.spawned;

  if (newTurnCount >= config.warningTurns.awakening) {
    awakened = true;
  }

  if (newTurnCount >= config.warningTurns.spawn && !state.spawned && !state.pendingSpawn) {
    pendingSpawn = true;
    awakened = true;
  }

  const newState = Object.freeze({
    ...state,
    turnCount: newTurnCount,
    warningsShown: Object.freeze(newWarningsShown),
    awakened,
    spawned,
    watcherId,
    pendingSpawn,
  });

  return { newState, events };
}

/** Distância de Manhattan entre duas células. */
function manhattan(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

/**
 * Coleta todas as células transitáveis conectadas à célula inicial (mesma
 * componente conexa por vizinhança ortogonal).
 * @param {{cols: number, rows: number, isWalkable: (x: number, y: number) => boolean}} map
 * @param {{x: number, y: number}} start
 * @returns {Set<string>}
 */
function collectReachableCells(map, start) {
  const reachable = new Set();
  if (!start || !map.isWalkable(start.x, start.y)) return reachable;

  const startKey = `${start.x},${start.y}`;
  reachable.add(startKey);
  const queue = [{ x: start.x, y: start.y }];

  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head];
    for (const delta of Object.values(DIRECTION_DELTAS)) {
      const nx = cell.x + delta.x;
      const ny = cell.y + delta.y;
      if (nx < 0 || ny < 0 || nx >= map.cols || ny >= map.rows) continue;
      const key = `${nx},${ny}`;
      if (reachable.has(key)) continue;
      if (!map.isWalkable(nx, ny)) continue;
      reachable.add(key);
      queue.push({ x: nx, y: ny });
    }
  }
  return reachable;
}

/**
 * Tenta fazer o Vigia surgir no mapa.
 *
 * Regras de escolha:
 * - só considera células transitáveis, não ocupadas por inimigos vivos, fora da
 *   célula do herói, fora do selo de saída e conectadas (alcançáveis) ao herói;
 * - entre as válidas, prioriza as que estão fora da visão do herói e, depois,
 *   as mais distantes (empate resolvido de forma determinística pela grade);
 * - se não houver nenhuma célula válida, mantém `pendingSpawn` e tenta de novo
 *   nos turnos seguintes (sem repetir o aviso, que é controlado pelo estado).
 *
 * @param {ReturnType<typeof createAbyssalWatcherState>} state
 * @param {{
 *   heroCell: {x: number, y: number},
 *   map: {cols: number, rows: number, exit?: ({x: number, y: number} | null), isWalkable: (x: number, y: number) => boolean},
 *   enemies?: Array<{ai: {alive: boolean, cell: {x: number, y: number}}}>,
 *   isVisibleToHero?: ((x: number, y: number) => boolean) | null,
 *   heroVisionRange?: number,
 *   exitCell?: ({x: number, y: number} | null),
 *   rng?: () => number,
 * }} context
 * @returns {{ newState: ReturnType<typeof createAbyssalWatcherState>, spawnCell: {x: number, y: number} | null }}
 */
export function trySpawnWatcher(state, context) {
  if (!state.pendingSpawn || state.spawned) {
    return { newState: state, spawnCell: null };
  }

  const {
    heroCell,
    map,
    enemies = [],
    isVisibleToHero = null,
    heroVisionRange = 8,
  } = context ?? {};

  if (!heroCell || !map || typeof map.isWalkable !== 'function') {
    return { newState: state, spawnCell: null };
  }

  // Células proibidas: herói, inimigos vivos e selo de saída.
  const forbidden = new Set();
  forbidden.add(`${heroCell.x},${heroCell.y}`);
  for (const enemy of enemies) {
    if (enemy?.ai?.alive && enemy.ai.cell) {
      forbidden.add(`${enemy.ai.cell.x},${enemy.ai.cell.y}`);
    }
  }
  const exitCell = map.exit ?? context.exitCell ?? null;
  if (exitCell && Number.isInteger(exitCell.x) && Number.isInteger(exitCell.y)) {
    forbidden.add(`${exitCell.x},${exitCell.y}`);
  }

  // Alcançável: precisa estar na mesma componente conexa do herói.
  const reachable = collectReachableCells(map, heroCell);

  const isVisible = (cell) => {
    if (typeof isVisibleToHero === 'function') {
      const visible = isVisibleToHero(cell.x, cell.y);
      // Callback que não devolve booleano é tratado como "não visível".
      return visible === true;
    }
    // Fallback puro: alcance aproximado + linha de visão no mapa.
    return (
      manhattan(cell, heroCell) <= heroVisionRange &&
      hasLineOfSight(map, heroCell, cell)
    );
  };

  let bestCell = null;
  let bestScore = -Infinity;

  for (let y = 0; y < map.rows; y += 1) {
    for (let x = 0; x < map.cols; x += 1) {
      const key = `${x},${y}`;
      if (forbidden.has(key)) continue;
      if (!reachable.has(key)) continue;

      const cell = { x, y };
      const distance = manhattan(cell, heroCell);
      const hiddenBonus = isVisible(cell) ? 0 : 100000;
      // Fora da visão vence distância; distância maior desempata.
      const score = hiddenBonus + distance * 1000;

      if (score > bestScore) {
        bestScore = score;
        bestCell = cell;
      }
    }
  }

  if (!bestCell) {
    // Sem célula válida: mantém pendente para tentar no próximo turno.
    return { newState: state, spawnCell: null };
  }

  // ID estável por andar/turno de surgimento (único dentro do andar).
  const watcherId = `abyssal_watcher-${state.currentFloor ?? 0}-${state.turnCount}`;

  const newState = Object.freeze({
    ...state,
    pendingSpawn: false,
    spawned: true,
    watcherId,
  });

  return { newState, spawnCell: bestCell };
}

/**
 * Marca o Vigia como derrotado/removido.
 * @param {ReturnType<typeof createAbyssalWatcherState>} state
 * @returns {ReturnType<typeof createAbyssalWatcherState>}
 */
export function removeWatcher(state) {
  if (!state.watcherId) return state;
  return Object.freeze({
    ...state,
    watcherId: null,
    // Mantém spawned=true para não re-spawnar no mesmo andar
  });
}

/**
 * Verifica se o Vigia está ativo no andar atual.
 * @param {ReturnType<typeof createAbyssalWatcherState>} state
 * @returns {boolean}
 */
export function isWatcherActive(state) {
  return Boolean(state?.watcherId);
}

/**
 * Obtém o ID do Vigia atual.
 * @param {ReturnType<typeof createAbyssalWatcherState>} state
 * @returns {string | null}
 */
export function getWatcherId(state) {
  return state?.watcherId ?? null;
}

/**
 * Obtém a contagem atual de turnos.
 * @param {ReturnType<typeof createAbyssalWatcherState>} state
 * @returns {number}
 */
export function getTurnCount(state) {
  return state?.turnCount ?? 0;
}

/**
 * Verifica se um aviso específico já foi exibido.
 * @param {ReturnType<typeof createAbyssalWatcherState>} state
 * @param {string} key
 * @returns {boolean}
 */
export function wasWarningShown(state, key) {
  return Boolean(state?.warningsShown?.[key]);
}

/**
 * Força o contador para um turno específico (apenas para depuração/testes).
 * @param {ReturnType<typeof createAbyssalWatcherState>} state
 * @param {number} turn
 * @returns {ReturnType<typeof createAbyssalWatcherState>}
 */
export function setTurnCountForDebug(state, turn) {
  if (!state) return createAbyssalWatcherState();
  const clampedTurn = Math.max(0, Math.floor(turn));
  const newWarningsShown = { ...state.warningsShown };
  const config = state.config;

  // Recalcula quais avisos deveriam ter sido mostrados
  if (clampedTurn >= config.warningTurns.first) newWarningsShown.first = true;
  if (clampedTurn >= config.warningTurns.second) newWarningsShown.second = true;
  if (clampedTurn >= config.warningTurns.final) newWarningsShown.final = true;
  if (clampedTurn >= config.warningTurns.awakening) newWarningsShown.awakening = true;
  if (clampedTurn >= config.warningTurns.spawn) newWarningsShown.spawn = true;

  let awakened = state.awakened;
  let pendingSpawn = state.pendingSpawn;
  let spawned = state.spawned;

  if (clampedTurn >= config.warningTurns.awakening) awakened = true;
  if (clampedTurn >= config.warningTurns.spawn && !spawned) pendingSpawn = true;

  return Object.freeze({
    ...state,
    turnCount: clampedTurn,
    warningsShown: Object.freeze(newWarningsShown),
    awakened,
    pendingSpawn,
    spawned,
  });
}
