/**
 * Controlador puro da ordem de ataque do herói.
 *
 * Responsabilidades:
 * - registrar no máximo uma tentativa de ataque por clique/ordem;
 * - aproximar o herói até uma célula ortogonalmente adjacente e livre do alvo,
 *   recalculando a rota quando o alvo se move ou após um intervalo moderado;
 * - emitir eventos (`attack` ou `unreachable`) para a cena resolver dano,
 *   animação e feedback;
 * - permitir cancelar a ordem sem efeitos colaterais no movimento (a cena
 *   decide quando interromper a rota).
 *
 * Não conhece Phaser, DOM nem sprites.
 */

import { directionBetween } from './directions.js';
import { findPath, findPathToAdjacent, manhattanDistance } from './pathfinder.js';
import { COMBAT_CONFIG } from '../config/combatConfig.js';

/** Eventos emitidos por `HeroCombatController.update()`. */
export const HERO_COMBAT_EVENTS = Object.freeze({
  ATTACK: 'attack',
  UNREACHABLE: 'unreachable',
});

export class HeroCombatController {
  /**
   * @param {{
   *   map: {cols: number, rows: number, isWalkable: (x: number, y: number) => boolean},
   *   movement: import('./movement.js').HeroMovement,
   *   pathfinder?: Function,
   *   adjacentPathfinder?: Function,
   *   isCellOccupied?: ((x: number, y: number) => boolean) | null,
   *   config?: typeof COMBAT_CONFIG,
   * }} dependencies
   */
  constructor({
    map,
    movement,
    pathfinder = findPath,
    adjacentPathfinder = findPathToAdjacent,
    isCellOccupied = null,
    config = COMBAT_CONFIG,
  }) {
    if (!map || typeof map.isWalkable !== 'function') {
      throw new TypeError('HeroCombatController: mapa inválido.');
    }
    if (!movement || typeof movement.setPath !== 'function') {
      throw new TypeError('HeroCombatController: movimento inválido.');
    }
    this.map = map;
    this.movement = movement;
    this.pathfinder = pathfinder;
    this.adjacentPathfinder = adjacentPathfinder;
    this.isCellOccupied = typeof isCellOccupied === 'function' ? isCellOccupied : null;
    this.config = config;

    /** Id do alvo da ordem atual (ou null quando não há ordem). */
    this.targetId = null;
    /** Tempo restante até a próxima tentativa de ataque (segundos). */
    this.attackCooldown = 0;
    /** Tempo restante até o próximo recálculo de rota (segundos). */
    this.repathTimer = 0;
    this._lastTargetCell = null;
  }

  /** @returns {boolean} true enquanto houver uma ordem de ataque pendente. */
  get isTargeting() {
    return this.targetId !== null;
  }

  /** @returns {boolean} true enquanto o ataque estiver em recarga. */
  get isOnCooldown() {
    return this.attackCooldown > 0;
  }

  /**
   * Registra uma ordem de ataque contra o alvo informado. Cada chamada gera,
   * no máximo, uma tentativa de ataque quando o herói estiver adjacente.
   *
   * @param {string} targetId Identificador do alvo no provedor consultado em `update`.
   * @returns {boolean} true se a ordem foi aceita.
   */
  requestAttack(targetId) {
    if (typeof targetId !== 'string' || targetId.length === 0) {
      throw new TypeError('HeroCombatController: targetId inválido.');
    }
    this.targetId = targetId;
    this.repathTimer = 0;
    this._lastTargetCell = null;
    return true;
  }

  /**
   * Cancela a ordem pendente (não mexe na rota já em andamento).
   *
   * @returns {boolean} true se havia uma ordem ativa.
   */
  cancel() {
    const hadOrder = this.targetId !== null;
    this.targetId = null;
    this.repathTimer = 0;
    this._lastTargetCell = null;
    return hadOrder;
  }

  /**
   * Avança apenas os temporizadores (recarga de ataque e recálculo de rota),
   * sem planejar nem emitir eventos. Usado pela cena durante o turno dos
   * inimigos, quando o herói não pode agir mas a recarga continua correndo.
   *
   * @param {number} deltaSeconds Tempo decorrido em segundos.
   * @returns {void}
   */
  tick(deltaSeconds) {
    const dt = Number.isFinite(deltaSeconds) && deltaSeconds > 0 ? deltaSeconds : 0;
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.repathTimer = Math.max(0, this.repathTimer - dt);
  }

  /**
   * Avança cooldown, aproximação e tentativa de ataque.
   *
   * @param {number} deltaSeconds Tempo decorrido em segundos.
   * @param {{getTarget?: (id: string) => ({cell: {x: number, y: number}, alive?: boolean} | null)}} [context]
   *   `getTarget` devolve a célula atual e se o alvo está vivo.
   * @returns {Array<{type: string, targetId: string, direction?: string, targetCell?: {x: number, y: number}}>}
   *   Eventos para a cena consumir neste quadro.
   */
  update(deltaSeconds, { getTarget } = {}) {
    const events = [];
    const dt = Number.isFinite(deltaSeconds) && deltaSeconds > 0 ? deltaSeconds : 0;
    this.tick(dt);

    if (this.targetId === null) return events;

    const target = typeof getTarget === 'function' ? getTarget(this.targetId) : null;
    if (!target || target.alive === false || !target.cell) {
      this.cancel();
      return events;
    }

    const targetCell = { x: target.cell.x, y: target.cell.y };
    const cell = this.movement.cell;
    const distance = manhattanDistance(cell, targetCell);

    if (distance === 0) {
      // Situação anômala (alvo sobreposto ao herói): não há ataque válido.
      this.cancel();
      return events;
    }

    if (distance <= this.config.attackRangeCells) {
      // Adjacente: conclui o passo atual (se houver) e para antes de atacar.
      this.movement.cancelPath();
      if (this.movement.isMoving) return events;

      const direction = directionBetween(cell, targetCell);
      if (direction) this.movement.direction = direction;

      if (this.attackCooldown <= 0) {
        this.attackCooldown = this.config.heroAttackCooldownSeconds;
        events.push(Object.freeze({
          type: HERO_COMBAT_EVENTS.ATTACK,
          targetId: this.targetId,
          direction: direction ?? this.movement.direction,
          targetCell,
        }));
        // Uma ordem = uma tentativa de ataque.
        this.targetId = null;
        this.repathTimer = 0;
        this._lastTargetCell = null;
      }
      return events;
    }

    const targetChanged =
      this._lastTargetCell === null ||
      this._lastTargetCell.x !== targetCell.x ||
      this._lastTargetCell.y !== targetCell.y;
    const needsRepath = !this.movement.isMoving || this.repathTimer <= 0 || targetChanged;
    if (!needsRepath) return events;

    // Para o A*, a célula do alvo e as ocupadas por outros inimigos contam como
    // bloqueadas; a busca mira os vizinhos livres do alvo.
    const grid = {
      cols: this.map.cols,
      rows: this.map.rows,
      isWalkable: (x, y) =>
        this.map.isWalkable(x, y) &&
        !(x === targetCell.x && y === targetCell.y) &&
        !(this.isCellOccupied && this.isCellOccupied(x, y)),
    };
    const path = this.adjacentPathfinder(grid, cell, targetCell, this.pathfinder);
    this._lastTargetCell = targetCell;
    this.repathTimer = this.config.heroRepathSeconds;

    if (path && path.length > 1) {
      this.movement.setPath(path);
    } else if (path && path.length === 1) {
      // Já estava adjacente; garante que nenhuma fila antiga continue.
      this.movement.cancelPath();
    } else {
      events.push(Object.freeze({
        type: HERO_COMBAT_EVENTS.UNREACHABLE,
        targetId: this.targetId,
      }));
      this.cancel();
    }
    return events;
  }
}
