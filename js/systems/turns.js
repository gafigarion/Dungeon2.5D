/**
 * Orquestração pura dos turnos dos inimigos.
 *
 * Modelo de turnos adotado:
 * - Cada passo concluído pelo herói abre um turno de movimento: todo inimigo
 *   vivo recebe uma ação de IA/movimento (no máximo um passo), sem atacar.
 * - Cada ataque do herói abre um turno de ataque: o alvo sobrevivente tenta
 *   retaliar (uma única tentativa corpo a corpo) e os demais inimigos vivos dão
 *   um passo de IA/movimento.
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
