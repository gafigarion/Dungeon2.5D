/**
 * Inteligência artificial especializada para o Vigia do Abismo.
 *
 * Diferente dos inimigos comuns, o Vigia:
 * - Não tem patrulha.
 * - Não abandona a perseguição (memória infinita).
 * - Entra diretamente em perseguição ao surgir.
 * - Prioriza mover-se em direção ao herói a cada turno.
 * - Ataca quando em alcance com linha de visão livre.
 */

import { DIRECTION_DELTAS, directionBetween } from './directions.js';
import { HeroMovement } from './movement.js';
import { findPath, findPathToAdjacent, manhattanDistance } from './pathfinder.js';
import { canSeeTarget, hasLineOfSight } from './vision.js';
import { AI_EVENTS, facingToward } from './enemyAI.js';

/** Estados da IA do Vigia (subconjunto simplificado). */
export const WATCHER_AI_STATES = Object.freeze({
  CHASE: 'chase',
  DEAD: 'dead',
});

/** Configuração padrão da IA do Vigia. */
export const WATCHER_AI_CONFIG = Object.freeze({
  /** Turnos sem ver o herói até "desistir" (praticamente infinito). */
  memoryTurns: 999,
  /** Distância ortogonal para ataque corpo a corpo. */
  attackRangeCells: 1,
  /** Se verdadeiro, o Vigia ignora cone de visão e persegue sempre que souber a posição. */
  persistentChase: true,
});

function isCell(value) {
  return Boolean(value && Number.isInteger(value.x) && Number.isInteger(value.y));
}

function isValidHero(hero) {
  return Boolean(hero && hero.alive !== false && Number.isInteger(hero.x) && Number.isInteger(hero.y));
}

/**
 * IA do Vigia do Abismo: perseguição persistente sem patrulha nem desistência.
 */
export class AbyssalWatcherAI {
  /**
   * @param {{
   *   id: string,
   *   x: number,
   *   y: number,
   *   facing?: string,
   *   map: {cols: number, rows: number, isWalkable: (x: number, y: number) => boolean},
   *   config?: object,
   *   tileDuration?: number,
   *   pathfinder?: Function,
   *   adjacentPathfinder?: Function,
   * }} options
   */
  constructor({
    id = 'abyssal_watcher-0',
    x,
    y,
    facing = 'nw',
    map,
    config = WATCHER_AI_CONFIG,
    tileDuration = 0.45,
    pathfinder = findPath,
    adjacentPathfinder = findPathToAdjacent,
  }) {
    if (!Number.isInteger(x) || !Number.isInteger(y)) {
      throw new TypeError('AbyssalWatcherAI: x e y devem ser inteiros.');
    }
    if (!map || typeof map.isWalkable !== 'function') {
      throw new TypeError('AbyssalWatcherAI: mapa inválido.');
    }
    if (!DIRECTION_DELTAS[facing]) {
      throw new RangeError(`AbyssalWatcherAI: direção inicial inválida "${facing}".`);
    }

    this.id = id;
    this.map = map;
    this.config = config;
    this.pathfinder = pathfinder;
    this.adjacentPathfinder = adjacentPathfinder;

    this.movement = new HeroMovement({
      x,
      y,
      facing,
      tileDuration,
    });

    this.state = WATCHER_AI_STATES.CHASE;
    this.alive = true;
    this.lastKnownHero = null;
    this.turnsSinceSeen = 0;
    this.seesHero = false;
  }

  /** @returns {{x: number, y: number}} Célula de referência atual. */
  get cell() {
    return this.movement.cell;
  }

  /**
   * Executa um turno do Vigia.
   * Sempre persegue o herói; ataca se em alcance com linha de visão.
   *
   * @param {{
   *   hero?: ({x: number, y: number, alive?: boolean} | null),
   *   isCellBlocked?: ((x: number, y: number) => boolean) | null,
   * }} [context]
   * @returns {Array<{type: string, enemyId: string, direction: string, target: {x: number, y: number}}>}
   */
  takeTurn({ hero = null, isCellBlocked = null } = {}) {
    if (!this.alive || this.movement.isMoving) return [];

    const current = this.movement.cell;
    const heroCell = isValidHero(hero) ? { x: hero.x, y: hero.y } : null;

    // Atualiza visão: o Vigia "sente" o herói em todo o mapa se persistentChase
    if (heroCell) {
      const canSee = canSeeTarget(this.map, current, this.movement.direction, heroCell, { range: 999, fovDegrees: 360 });
      const hasLOS = hasLineOfSight(this.map, current, heroCell);

      this.seesHero = canSee || hasLOS;

      if (this.seesHero) {
        this.lastKnownHero = { x: heroCell.x, y: heroCell.y };
        this.turnsSinceSeen = 0;
      } else if (this.config.persistentChase && this.lastKnownHero) {
        // Mesmo sem ver, mantém a última posição conhecida indefinidamente
        this.turnsSinceSeen += 1;
        // Não zera lastKnownHero - perseguição persistente
      } else {
        this.turnsSinceSeen += 1;
      }
    } else {
      this.seesHero = false;
      this.turnsSinceSeen += 1;
    }

    // Se não tem alvo conhecido, fica parado (não deve acontecer com persistentChase)
    if (!heroCell && !this.lastKnownHero) {
      return [];
    }

    // Perseguição persistente: enquanto o herói existir, o Vigia continua
    // seguindo a posição atual dele mesmo sem linha de visão (não desiste ao
    // sair da visão); na ausência do herói, usa a última posição conhecida.
    const targetCell = heroCell ?? this.lastKnownHero;

    // Tenta atacar se em alcance e com linha de visão
    const attackEvent = this._tryAttack(current, targetCell);
    if (attackEvent) return [attackEvent];

    // Move em direção ao alvo
    const moved = this._moveToward(current, targetCell, heroCell, isCellBlocked);
    return [];
  }

  /**
   * Tenta atacar o alvo se estiver em alcance e com linha de visão livre.
   * @private
   */
  _tryAttack(current, targetCell) {
    if (!targetCell) return null;

    const attackRange = Number.isInteger(this.config?.attackRangeCells)
      ? this.config.attackRangeCells
      : WATCHER_AI_CONFIG.attackRangeCells;
    const distance = manhattanDistance(current, targetCell);
    if (distance < 1 || distance > attackRange) return null;
    if (!hasLineOfSight(this.map, current, targetCell)) return null;

    const direction = directionBetween(current, targetCell) ?? facingToward(current, targetCell) ?? this.movement.direction;
    this.movement.cancelPath();
    this.movement.direction = direction;

    return Object.freeze({
      type: AI_EVENTS.ATTACK,
      enemyId: this.id,
      direction,
      target: Object.freeze({ x: targetCell.x, y: targetCell.y }),
    });
  }

  /**
   * Inicia movimento em direção ao alvo usando A*.
   * @private
   */
  _moveToward(current, targetCell, heroCell, isCellBlocked) {
    const grid = this._movementGrid(heroCell, isCellBlocked);

    // Tenta caminho direto até o alvo
    let path = this.pathfinder(grid, current, targetCell);

    // Se alvo é o herói e caminho direto falha, tenta adjacente
    if (heroCell && (!path || path.length <= 1)) {
      path = this.adjacentPathfinder(grid, current, targetCell, this.pathfinder);
    }

    if (path && path.length > 1) {
      this._startStep(path);
      return true;
    }

    // Se chegou adjacente (path.length === 1), encara o alvo
    if (path && path.length === 1) {
      this.movement.cancelPath();
      const direction = facingToward(current, targetCell);
      if (direction) this.movement.direction = direction;
      return true;
    }

    return false;
  }

  /**
   * Grade de movimento para A*: mapa + célula do herói + bloqueios extras.
   * @private
   */
  _movementGrid(heroCell, isCellBlocked) {
    const extraBlocked = typeof isCellBlocked === 'function' ? isCellBlocked : null;
    if (!heroCell && !extraBlocked) return this.map;

    return {
      cols: this.map.cols,
      rows: this.map.rows,
      isWalkable: (x, y) => {
        if (!this.map.isWalkable(x, y)) return false;
        if (heroCell && x === heroCell.x && y === heroCell.y) return false;
        if (extraBlocked && extraBlocked(x, y)) return false;
        return true;
      },
    };
  }

  /**
   * Inicia o primeiro passo de um caminho.
   * @private
   */
  _startStep(path) {
    if (!Array.isArray(path) || path.length < 2) return false;
    const first = { x: path[0].x, y: path[0].y };
    const next = { x: path[1].x, y: path[1].y };
    return this.movement.setPath([first, next]);
  }

  /**
   * Notifica que o Vigia foi atacado: atualiza última posição conhecida.
   * @param {{x: number, y: number}} attackerCell
   */
  onAttacked(attackerCell) {
    if (!this.alive) return;
    if (!isCell(attackerCell)) {
      throw new TypeError('AbyssalWatcherAI.onAttacked: célula inválida.');
    }
    this.lastKnownHero = { x: attackerCell.x, y: attackerCell.y };
    this.turnsSinceSeen = 0;
    this._faceToward(this.movement.cell, attackerCell);
  }

  /** @private */
  _faceToward(from, to) {
    const direction = facingToward(from, to);
    if (direction) this.movement.direction = direction;
  }

  /**
   * Marca o Vigia como morto.
   */
  kill() {
    if (!this.alive) return;
    this.alive = false;
    this.state = WATCHER_AI_STATES.DEAD;
    this.seesHero = false;
    this.lastKnownHero = null;
    this.turnsSinceSeen = 0;
    this.movement.halt();
  }
}
