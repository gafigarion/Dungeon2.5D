/**
 * Orquestração pura dos turnos dos inimigos.
 *
 * Modelo de turnos adotado:
 * - Cada passo concluído pelo herói, cada tentativa válida de ataque do herói
 *   e cada espera (ampulheta) abrem um turno dos inimigos.
 * - Em todo turno cada inimigo vivo recebe no máximo uma ação principal pelo
 *   turno normal da IA (`EnemyAI.takeTurn`): atacar (quando hostil, dentro de
 *   `attackRangeCells` e com linha de visão livre), iniciar no máximo um passo
 *   ou aguardar/investigar. A decisão ofensiva é centralizada na IA; não há
 *   retaliação separada.
 * - A espera não reserva células da rota do herói (ele já foi parado); passos e
 *   ataques do herói reservam `blockedCells` (próximos passos da rota).
 *
 * As funções apenas decidem/iniciam as ações lógicas via `EnemyAI` e devolvem
 * os eventos (ex.: `attack`); a cena anima os deslocamentos/ataques, resolve
 * dano e controla quando o turno termina. Nada aqui conhece Phaser, DOM ou
 * sprites.
 */

import { AI_EVENTS } from './enemyAI.js';

/** Fases do turno na cena (herói age ou inimigos executam suas ações). */
export const TURN_PHASES = Object.freeze({
  HERO: 'hero',
  ENEMIES: 'enemies',
});

/** Tipos de ação principal registrados nos resultados de cada turno. */
export const TURN_ACTIONS = Object.freeze({
  MOVE: 'move',
  ATTACK: 'attack',
  WAIT: 'wait',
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
 * Executa o turno normal de cada inimigo vivo, uma única vez por turno.
 * O inimigo decide sozinho entre atacar, mover ou aguardar/investigar; os
 * eventos emitidos (`attack`) são repassados para a cena resolver.
 *
 * @param {{
 *   enemies?: Array<{id?: string, ai: import('./enemyAI.js').EnemyAI}>,
 *   hero?: ({x: number, y: number, alive?: boolean} | null),
 *   blockedCells?: Array<{x: number, y: number}> | null,
 * }} [context]
 * @returns {Array<{enemyId: string | null, action: string, events: Array<object>, moved: boolean}>}
 */
function runEnemyActions({ enemies = [], hero = null, blockedCells = null } = {}) {
  const results = [];
  for (const enemy of enemies) {
    if (!enemy?.ai?.alive) continue;
    const ai = enemy.ai;
    const rawEvents = ai.takeTurn({
      hero,
      isCellBlocked: blockerFor(enemies, enemy, blockedCells),
    });
    const events = Object.freeze(Array.isArray(rawEvents) ? rawEvents : []);
    const attacked = events.some((event) => event?.type === AI_EVENTS.ATTACK);
    const moved = !attacked && Boolean(ai.movement?.isMoving);
    results.push(Object.freeze({
      enemyId: idOf(enemy),
      action: attacked
        ? TURN_ACTIONS.ATTACK
        : moved
          ? TURN_ACTIONS.MOVE
          : TURN_ACTIONS.WAIT,
      events,
      moved,
    }));
  }
  return results;
}

/**
 * Turno aberto por um passo concluído do herói: cada inimigo vivo recebe uma
 * ação normal da IA (atacar, mover ou aguardar), respeitando as células
 * reservadas pela rota do herói.
 *
 * @param {{
 *   enemies?: Array<{id?: string, ai: import('./enemyAI.js').EnemyAI}>,
 *   hero?: ({x: number, y: number, alive?: boolean} | null),
 *   blockedCells?: Array<{x: number, y: number}>,
 * }} [context] `blockedCells` são células extras indisponíveis aos inimigos
 *   (ex.: os próximos passos já enfileirados do herói).
 * @returns {Array<{enemyId: string | null, action: string, events: Array<object>, moved: boolean}>}
 */
export function runEnemyMoveTurn({ enemies = [], hero = null, blockedCells = null } = {}) {
  return runEnemyActions({ enemies, hero, blockedCells });
}

/**
 * Turno de espera: o herói permanece parado e cada inimigo vivo recebe uma
 * ação normal da IA (inclusive atacar, se estiver hostil, no alcance e com
 * linha de visão livre). Não há células reservadas pelo herói, pois a rota
 * dele já foi encerrada.
 *
 * @param {{
 *   enemies?: Array<{id?: string, ai: import('./enemyAI.js').EnemyAI}>,
 *   hero?: ({x: number, y: number, alive?: boolean} | null),
 * }} [context]
 * @returns {Array<{enemyId: string | null, action: string, events: Array<object>, moved: boolean}>}
 */
export function runWaitTurn({ enemies = [], hero = null } = {}) {
  return runEnemyActions({ enemies, hero });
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
 * Turno aberto por uma tentativa válida de ataque do herói: todos os inimigos
 * vivos recebem uma ação normal da IA. O alvo sobrevivente (que a cena acabou
 * de notificar via `onAttacked`) pode revidar pelo ataque emitido em
 * `takeTurn`, uma única vez por turno, sem mover no mesmo turno; os demais
 * também podem atacar se estiverem hostis e ao alcance, ou então mover/aguardar.
 *
 * @param {{
 *   enemies?: Array<{id?: string, ai: import('./enemyAI.js').EnemyAI}>,
 *   hero?: ({x: number, y: number, alive?: boolean} | null),
 *   targetId?: string | null,
 *   blockedCells?: Array<{x: number, y: number}>,
 * }} [context] `targetId` identifica o alvo atingido (informativo; a decisão
 *   ofensiva é centralizada no turno normal da IA).
 * @returns {Array<{enemyId: string | null, action: string, events: Array<object>, moved: boolean}>}
 */
export function runHeroAttackTurn({
  enemies = [],
  hero = null,
  targetId = null,
  blockedCells = null,
} = {}) {
  // O alvo recebe o mesmo turno normal da IA; não há retaliação separada.
  void targetId;
  return runEnemyActions({ enemies, hero, blockedCells });
}
