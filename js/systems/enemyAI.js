/**
 * Inteligência artificial pura dos inimigos em modelo de turnos.
 *
 * O inimigo não age sozinho: cada chamada a `takeTurn()` recebe o turno
 * concedido por uma ação válida do herói (passo concluído, tentativa de ataque
 * ou espera). Em cada turno o inimigo decide visão/estado e executa no máximo
 * uma ação principal: atacar (quando hostil, dentro de `attackRangeCells` e com
 * linha de visão livre), iniciar **um** passo ortogonal ou aguardar/investigar.
 * A decisão ofensiva fica centralizada aqui e é emitida como evento `attack`
 * (a cena resolve dano e feedback pelo sistema central de combate).
 *
 * Estados:
 * - `patrol`: percorre os pontos de patrulha em ciclo, um passo por turno, com
 *   pausas em turnos ao chegar;
 * - `alert`: percebeu o herói (ou foi atacado) e gasta o turno de percepção;
 * - `chase`: persegue o herói enquanto o vê, aproximando-se até uma célula
 *   adjacente livre e atacando quando o alvo entra no alcance com linha de
 *   visão livre (sem mover no mesmo turno);
 * - `search`: sem ver o herói, caminha até a última posição conhecida, investiga
 *   por alguns turnos e desiste quando a memória em turnos expira;
 * - `return`: volta ao ponto de patrulha atual e retoma o ciclo;
 * - `dead`: após `kill()`, não pensa nem emite eventos.
 *
 * A visão usa `vision.js` (alcance, cone e linha de visão). O deslocamento
 * reutiliza `HeroMovement` (fila de células ortogonais e interpolação), e o
 * A* recebe uma grade que bloqueia a célula do herói e células informadas pela
 * cena (outros inimigos). Nada aqui conhece Phaser, sprites ou DOM.
 */

import { DIRECTION_DELTAS, directionBetween } from './directions.js';
import { HeroMovement } from './movement.js';
import { findPath, findPathToAdjacent, manhattanDistance } from './pathfinder.js';
import { canSeeTarget, hasLineOfSight } from './vision.js';
import { ENEMY_TYPES } from '../config/enemyConfig.js';

/** Estados da IA (também usados pelo HUD). */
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

/** Tipos de evento emitidos por `takeTurn()`. */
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

const TURN_FIELDS = Object.freeze([
  'alertWaitTurns',
  'patrolPauseTurns',
  'searchPauseTurns',
  'memoryTurns',
  'patrolRetryTurns',
]);

export class EnemyAI {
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
    id = 'enemy-0',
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
      throw new TypeError('EnemyAI: x e y devem ser inteiros.');
    }
    if (!map || typeof map.isWalkable !== 'function') {
      throw new TypeError('EnemyAI: mapa inválido.');
    }
    if (!DIRECTION_DELTAS[facing]) {
      throw new RangeError(`EnemyAI: direção inicial inválida "${facing}".`);
    }
    if (!config || !config.vision || !config.ai) {
      throw new TypeError('EnemyAI: configuração do inimigo inválida.');
    }
    if (!Number.isFinite(config.tileDurationSeconds) || config.tileDurationSeconds <= 0) {
      throw new RangeError('EnemyAI: tileDurationSeconds deve ser positivo.');
    }
    for (const field of TURN_FIELDS) {
      const value = config.ai[field];
      if (!Number.isFinite(value) || value < 0) {
        throw new RangeError(`EnemyAI: ${field} deve ser um número não negativo.`);
      }
    }
    if (!Number.isInteger(config.ai.attackRangeCells) || config.ai.attackRangeCells < 1) {
      throw new RangeError('EnemyAI: attackRangeCells deve ser um inteiro positivo.');
    }
    if (!Array.isArray(patrol)) {
      throw new TypeError('EnemyAI: patrol deve ser uma lista.');
    }
    for (const point of patrol) {
      if (!isCell(point)) {
        throw new TypeError('EnemyAI: ponto de patrulha inválido.');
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
    this.alive = true;
    this.seesHero = false;
    this.lastKnownHero = null;
    /** Turnos consecutivos sem ver o herói (usado na busca). */
    this.turnsSinceSeen = 0;
    /** Turnos de pausa/espera restantes no estado atual. */
    this.waitTurns = 0;

    this._searchWaiting = false;
  }

  /** @returns {{x: number, y: number}} Célula de referência atual. */
  get cell() {
    return this.movement.cell;
  }

  /**
   * Executa **um** turno do inimigo (no máximo uma ação principal).
   *
   * Deve ser chamado quando o movimento anterior já terminou; se ainda houver
   * um passo em andamento, o turno é ignorado. O inimigo pode emitir no máximo
   * um evento `attack` (sem iniciar passo no mesmo turno) ou iniciar no máximo
   * um passo (`movement.isMoving`); quando não ataca nem se move, apenas
   * aguarda/investiga. A cena anima o passo/ataque e só então concede o
   * próximo turno.
   *
   * @param {{
   *   hero?: ({x: number, y: number, alive?: boolean} | null),
   *   isCellBlocked?: ((x: number, y: number) => boolean) | null,
   * }} [context] `hero` é a célula atual do herói (e se está vivo);
   *   `isCellBlocked` bloqueia células adicionais no A* (ex.: outros inimigos).
   * @returns {Array<{type: string, enemyId: string, direction: string, target: {x: number, y: number}}>}
   *   Lista vazia ou com um único evento `attack` congelado.
   */
  takeTurn({ hero = null, isCellBlocked = null } = {}) {
    if (!this.alive || this.movement.isMoving) return [];

    const current = this.movement.cell;
    const heroCell = this._validHeroCell(hero);

    if (!heroCell) {
      this.seesHero = false;
      this.lastKnownHero = null;
      this.turnsSinceSeen = 0;
      this._searchWaiting = false;
      if (this.state !== AI_STATES.PATROL && this.state !== AI_STATES.RETURN) {
        this._enterState(AI_STATES.RETURN);
      }
    }

    /**
     * Em perseguição, um herói dentro do alcance de ataque com linha de visão
     * livre continua visível mesmo que o último passo o tenha deixado fora do
     * cone: o inimigo já o vinha seguindo e o passo pode tê-lo deixado ao lado.
     */
    const sees = Boolean(heroCell) && (
      canSeeTarget(this.map, current, this.movement.direction, heroCell, this.vision) ||
      (
        this.state === AI_STATES.CHASE &&
        this._inAttackRange(current, heroCell) &&
        hasLineOfSight(this.map, current, heroCell)
      )
    );
    this.seesHero = sees;

    if (sees) {
      this.lastKnownHero = { x: heroCell.x, y: heroCell.y };
      this.turnsSinceSeen = 0;
      if (
        this.state === AI_STATES.PATROL ||
        this.state === AI_STATES.SEARCH ||
        this.state === AI_STATES.RETURN
      ) {
        // Entrar em alerta consome o turno de percepção; o ataque (se houver)
        // acontece nos turnos seguintes, já em perseguição.
        this._enterState(AI_STATES.ALERT);
        this.waitTurns = Math.max(0, this.aiConfig.alertWaitTurns ?? 0);
        this._faceToward(current, heroCell);
        return [];
      }
    } else if (heroCell) {
      this.turnsSinceSeen += 1;
    }

    switch (this.state) {
      case AI_STATES.PATROL:
        return this._decidePatrol(current, heroCell, isCellBlocked);
      case AI_STATES.ALERT:
        return this._decideAlert(current, sees, heroCell, isCellBlocked);
      case AI_STATES.CHASE:
        return this._decideChase(current, sees, heroCell, isCellBlocked);
      case AI_STATES.SEARCH:
        return this._decideSearch(current, heroCell, isCellBlocked);
      case AI_STATES.RETURN:
        return this._decideReturn(current, heroCell, isCellBlocked);
      default:
        return [];
    }
  }

  /**
   * Avisa que o inimigo foi atacado (mesmo sem ter visto o agressor):
   * registra a célula do atacante como última posição conhecida, vira-se para
   * o agressor e entra em alerta (ou mantém a perseguição em andamento). O
   * contra-ataque acontece pelo turno normal de `takeTurn()`, respeitando
   * estado, alcance e linha de visão.
   *
   * @param {{x: number, y: number}} attackerCell Célula do atacante.
   * @returns {void}
   */
  onAttacked(attackerCell) {
    if (!this.alive) return;
    if (!isCell(attackerCell)) {
      throw new TypeError('EnemyAI.onAttacked: célula inválida.');
    }
    this.lastKnownHero = { x: attackerCell.x, y: attackerCell.y };
    this.turnsSinceSeen = 0;
    if (this.state === AI_STATES.CHASE) return;
    this.seesHero = false;
    this._faceToward(this.movement.cell, attackerCell);
    this._enterState(AI_STATES.ALERT);
    this.waitTurns = Math.max(0, this.aiConfig.alertWaitTurns ?? 0);
  }

  /**
   * Marca o inimigo como morto: interrompe imediatamente a movimentação e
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
    this.turnsSinceSeen = 0;
    this.waitTurns = 0;
    this._searchWaiting = false;
    this.movement.halt();
  }

  // ---------------------------------------------------------------------------
  // Decisões por estado (no máximo uma ação principal por turno)
  // ---------------------------------------------------------------------------

  /** @private */
  _validHeroCell(hero) {
    if (!hero || hero.alive === false) return null;
    if (!Number.isInteger(hero.x) || !Number.isInteger(hero.y)) return null;
    return { x: hero.x, y: hero.y };
  }

  /** @private */
  _enterState(state) {
    this.state = state;
    this.waitTurns = 0;
    this._searchWaiting = false;
    if (state !== AI_STATES.DEAD) this.movement.cancelPath();
  }

  /** @private */
  _faceToward(from, to) {
    const direction = facingToward(from, to);
    if (direction) this.movement.direction = direction;
  }

  /**
   * Grade do A*: mapa estático + célula do herói + bloqueios extras da cena.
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

  /** @private */
  _inAttackRange(a, b) {
    const distance = manhattanDistance(a, b);
    return distance >= 1 && distance <= this.aiConfig.attackRangeCells;
  }

  /**
   * Decide o ataque corpo a corpo (respeita `attackRangeCells` e linha de
   * visão). Quando ataca, encara o alvo e devolve o único evento do turno.
   * @private
   * @returns {object | null}
   */
  _attackEvent(current, heroCell) {
    if (!heroCell || !this._inAttackRange(current, heroCell)) return null;
    if (!hasLineOfSight(this.map, current, heroCell)) return null;

    const direction =
      directionBetween(current, heroCell) ??
      facingToward(current, heroCell) ??
      this.movement.direction;
    this.movement.cancelPath();
    this.movement.direction = direction;
    return Object.freeze({
      type: AI_EVENTS.ATTACK,
      enemyId: this.id,
      direction,
      target: Object.freeze({ x: heroCell.x, y: heroCell.y }),
    });
  }

  /**
   * Inicia somente o primeiro passo de um caminho completo (inclui a origem).
   * @private
   */
  _startStep(path) {
    if (!Array.isArray(path) || path.length < 2) return false;
    const first = { x: path[0].x, y: path[0].y };
    const next = { x: path[1].x, y: path[1].y };
    return this.movement.setPath([first, next]);
  }

  /** @private */
  _decidePatrol(current, heroCell, isCellBlocked) {
    if (this.patrol.length === 0) return [];
    const target = this.patrol[this.patrolIndex];

    if (cellEquals(current, target)) {
      this.patrolIndex = (this.patrolIndex + 1) % this.patrol.length;
      this.waitTurns = Math.max(0, this.aiConfig.patrolPauseTurns ?? 0);
      return [];
    }
    if (this.waitTurns > 0) {
      this.waitTurns -= 1;
      return [];
    }

    const grid = this._movementGrid(heroCell, isCellBlocked);
    const path = this.pathfinder(grid, current, target);
    if (!path || path.length === 0) {
      this.patrolIndex = (this.patrolIndex + 1) % this.patrol.length;
      this.waitTurns = Math.max(0, this.aiConfig.patrolRetryTurns ?? 0);
      return [];
    }
    if (path.length === 1) {
      this.patrolIndex = (this.patrolIndex + 1) % this.patrol.length;
      this.waitTurns = Math.max(0, this.aiConfig.patrolPauseTurns ?? 0);
      return [];
    }
    this._startStep(path);
    return [];
  }

  /** @private */
  _decideAlert(current, sees, heroCell, isCellBlocked) {
    if (sees && heroCell) this._faceToward(current, heroCell);
    if (this.waitTurns > 0) {
      this.waitTurns -= 1;
      return [];
    }
    if (sees && heroCell) {
      this._enterState(AI_STATES.CHASE);
      return this._decideChase(current, true, heroCell, isCellBlocked);
    }
    if (this.lastKnownHero) {
      this._enterState(AI_STATES.SEARCH);
      return this._decideSearch(current, heroCell, isCellBlocked);
    }
    this._enterState(AI_STATES.RETURN);
    return this._decideReturn(current, heroCell, isCellBlocked);
  }

  /** @private */
  _decideChase(current, sees, heroCell, isCellBlocked) {
    if (!sees || !heroCell) {
      if (this.lastKnownHero) {
        this._enterState(AI_STATES.SEARCH);
        return this._decideSearch(current, heroCell, isCellBlocked);
      }
      this._enterState(AI_STATES.RETURN);
      return this._decideReturn(current, heroCell, isCellBlocked);
    }

    // Atacar é a ação principal do turno: não inicia passo na mesma decisão.
    const attack = this._attackEvent(current, heroCell);
    if (attack) return [attack];

    const grid = this._movementGrid(heroCell, isCellBlocked);
    const path = this.adjacentPathfinder(grid, current, heroCell, this.pathfinder);
    if (path && path.length > 1) {
      this._startStep(path);
      return [];
    }
    if (path && path.length === 1) {
      this.movement.cancelPath();
      this._faceToward(current, heroCell);
      return [];
    }
    if (this.lastKnownHero) {
      this._enterState(AI_STATES.SEARCH);
      return this._decideSearch(current, heroCell, isCellBlocked);
    }
    this._enterState(AI_STATES.RETURN);
    return [];
  }

  /** @private */
  _decideSearch(current, heroCell, isCellBlocked) {
    if (this._searchWaiting) {
      if (this.waitTurns > 0) {
        this.waitTurns -= 1;
        return [];
      }
      this._searchWaiting = false;
      this.lastKnownHero = null;
      this._enterState(AI_STATES.RETURN);
      return [];
    }
    if (!this.lastKnownHero) {
      this._enterState(AI_STATES.RETURN);
      return [];
    }
    if (this.turnsSinceSeen > (this.aiConfig.memoryTurns ?? 0)) {
      this.lastKnownHero = null;
      this._enterState(AI_STATES.RETURN);
      return [];
    }
    if (cellEquals(current, this.lastKnownHero)) {
      this._searchWaiting = true;
      this.waitTurns = Math.max(0, this.aiConfig.searchPauseTurns ?? 0);
      this.movement.cancelPath();
      return [];
    }

    const grid = this._movementGrid(heroCell, isCellBlocked);
    // A última posição pode estar ocupada pelo próprio herói; nesse caso o
    // inimigo aproxima-se até um vizinho livre e investiga dali.
    let path = this.pathfinder(grid, current, this.lastKnownHero);
    if (!path) {
      path = this.adjacentPathfinder(grid, current, this.lastKnownHero, this.pathfinder);
    }
    if (path && path.length > 1) {
      this._startStep(path);
      return [];
    }
    if (path && path.length === 1) {
      this._searchWaiting = true;
      this.waitTurns = Math.max(0, this.aiConfig.searchPauseTurns ?? 0);
      this.movement.cancelPath();
      return [];
    }
    this._searchWaiting = true;
    this.waitTurns = Math.max(0, this.aiConfig.searchPauseTurns ?? 0);
    this.movement.cancelPath();
    return [];
  }

  /** @private */
  _decideReturn(current, heroCell, isCellBlocked) {
    if (this.patrol.length === 0) {
      this._enterState(AI_STATES.PATROL);
      return [];
    }
    const target = this.patrol[this.patrolIndex];
    if (cellEquals(current, target)) {
      this._enterState(AI_STATES.PATROL);
      this.waitTurns = Math.max(0, this.aiConfig.patrolPauseTurns ?? 0);
      return [];
    }
    if (this.waitTurns > 0) {
      this.waitTurns -= 1;
      return [];
    }

    const grid = this._movementGrid(heroCell, isCellBlocked);
    const path = this.pathfinder(grid, current, target);
    if (!path || path.length === 0) {
      this.patrolIndex = (this.patrolIndex + 1) % this.patrol.length;
      this.waitTurns = Math.max(0, this.aiConfig.patrolRetryTurns ?? 0);
      return [];
    }
    if (path.length === 1) {
      this._enterState(AI_STATES.PATROL);
      this.waitTurns = Math.max(0, this.aiConfig.patrolPauseTurns ?? 0);
      return [];
    }
    this._startStep(path);
    return [];
  }
}
