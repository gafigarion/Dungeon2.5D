/**
 * Orquestração pura dos turnos dos inimigos.
 *
 * Modelo de turnos adotado:
 * - Cada passo concluído pelo herói abre um turno de movimento: todo inimigo
 *   vivo recebe uma ação de IA/movimento (no máximo um passo), sem atacar.
 * - Cada ataque do herói abre um turno de ataque: o alvo sobrevivente tenta
 *   retaliar (uma única tentativa corpo a corpo) e os demais inimigos vivos dão
 *   um passo de IA/movimento.
 * - Esperar um turno também abre um turno de movimento, com o herói parado:
 *   os inimigos recebem um passo de IA/movimento, sem ataques.
 *
 * As funções apenas decidem/iniciam os passos lógicos via `SkeletonAI`; a cena
 * anima os deslocamentos, resolve dano e controla quando o turno termina.
 * Nada aqui conhece Phaser, DOM ou sprites.
 */

/** Fases do turno na cena (herói age ou inimigos executam suas ações). */
export const TURN_PHASES = Object.freeze({
  HERO: 'hero',
  ENEMIES: 'enemies',
});

/** Tipos de ação registrados nos resultados de cada turno. */
export const TURN_ACTIONS = Object.freeze({
  MOVE: 'move',
  RETALIATE: 'retaliate',
});

/** Decisões possíveis para um pedido de espera (botão-ampulheta). */
export const WAIT_DECISIONS = Object.freeze({
  /** Herói parado na fase do herói: consome a espera neste turno. */
  START: 'start',
  /** Um passo em andamento ou turno dos inimigos: agenda para o próximo turno. */
  QUEUE: 'queue',
  /** Já existe uma espera agendada (no máximo uma por vez). */
  ALREADY_QUEUED: 'already-queued',
  /** Pedido bloqueado (derrota ou inventário aberto). */
  IGNORE: 'ignore',
});

const EMPTY_EVENTS = Object.freeze([]);

function idOf(enemy) {
  return enemy?.id ?? enemy?.ai?.id ?? null;
}

/**
 * Cria o predicado que bloqueia, para um inimigo, as células ocupadas pelos
 * demais inimigos vivos (os passos lógicos são aplicados em sequência, então
 * quem decide depois já enxerga o destino de quem decidiu antes) e as células
 * reservadas pelo herói (`blockedCells`, ex.: o próximo passo da rota dele).
 */
function blockerFor(enemies, self, blockedCells = null) {
  return (x, y) =>
    enemies.some(
      (other) => other !== self &&
        other?.ai?.alive &&
        other.ai.cell.x === x &&
        other.ai.cell.y === y,
    ) ||
    (Array.isArray(blockedCells) &&
      blockedCells.some((cell) => cell?.x === x && cell?.y === y));
}

/**
 * Turno de movimento: cada inimigo vivo recebe uma ação de IA/movimento.
 *
 * @param {{
 *   enemies?: Array<{id?: string, ai: import('./skeletonAI.js').SkeletonAI}>,
 *   hero?: ({x: number, y: number, alive?: boolean} | null),
 *   blockedCells?: Array<{x: number, y: number}>,
 * }} [context] `blockedCells` são células extras indisponíveis aos inimigos
 *   (ex.: os próximos passos já enfileirados do herói).
 * @returns {Array<{enemyId: string | null, action: string, events: Array<object>, moved: boolean}>}
 */
export function runEnemyMoveTurn({ enemies = [], hero = null, blockedCells = null } = {}) {
  const results = [];
  for (const enemy of enemies) {
    if (!enemy?.ai?.alive) continue;
    const ai = enemy.ai;
    const events = ai.takeTurn({
      hero,
      isCellBlocked: blockerFor(enemies, enemy, blockedCells),
    });
    results.push(Object.freeze({
      enemyId: idOf(enemy),
      action: TURN_ACTIONS.MOVE,
      events: Object.freeze(events ?? []),
      moved: ai.movement.isMoving,
    }));
  }
  return results;
}

/**
 * Turno de espera: o herói permanece parado e cada inimigo vivo recebe no
 * máximo uma ação de IA/movimento (mesma regra do turno aberto por um passo).
 * Não há ataques — retaliação só ocorre em `runHeroAttackTurn` — nem células
 * reservadas pelo herói, pois a rota dele já foi encerrada.
 *
 * @param {{
 *   enemies?: Array<{id?: string, ai: import('./skeletonAI.js').SkeletonAI}>,
 *   hero?: ({x: number, y: number, alive?: boolean} | null),
 * }} [context]
 * @returns {Array<{enemyId: string | null, action: string, events: Array<object>, moved: boolean}>}
 */
export function runWaitTurn({ enemies = [], hero = null } = {}) {
  return runEnemyMoveTurn({ enemies, hero });
}

/**
 * Decide o que fazer com um pedido de espera do jogador.
 *
 * - `IGNORE`: herói derrotado ou inventário aberto.
 * - `ALREADY_QUEUED`: já existe uma espera agendada (no máximo uma).
 * - `QUEUE`: herói em passo (fase do herói) ou turno dos inimigos em
 *   andamento — agenda para o próximo turno do herói.
 * - `START`: herói parado na fase do herói — consome a espera agora.
 *
 * @param {{
 *   defeated?: boolean,
 *   inventoryOpen?: boolean,
 *   phase?: string,
 *   moving?: boolean,
 *   waitQueued?: boolean,
 * }} [state]
 * @returns {string} Uma constante de `WAIT_DECISIONS`.
 */
export function resolveWaitRequest({
  defeated = false,
  inventoryOpen = false,
  phase = TURN_PHASES.HERO,
  moving = false,
  waitQueued = false,
} = {}) {
  if (defeated || inventoryOpen) return WAIT_DECISIONS.IGNORE;
  if (waitQueued) return WAIT_DECISIONS.ALREADY_QUEUED;
  if (phase === TURN_PHASES.ENEMIES || moving) return WAIT_DECISIONS.QUEUE;
  return WAIT_DECISIONS.START;
}

/**
 * Uma espera agendada deve ser consumida agora? Só na fase do herói, com ele
 * parado no centro de uma célula e sem derrota/inventário abertos.
 *
 * @param {{
 *   phase?: string,
 *   moving?: boolean,
 *   waitQueued?: boolean,
 *   defeated?: boolean,
 *   inventoryOpen?: boolean,
 * }} [state]
 * @returns {boolean}
 */
export function shouldConsumeQueuedWait({
  phase = TURN_PHASES.HERO,
  moving = false,
  waitQueued = false,
  defeated = false,
  inventoryOpen = false,
} = {}) {
  return Boolean(
    waitQueued &&
    !moving &&
    !defeated &&
    !inventoryOpen &&
    phase === TURN_PHASES.HERO,
  );
}

/**
 * Turno de ataque do herói: o alvo (se ainda vivo) tenta retaliar e os demais
 * inimigos vivos dão um passo de IA/movimento. O alvo não se move neste turno.
 *
 * @param {{
 *   enemies?: Array<{id?: string, ai: import('./skeletonAI.js').SkeletonAI}>,
 *   hero?: ({x: number, y: number, alive?: boolean} | null),
 *   targetId?: string | null,
 *   blockedCells?: Array<{x: number, y: number}>,
 * }} [context] `blockedCells` são células extras indisponíveis aos inimigos
 *   que se movem neste turno (o alvo apenas revida).
 * @returns {Array<{enemyId: string | null, action: string, events: Array<object>, moved: boolean}>}
 */
export function runHeroAttackTurn({
  enemies = [],
  hero = null,
  targetId = null,
  blockedCells = null,
} = {}) {
  const results = [];
  for (const enemy of enemies) {
    if (!enemy?.ai?.alive) continue;
    const ai = enemy.ai;
    const isTarget = targetId !== null && idOf(enemy) === targetId;
    if (isTarget) {
      const events = ai.retaliate({ hero });
      results.push(Object.freeze({
        enemyId: idOf(enemy),
        action: TURN_ACTIONS.RETALIATE,
        events: Object.freeze(events ?? []),
        moved: false,
      }));
      continue;
    }
    const events = ai.takeTurn({
      hero,
      isCellBlocked: blockerFor(enemies, enemy, blockedCells),
    });
    results.push(Object.freeze({
      enemyId: idOf(enemy),
      action: TURN_ACTIONS.MOVE,
      events: Object.freeze(events ?? EMPTY_EVENTS),
      moved: ai.movement.isMoving,
    }));
  }
  return results;
}
