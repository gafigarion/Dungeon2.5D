/**
 * Orquestração pura entre cliques de destino, A* e o modelo de movimento.
 * Não depende do Phaser: recebe um mapa (DungeonMap), um HeroMovement e uma
 * função de busca de caminho, e devolve o resultado da intenção de movimento.
 */

import { findPath } from './pathfinder.js';

/** Resultados possíveis de uma tentativa de mover-se para uma célula. */
export const MOVE_STATUS = Object.freeze({
  MOVING: 'moving',
  ARRIVING: 'arriving',
  ARRIVED: 'arrived',
  BLOCKED: 'blocked',
  UNREACHABLE: 'unreachable',
});

export class HeroNavigator {
  /**
   * @param {{map: object, movement: object, pathfinder?: Function}} dependencies
   */
  constructor({ map, movement, pathfinder = findPath }) {
    this.map = map;
    this.movement = movement;
    this.pathfinder = pathfinder;
  }

  /**
   * Tenta iniciar (ou substituir) a rota do herói até a célula clicada.
   *
   * - Célula bloqueada: não altera a rota atual; retorna BLOCKED.
   * - Célula atual (parado): retorna ARRIVED sem alterar nada.
   * - Célula de referência durante um passo: conclui o passo e para (ARRIVING).
   * - Sem rota possível: não altera a rota atual; retorna UNREACHABLE.
   * - Caso contrário, define a nova rota e retorna MOVING.
   *
   * @param {{x: number, y: number}} goal Célula de destino.
   * @returns {{status: string, target: {x: number, y: number} | null, path: Array<{x: number, y: number}> | null}}
   */
  requestMoveTo(goal) {
    if (!goal || !Number.isInteger(goal.x) || !Number.isInteger(goal.y)) {
      return { status: MOVE_STATUS.BLOCKED, target: null, path: null };
    }
    const target = { x: goal.x, y: goal.y };

    if (!this.map.isWalkable(target.x, target.y)) {
      return { status: MOVE_STATUS.BLOCKED, target, path: null };
    }

    const start = this.movement.cell;
    if (start.x === target.x && start.y === target.y) {
      if (this.movement.isMoving) {
        this.movement.setPath([start]);
        return { status: MOVE_STATUS.ARRIVING, target, path: [start] };
      }
      return { status: MOVE_STATUS.ARRIVED, target, path: [start] };
    }

    const path = this.pathfinder(this.map, start, target);
    if (!path) {
      return { status: MOVE_STATUS.UNREACHABLE, target, path: null };
    }
    if (!this.movement.setPath(path)) {
      return { status: MOVE_STATUS.UNREACHABLE, target, path: null };
    }
    return { status: MOVE_STATUS.MOVING, target, path };
  }

  /**
   * Cancela a rota pendente; se o herói estiver em movimento, ele conclui o
   * passo atual e para no centro da próxima célula.
   *
   * @returns {boolean} true se havia rota ou passo em andamento.
   */
  cancel() {
    return this.movement.cancelPath();
  }
}
