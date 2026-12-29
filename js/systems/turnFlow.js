/**
 * Decisões puras de fluxo de turno: política de comandos durante o turno dos
 * inimigos (buffer de próxima intenção) e cálculo do tempo consumido pela fase
 * dos inimigos dentro de um quadro.
 *
 * - Durante `ENEMIES`, cliques de movimento/ataque não alteram a rota/ordem no
 *   meio da fase: ficam guardados como uma única próxima intenção e são
 *   aplicados no início da fase do herói. `Esc`/botão direito continuam
 *   limpando tudo imediatamente na cena.
 * - O turno dos inimigos termina quando todos os passos animados acabam e o
 *   hold de ataque dos inimigos zera; o tempo restante do quadro é devolvido para
 *   a fase do herói começar no mesmo quadro, sem quadro morto.
 *
 * Nada aqui conhece Phaser, DOM, sprites ou cenas.
 */

import { TURN_PHASES } from './turns.js';

/** Tipos de comando que podem ficar agendados durante o turno dos inimigos. */
export const COMMAND_TYPES = Object.freeze({
  MOVE: 'move',
  ATTACK: 'attack',
});

/** Decisões para um pedido de comando (clique de movimento/ataque). */
export const COMMAND_REQUEST_DECISIONS = Object.freeze({
  /** Fase do herói: aplica o comando imediatamente. */
  APPLY: 'apply',
  /** Fase dos inimigos: guarda como próxima intenção (no máximo uma). */
  QUEUE: 'queue',
  /** Pedido bloqueado (derrota ou inventário aberto). */
  IGNORE: 'ignore',
});

/**
 * Cria um comando imutável de movimento até uma célula.
 *
 * @param {{x: number, y: number} | null} cell
 * @returns {{type: string, cell: {x: number, y: number}} | null}
 */
export function createMoveCommand(cell) {
  if (!cell || !Number.isInteger(cell.x) || !Number.isInteger(cell.y)) return null;
  return Object.freeze({
    type: COMMAND_TYPES.MOVE,
    cell: Object.freeze({ x: cell.x, y: cell.y }),
  });
}

/**
 * Cria um comando imutável de ataque contra um inimigo.
 *
 * @param {string} enemyId
 * @returns {{type: string, enemyId: string} | null}
 */
export function createAttackCommand(enemyId) {
  if (typeof enemyId !== 'string' || enemyId.length === 0) return null;
  return Object.freeze({ type: COMMAND_TYPES.ATTACK, enemyId });
}

/**
 * @param {unknown} command
 * @returns {boolean} true se o objeto é um comando válido de movimento/ataque.
 */
export function isValidCommand(command) {
  if (!command || typeof command !== 'object') return false;
  if (command.type === COMMAND_TYPES.MOVE) {
    return Boolean(
      command.cell &&
      Number.isInteger(command.cell.x) &&
      Number.isInteger(command.cell.y),
    );
  }
  if (command.type === COMMAND_TYPES.ATTACK) {
    return typeof command.enemyId === 'string' && command.enemyId.length > 0;
  }
  return false;
}

/**
 * Decide o que fazer com um pedido de movimento/ataque conforme o estado atual.
 *
 * - `IGNORE`: herói derrotado ou inventário aberto.
 * - `QUEUE`: fase dos inimigos — guardar como próxima intenção para o início da
 *   fase do herói.
 * - `APPLY`: fase do herói — aplicar imediatamente.
 *
 * @param {{
 *   phase?: string,
 *   defeated?: boolean,
 *   inventoryOpen?: boolean,
 * }} [state]
 * @returns {string} Uma constante de `COMMAND_REQUEST_DECISIONS`.
 */
export function resolveCommandRequest({
  phase = TURN_PHASES.HERO,
  defeated = false,
  inventoryOpen = false,
} = {}) {
  if (defeated || inventoryOpen) return COMMAND_REQUEST_DECISIONS.IGNORE;
  if (phase === TURN_PHASES.ENEMIES) return COMMAND_REQUEST_DECISIONS.QUEUE;
  return COMMAND_REQUEST_DECISIONS.APPLY;
}

/**
 * Um comando guardado deve ser aplicado agora? Só na fase do herói, com comando
 * válido e sem derrota/inventário abertos.
 *
 * @param {{
 *   command?: object | null,
 *   phase?: string,
 *   defeated?: boolean,
 *   inventoryOpen?: boolean,
 * }} [state]
 * @returns {boolean}
 */
export function shouldApplyBufferedCommand({
  command = null,
  phase = TURN_PHASES.HERO,
  defeated = false,
  inventoryOpen = false,
} = {}) {
  if (!isValidCommand(command)) return false;
  return (
    resolveCommandRequest({ phase, defeated, inventoryOpen }) ===
    COMMAND_REQUEST_DECISIONS.APPLY
  );
}

/**
 * Quanto tempo (s) falta para o turno dos inimigos terminar, considerando em
 * paralelo o passo de cada inimigo vivo em movimento e o hold de ataque.
 *
 * @param {{
 *   enemies?: Array<{ai?: {alive?: boolean, movement?: object}}>,
 *   holdMs?: number,
 * }} [state]
 * @returns {number} Segundos restantes (0 quando nada está se movendo nem há hold).
 */
export function getEnemyTurnRemainingSeconds({ enemies = [], holdMs = 0 } = {}) {
  let remaining = Number.isFinite(holdMs) && holdMs > 0 ? holdMs / 1000 : 0;
  if (!Array.isArray(enemies)) return remaining;

  for (const enemy of enemies) {
    const ai = enemy?.ai;
    const movement = ai?.movement;
    if (!ai?.alive || !movement?.isMoving) continue;
    const duration =
      Number.isFinite(movement.tileDuration) && movement.tileDuration > 0
        ? movement.tileDuration
        : 0;
    const rawProgress = Number.isFinite(movement.progress) ? movement.progress : 0;
    const progress = Math.min(Math.max(rawProgress, 0), 1);
    const left = Math.max(0, (1 - progress) * duration);
    if (left > remaining) remaining = left;
  }
  return remaining;
}

/**
 * Divide o delta de um quadro entre a fase dos inimigos e o tempo excedente que
 * sobra para a fase do herói começar no mesmo quadro.
 *
 * @param {{
 *   enemies?: Array<{ai?: {alive?: boolean, movement?: object}}>,
 *   holdMs?: number,
 *   deltaSeconds?: number,
 * }} [state]
 * @returns {{finished: boolean, elapsedSeconds: number, leftoverSeconds: number}}
 *   `elapsedSeconds` é o tempo consumido pela fase dos inimigos neste quadro;
 *   `leftoverSeconds` é o que resta para a fase do herói quando `finished`.
 */
export function resolveEnemyPhaseTiming({
  enemies = [],
  holdMs = 0,
  deltaSeconds = 0,
} = {}) {
  const dt = Number.isFinite(deltaSeconds) && deltaSeconds > 0 ? deltaSeconds : 0;
  const remaining = getEnemyTurnRemainingSeconds({ enemies, holdMs });
  if (dt < remaining) {
    return Object.freeze({
      finished: false,
      elapsedSeconds: dt,
      leftoverSeconds: 0,
    });
  }
  return Object.freeze({
    finished: true,
    elapsedSeconds: remaining,
    leftoverSeconds: Math.max(0, dt - remaining),
  });
}
