/**
 * Inteligência artificial pura do esqueleto.
 *
 * Estados:
 * - `patrol`: percorre os pontos de patrulha em ciclo, com pausas;
 * - `alert`: percebeu o herói (ou foi atacado) e para brevemente antes de agir;
 * - `chase`: persegue o herói enquanto o vê, aproximando-se até uma célula
 *   adjacente livre e atacando com intervalo de recarga;
 * - `search`: sem ver o herói, caminha até a última posição conhecida, procura
 *   por um instante e desiste após o tempo de memória;
 * - `return`: volta ao ponto de patrulha atual;
 * - `dead`: após `kill()`, não atualiza mais nada.
 *
 * A visão usa `vision.js` (alcance, cone e linha de visão). O deslocamento
 * reutiliza `HeroMovement` (fila de células ortogonais e interpolação), e o
 * A* recebe uma grade que bloqueia a célula atual do herói. Nada aqui conhece
 * Phaser, sprites ou DOM.
 */

import { DIRECTION_DELTAS, directionBetween } from './directions.js';
import { HeroMovement } from './movement.js';
import { findPath, findPathToAdjacent, manhattanDistance } from './pathfinder.js';
import { canSeeTarget, hasLineOfSight } from './vision.js';
import { ENEMY_TYPES } from '../config/enemyConfig.js';

/** Estados do esqueleto (também usados pelo HUD). */
export const AI_STATES = Object.freeze({
  PATROL: 'patrol',
  ALERT: 'alert',
  CHASE: 'chase',
  SEARCH: 'search',
  RETURN: 'return',
  DEAD: 'dead',
});

/** Rótulos em português para cada estado da IA. */
export const AI_STATE_LABELS = Object.freeze({
  [AI_STATES.PATROL]: 'Patrulhando',
  [AI_STATES.ALERT]: 'Alerta',
  [AI_STATES.CHASE]: 'Perseguindo',
  [AI_STATES.SEARCH]: 'Investigando',
  [AI_STATES.RETURN]: 'Retornando',
  [AI_STATES.DEAD]: 'Derrotado',
});

/** Tipos de evento emitidos por `update()`. */
export const AI_EVENTS = Object.freeze({
  ATTACK: 'attack',
});

/**
 * Direção isométrica mais próxima do vetor `from → to` (eixo dominante).
 * Usada para encarar o herói durante alerta, perseguição e ataque.
 *
 * @param {{x: number, y: number}} from
 * @param {{x: number, y: number}} to
 * @returns {string | null} Direção ou null quando as células coincidem.
 */
export function facingToward(from, to) {
  if (!from || !to) return null;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx === 0 && dy === 0) return null;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'se' : 'nw';
  return dy >= 0 ? 'sw' : 'ne';
}

function cellEquals(a, b) {
  return Boolean(a && b && a.x === b.x && a.y === b.y);
}

function isCell(value) {
  return Boolean(value && Number.isInteger(value.x) && Number.isInteger(value.y));
}

export class SkeletonAI {
  /**
   * @param {{
   *   id?: string,
   *   x: number,
   *   y: number,
   *   facing?: string,
   *   patrol?: Array<{x: number, y: number}>,
   *   map: {cols: number, rows: number, isWalkable: (x: number, y: number) => boolean},
   *   config?: object,
   *   pathfinder?: Function,
   *   adjacentPathfinder?: Function,
   * }} options
   */
  constructor({
    id = 'skeleton-0',
    x,
    y,
    facing = 'nw',
    patrol = [],
    map,
    config = ENEMY_TYPES.skeleton,
    pathfinder = findPath,
    adjacentPathfinder = findPathToAdjacent,
  }) {
    if (!Number.isInteger(x) || !Number.isInteger(y)) {
      throw new TypeError('SkeletonAI: x e y devem ser inteiros.');
    }
    if (!map || typeof map.isWalkable !== 'function') {
      throw new TypeError('SkeletonAI: mapa inválido.');
    }
    if (!DIRECTION_DELTAS[facing]) {
      throw new RangeError(`SkeletonAI: direção inicial inválida "${facing}".`);
    }
    if (!config || !config.vision || !config.ai) {
      throw new TypeError('SkeletonAI: configuração do inimigo inválida.');
    }
    if (!Number.isFinite(config.tileDurationSeconds) || config.tileDurationSeconds <= 0) {
      throw new RangeError('SkeletonAI: tileDurationSeconds deve ser positivo.');
    }
    if (!Array.isArray(patrol)) {
      throw new TypeError('SkeletonAI: patrol deve ser uma lista.');
    }
    for (const point of patrol) {
      if (!isCell(point)) {
        throw new TypeError('SkeletonAI: ponto de patrulha inválido.');
      }
    }

    this.id = id;
    this.map = map;
    this.config = config;
    this.vision = config.vision;
    this.aiConfig = config.ai;
    this.pathfinder = pathfinder;
    this.adjacentPathfinder = adjacentPathfinder;

    this.movement = new HeroMovement({
      x,
      y,
      facing,
      tileDuration: config.tileDurationSeconds,
    });
    this.patrol = Object.freeze(patrol.map((point) => Object.freeze({ x: point.x, y: point.y })));
    this.patrolIndex = this.patrol.length > 0 ? 0 : -1;

    this.state = AI_STATES.PATROL;
    this.stateTime = 0;
    this.alive = true;
    this.seesHero = false;
    this.lastKnownHero = null;
    this.memoryTimer = 0;

    /** Timers em segundos. */
    this.pauseTimer = Math.max(0, this.aiConfig.initialWaitSeconds ?? 0);
    this.attackCooldown = 0;
    this.repathTimer = 0;

    this._waypointActive = false;
    this._searchWaiting = false;
    this._lastChaseTarget = null;
  }

  /** @returns {{x: number, y: number}} Célula de referência atual. */
  get cell() {
    return this.movement.cell;
  }

  /**
   * Avança a IA por `deltaSeconds` e devolve os eventos gerados.
   *
   * @param {number} deltaSeconds Tempo decorrido em segundos.
   * @param {{hero?: ({x: number, y: number, alive?: boolean} | null)}} [context]
   *   Célula atual do herói e se está vivo.
   * @returns {Array<{type: string, enemyId: string, direction?: string, target?: {x: number, y: number}}>}
   */
  update(deltaSeconds, { hero = null } = {}) {
    const events = [];
    if (!this.alive) return events;

    const dt = Number.isFinite(deltaSeconds) && deltaSeconds > 0 ? deltaSeconds : 0;
    this.stateTime += dt;
    this.pauseTimer = Math.max(0, this.pauseTimer - dt);
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.repathTimer = Math.max(0, this.repathTimer - dt);

    const heroValid = Boolean(
      hero && hero.alive !== false && Number.isInteger(hero.x) && Number.isInteger(hero.y),
    );
    const heroCell = heroValid ? { x: hero.x, y: hero.y } : null;

    if (!heroCell) {
      this.seesHero = false;
      this.memoryTimer = 0;
      this.lastKnownHero = null;
      if (this.state !== AI_STATES.PATROL && this.state !== AI_STATES.RETURN) {
        this._enterState(AI_STATES.RETURN);
      }
    }

    this.seesHero = false;

    /**
     * Em perseguição, um herói adjacente dentro do alcance de ataque continua
     * visível mesmo que esteja fora do cone: o esqueleto já o vinha seguindo e
     * o último passo da rota pode deixá-lo ao lado, a 90° da direção encarada.
     */
    const sees =
      heroCell &&
      (canSeeTarget(this.map, this.movement.cell, this.movement.direction, heroCell, this.vision) ||
        (this.state === AI_STATES.CHASE &&
          this._inAttackRange(this.movement.cell, heroCell) &&
          hasLineOfSight(this.map, this.movement.cell, heroCell)));
    this.seesHero = Boolean(sees);

    if (sees) {
      this.lastKnownHero = { x: heroCell.x, y: heroCell.y };
      this.memoryTimer = 0;
      if (
        this.state === AI_STATES.PATROL ||
        this.state === AI_STATES.SEARCH ||
        this.state === AI_STATES.RETURN
      ) {
        this._enterState(AI_STATES.ALERT);
        this.pauseTimer = Math.max(0, this.aiConfig.alertSeconds ?? 0);
      }
    } else if (heroCell) {
      this.memoryTimer += dt;
    }

    switch (this.state) {
      case AI_STATES.PATROL:
        this._decidePatrol(heroCell);
        break;
      case AI_STATES.ALERT:
        this._decideAlert(sees, heroCell);
        break;
      case AI_STATES.CHASE:
        this._decideChase(sees, heroCell);
        break;
      case AI_STATES.SEARCH:
        this._decideSearch(heroCell);
        break;
      case AI_STATES.RETURN:
        this._decideReturn(heroCell);
        break;
      default:
        break;
    }

    this.movement.update(dt);

    // Ao terminar o passo durante a perseguição, vira-se para o herói antes de
    // reavaliar a visão no próximo quadro: o último passo pode ter deixado o
    // herói adjacente fora do cone de visão (ex.: chegar andando a noroeste e
    // ele estar ao norte), o que interromperia a perseguição injustificadamente.
    if (this.state === AI_STATES.CHASE && heroCell && !this.movement.isMoving) {
      this.movement.direction =
        facingToward(this.movement.cell, heroCell) ?? this.movement.direction;
    }

    if (this.state === AI_STATES.CHASE) {
      if (
        sees &&
        heroCell &&
        !this.movement.isMoving &&
        this._inAttackRange(this.movement.cell, heroCell)
      ) {
        this.movement.cancelPath();
        this.movement.direction =
          facingToward(this.movement.cell, heroCell) ?? this.movement.direction;
        if (this.attackCooldown <= 0) {
          const direction =
            directionBetween(this.movement.cell, heroCell) ?? this.movement.direction;
          this.attackCooldown = this.aiConfig.attackCooldownSeconds;
          events.push(Object.freeze({
            type: AI_EVENTS.ATTACK,
            enemyId: this.id,
            direction,
            target: Object.freeze({ x: heroCell.x, y: heroCell.y }),
          }));
        }
      }
    } else if (this.state === AI_STATES.PATROL) {
      this._finishWaypoint(AI_STATES.PATROL);
    } else if (this.state === AI_STATES.RETURN) {
      this._finishWaypoint(AI_STATES.RETURN);
    } else if (this.state === AI_STATES.SEARCH) {
      if (
        !this._searchWaiting &&
        this.lastKnownHero &&
        !this.movement.isMoving &&
        cellEquals(this.movement.cell, this.lastKnownHero)
      ) {
        this._searchWaiting = true;
        this.pauseTimer = Math.max(0, this.aiConfig.searchPauseSeconds ?? 0);
      }
    }

    return events;
  }

  /**
   * Avisa que o esqueleto foi atacado (mesmo sem ter visto o agressor):
   * registra a célula do atacante como última posição conhecida e entra em
   * alerta (ou mantém a perseguição em andamento).
   *
   * @param {{x: number, y: number}} attackerCell Célula do atacante.
   * @returns {void}
   */
  onAttacked(attackerCell) {
    if (!this.alive) return;
    if (!isCell(attackerCell)) {
      throw new TypeError('SkeletonAI.onAttacked: célula inválida.');
    }
    this.lastKnownHero = { x: attackerCell.x, y: attackerCell.y };
    this.memoryTimer = 0;
    if (this.state === AI_STATES.CHASE) return;
    this.seesHero = false;
    this._enterState(AI_STATES.ALERT);
    this.pauseTimer = Math.max(0, this.aiConfig.alertSeconds ?? 0);
  }

  /**
   * Marca o esqueleto como morto: interrompe imediatamente a movimentação e
   * descarta alvo/patrulha pendente. A animação de morte fica a cargo da cena.
   *
   * @returns {void}
   */
  kill() {
    if (!this.alive) return;
    this.alive = false;
    this.state = AI_STATES.DEAD;
    this.seesHero = false;
    this.lastKnownHero = null;
    this._waypointActive = false;
    this._searchWaiting = false;
    this.movement.halt();
  }

  // ---------------------------------------------------------------------------
  // Decisões por estado
  // ---------------------------------------------------------------------------

  /** @private */
  _enterState(state) {
    this.state = state;
    this.stateTime = 0;
    this._waypointActive = false;
    this._searchWaiting = false;
    this.repathTimer = 0;
    this._lastChaseTarget = null;
    if (state !== AI_STATES.DEAD) this.movement.cancelPath();
  }

  /** @private */
  _blockedGrid(blockedCell) {
    if (!blockedCell) return this.map;
    return {
      cols: this.map.cols,
      rows: this.map.rows,
      isWalkable: (x, y) =>
        this.map.isWalkable(x, y) && !(x === blockedCell.x && y === blockedCell.y),
    };
  }

  /** @private */
  _inAttackRange(a, b) {
    const distance = manhattanDistance(a, b);
    return distance >= 1 && distance <= this.aiConfig.attackRangeCells;
  }

  /** @private */
  _decidePatrol(heroCell) {
    if (this.patrol.length === 0) {
      if (this.movement.isMoving) this.movement.cancelPath();
      return;
    }
    if (this.movement.isMoving || this._waypointActive) return;
    if (this.pauseTimer > 0) return;

    const target = this.patrol[this.patrolIndex];
    const grid = this._blockedGrid(heroCell);
    const path = this.pathfinder(grid, this.movement.cell, target);

    if (!path || path.length === 0) {
      this.patrolIndex = (this.patrolIndex + 1) % this.patrol.length;
      this.pauseTimer = Math.max(0, this.aiConfig.patrolRetrySeconds ?? 0);
      return;
    }
    if (path.length === 1) {
      this.patrolIndex = (this.patrolIndex + 1) % this.patrol.length;
      this.pauseTimer = Math.max(0, this.aiConfig.patrolPauseSeconds ?? 0);
      return;
    }
    if (this.movement.setPath(path)) {
      this._waypointActive = true;
    }
  }

  /** @private */
  _decideAlert(sees, heroCell) {
    if (sees && heroCell && !this.movement.isMoving) {
      this.movement.direction =
        facingToward(this.movement.cell, heroCell) ?? this.movement.direction;
    }
    if (this.pauseTimer > 0) return;
    if (sees) this._enterState(AI_STATES.CHASE);
    else if (this.lastKnownHero) this._enterState(AI_STATES.SEARCH);
    else this._enterState(AI_STATES.RETURN);
  }

  /** @private */
  _decideChase(sees, heroCell) {
    if (!sees || !heroCell) {
      if (this.lastKnownHero) this._enterState(AI_STATES.SEARCH);
      else this._enterState(AI_STATES.RETURN);
      return;
    }

    if (this._inAttackRange(this.movement.cell, heroCell)) {
      this.movement.cancelPath();
      if (!this.movement.isMoving) {
        this.movement.direction =
          facingToward(this.movement.cell, heroCell) ?? this.movement.direction;
      }
      return;
    }

    const targetChanged =
      this._lastChaseTarget === null ||
      this._lastChaseTarget.x !== heroCell.x ||
      this._lastChaseTarget.y !== heroCell.y;
    if (!this.movement.isMoving || this.repathTimer <= 0 || targetChanged) {
      const grid = this._blockedGrid(heroCell);
      const path = this.adjacentPathfinder(grid, this.movement.cell, heroCell, this.pathfinder);
      this._lastChaseTarget = heroCell;
      this.repathTimer = Math.max(0, this.aiConfig.repathSeconds ?? 0);

      if (path && path.length > 1) {
        this.movement.setPath(path);
      } else if (path && path.length === 1) {
        this.movement.cancelPath();
      } else {
        // Sem rota até o herói: investiga a última posição conhecida.
        this._enterState(AI_STATES.SEARCH);
      }
    }
  }

  /** @private */
  _decideSearch(heroCell) {
    if (this._searchWaiting) {
      if (this.pauseTimer <= 0) {
        this.lastKnownHero = null;
        this._enterState(AI_STATES.RETURN);
      }
      return;
    }
    if (!this.lastKnownHero) {
      this._enterState(AI_STATES.RETURN);
      return;
    }
    if (this.memoryTimer > (this.aiConfig.memorySeconds ?? 0)) {
      this.lastKnownHero = null;
      this._enterState(AI_STATES.RETURN);
      return;
    }
    if (!this.movement.isMoving && cellEquals(this.movement.cell, this.lastKnownHero)) {
      this._searchWaiting = true;
      this.pauseTimer = Math.max(0, this.aiConfig.searchPauseSeconds ?? 0);
      this.movement.cancelPath();
      return;
    }

    if (!this.movement.isMoving || this.repathTimer <= 0) {
      const grid = this._blockedGrid(heroCell);
      // A última posição pode estar ocupada pelo próprio herói; nesse caso o
      // esqueleto aproxima-se até um vizinho livre e investiga dali.
      let path = this.pathfinder(grid, this.movement.cell, this.lastKnownHero);
      if (!path) {
        path = this.adjacentPathfinder(grid, this.movement.cell, this.lastKnownHero, this.pathfinder);
      }
      this.repathTimer = Math.max(0, this.aiConfig.repathSeconds ?? 0);
      if (path && path.length > 1) {
        this.movement.setPath(path);
      } else if (path && path.length === 1) {
        this._searchWaiting = true;
        this.pauseTimer = Math.max(0, this.aiConfig.searchPauseSeconds ?? 0);
      } else {
        this._searchWaiting = true;
        this.pauseTimer = Math.max(0, this.aiConfig.searchPauseSeconds ?? 0);
        this.movement.cancelPath();
      }
    }
  }

  /** @private */
  _decideReturn(heroCell) {
    if (this.patrol.length === 0) {
      this._enterState(AI_STATES.PATROL);
      return;
    }
    if (this.movement.isMoving || this._waypointActive) return;
    if (this.pauseTimer > 0) return;

    const target = this.patrol[this.patrolIndex];
    const grid = this._blockedGrid(heroCell);
    const path = this.pathfinder(grid, this.movement.cell, target);

    if (!path || path.length === 0) {
      this.patrolIndex = (this.patrolIndex + 1) % this.patrol.length;
      this.pauseTimer = Math.max(0, this.aiConfig.patrolRetrySeconds ?? 0);
      return;
    }
    if (path.length === 1) {
      this._enterState(AI_STATES.PATROL);
      this.pauseTimer = Math.max(0, this.aiConfig.patrolPauseSeconds ?? 0);
      return;
    }
    if (this.movement.setPath(path)) {
      this._waypointActive = true;
    }
  }

  /** @private */
  _finishWaypoint(mode) {
    if (!this._waypointActive || this.movement.isMoving) return;
    this._waypointActive = false;
    const target = this.patrol[this.patrolIndex];

    if (cellEquals(this.movement.cell, target)) {
      if (mode === AI_STATES.PATROL) {
        this.patrolIndex = (this.patrolIndex + 1) % this.patrol.length;
        this.pauseTimer = Math.max(0, this.aiConfig.patrolPauseSeconds ?? 0);
      } else {
        this._enterState(AI_STATES.PATROL);
        this.pauseTimer = Math.max(0, this.aiConfig.patrolPauseSeconds ?? 0);
      }
    } else {
      this.pauseTimer = Math.max(0, this.aiConfig.patrolRetrySeconds ?? 0);
    }
  }
}
