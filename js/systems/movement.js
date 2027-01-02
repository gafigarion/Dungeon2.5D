/**
 * Modelo puro de movimentação do herói sobre a grade.
 *
 * Responsabilidades:
 * - percorrer uma fila de células adjacentes (ortogonais), interpolando a
 *   posição lógica entre o centro de uma célula e o da próxima;
 * - informar a posição lógica interpolada, a direção encarada e se está parado;
 * - permitir substituir a rota no meio do caminho sem "teleportar" o herói:
 *   o passo atual sempre termina e a nova rota passa a valer a partir da
 *   célula de destino desse passo;
 * - cancelar a rota: o passo atual termina e a fila é descartada (ou, com
 *   `dropUnstarted`, um passo ainda em progresso 0 é descartado sem sair do
 *   centro da célula atual);
 * - avançar apenas a interpolação visual (até o limite da célula, sem concluir
 *   o passo) e concluir o passo pendente depois, preservando o tempo excedente
 *   para o próximo passo. Isso permite continuidade visual durante o turno dos
 *   inimigos sem antecipar a lógica nem os turnos.
 *
 * Não conhece Phaser, sprites, câmera nem mapa — apenas coordenadas e tempo.
 */

import { directionBetween } from './directions.js';
import { MOVEMENT_CONFIG } from '../config/movementConfig.js';

export class HeroMovement {
  /**
   * @param {{x: number, y: number, facing?: string, tileDuration?: number}} options
   */
  constructor({ x, y, facing = 'se', tileDuration = MOVEMENT_CONFIG.stepDurationSeconds }) {
    if (!Number.isInteger(x) || !Number.isInteger(y)) {
      throw new TypeError('HeroMovement: x e y devem ser inteiros.');
    }
    if (!Number.isFinite(tileDuration) || tileDuration <= 0) {
      throw new RangeError('HeroMovement: tileDuration deve ser um número positivo.');
    }

    /** Célula de origem do passo atual (ou célula atual quando parado). */
    this.from = { x, y };
    /** Célula de destino do passo atual (igual a `from` quando parado). */
    this.to = { x, y };
    /** Próximas células da rota, na ordem de visita. */
    this.queue = [];
    /** Progresso do passo atual, de 0 (início) a 1 (chegada). */
    this.progress = 0;
    /** Direção encarada pelo personagem. */
    this.direction = facing;
    /** Duração de um passo entre células vizinhas, em segundos. */
    this.tileDuration = tileDuration;
    /**
     * Contador de passos concluídos. A cena usa esse número para detectar o
     * término de cada célula percorrida (um turno) sem depender de tempo.
     */
    this.completedSteps = 0;
  }

  /** @returns {boolean} true enquanto houver um passo em andamento. */
  get isMoving() {
    return this.from.x !== this.to.x || this.from.y !== this.to.y;
  }

  /**
   * Um passo está pendente quando a interpolação chegou ao fim da célula
   * (progresso 1) mas a conclusão lógica ainda não foi autorizada. Nesse
   * estado `completedSteps` não foi incrementado e o próximo turno ainda não
   * abriu; o herói aguarda o limite da célula até a cena liberar a conclusão.
   *
   * @returns {boolean}
   */
  get isStepPending() {
    return this.isMoving && this.progress >= 1;
  }

  /**
   * Célula de referência para planejamento: se estiver andando, é a célula
   * para onde o passo atual vai terminar; se parado, é a célula atual.
   *
   * @returns {{x: number, y: number}} Cópia da célula de referência.
   */
  get cell() {
    return { x: this.to.x, y: this.to.y };
  }

  /**
   * Posição lógica interpolada (pode ser fracionária) para renderização.
   *
   * @returns {{x: number, y: number}}
   */
  get position() {
    const t = this.isMoving ? this.progress : 0;
    return {
      x: this.from.x + (this.to.x - this.from.x) * t,
      y: this.from.y + (this.to.y - this.from.y) * t,
    };
  }

  /**
   * Células que ainda serão visitadas, começando pelo destino do passo atual.
   * Inclui a célula final. Vazio quando o herói está parado.
   *
   * @returns {Array<{x: number, y: number}>}
   */
  get remainingCells() {
    if (!this.isMoving) return [];
    return [{ x: this.to.x, y: this.to.y }, ...this.queue.map((cell) => ({ x: cell.x, y: cell.y }))];
  }

  /**
   * Define uma nova rota. A rota deve começar na célula de referência
   * (`this.cell`) e conter apenas passos ortogonais válidos (adjacentes).
   *
   * - Parado: começa o primeiro passo imediatamente (retorna false se a rota
   *   não tiver nenhum passo).
   * - Andando: o passo atual é preservado e a fila é substituída; se a nova
   *   rota terminar na célula de referência, o herói apenas completa o passo
   *   atual e para.
   *
   * @param {Array<{x: number, y: number}>} path Caminho completo, incluindo o início.
   * @returns {boolean} true se a rota foi aceita.
   */
  setPath(path) {
    if (!Array.isArray(path) || path.length === 0) return false;

    const reference = this.cell;
    const first = path[0];
    if (!first || first.x !== reference.x || first.y !== reference.y) return false;

    for (let i = 1; i < path.length; i += 1) {
      if (!directionBetween(path[i - 1], path[i])) return false;
    }

    const upcoming = path.slice(1).map((cell) => ({ x: cell.x, y: cell.y }));

    if (this.isMoving) {
      this.queue = upcoming;
      return true;
    }

    if (upcoming.length === 0) return false;

    this.queue = upcoming;
    this._startNextStep();
    return true;
  }

  /**
   * Cancela a rota pendente. Se houver um passo em andamento, ele é concluído
   * para que o herói pare sempre no centro de uma célula.
   *
   * Com `{ dropUnstarted: true }`, um passo que ainda está em progresso 0
   * (iniciado automaticamente após concluir uma célula, mas sem deslocamento
   * visual) também é descartado, deixando o herói parado na célula atual. É o
   * usado pela espera de turno para não andar uma célula extra.
   *
   * @param {{dropUnstarted?: boolean}} [options]
   * @returns {boolean} true se havia algo para cancelar (passo em andamento ou fila).
   */
  cancelPath({ dropUnstarted = false } = {}) {
    const hadRoute = this.isMoving || this.queue.length > 0;
    this.queue = [];
    if (dropUnstarted && this.isMoving && this.progress === 0) {
      this.to = { x: this.from.x, y: this.from.y };
    }
    return hadRoute;
  }

  /**
   * Interrompe imediatamente qualquer passo em andamento, posicionando o
   * personagem no centro da célula de destino do passo (`to`). É usada em
   * mortes/derrota, quando não faz sentido concluir a interpolação visual.
   *
   * @returns {boolean} true se havia passo em andamento ou fila pendente.
   */
  halt() {
    const hadRoute = this.isMoving || this.queue.length > 0;
    this.queue = [];
    this.from = { x: this.to.x, y: this.to.y };
    this.progress = 0;
    return hadRoute;
  }

  /**
   * Reposiciona o herói instantaneamente em uma célula (usado na travessia de
   * portas). Limpa a fila de movimento sem incrementar `completedSteps`, pois o
   * turno da travessia é controlado separadamente pela cena.
   *
   * @param {number} x Coluna de destino.
   * @param {number} y Linha de destino.
   * @param {string} [facing] Direção opcional após o reposicionamento.
   */
  teleport(x, y, facing) {
    if (!Number.isInteger(x) || !Number.isInteger(y)) {
      throw new TypeError('HeroMovement.teleport: x e y devem ser inteiros.');
    }
    this.queue = [];
    this.from = { x, y };
    this.to = { x, y };
    this.progress = 0;
    if (facing) this.direction = facing;
  }

  /**
   * Avança a simulação. Aceita deltas grandes (ex.: após uma aba em segundo
   * plano) e conclui quantos passos forem necessários no intervalo.
   *
   * @param {number} deltaSeconds Tempo decorrido em segundos.
   * @returns {void}
   */
  update(deltaSeconds) {
    if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return;

    let remainingTime = deltaSeconds;
    while (remainingTime > 0 && this.isMoving) {
      const stepTimeLeft = (1 - this.progress) * this.tileDuration;
      if (remainingTime < stepTimeLeft) {
        this.progress += remainingTime / this.tileDuration;
        remainingTime = 0;
      } else {
        remainingTime -= stepTimeLeft;
        this._completeStep();
      }
    }
  }

  /**
   * Avança apenas a interpolação visual, sem concluir passos. O progresso é
   * limitado a 1 (fim da célula atual): ao chegar lá o passo fica pendente
   * (`isStepPending`) até `completePendingStep()`. Nenhum `completedSteps` é
   * incrementado e a fila não é iniciada.
   *
   * @param {number} deltaSeconds Tempo decorrido em segundos.
   * @returns {number} Tempo excedente em segundos que não coube no passo atual
   *   (0 enquanto o passo ainda não chegou ao fim; o próprio delta quando o
   *   herói está parado ou o passo já está pendente).
   */
  advanceVisual(deltaSeconds) {
    if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return 0;
    if (!this.isMoving) return deltaSeconds;
    if (this.progress >= 1) return deltaSeconds;

    const stepTimeLeft = (1 - this.progress) * this.tileDuration;
    if (deltaSeconds < stepTimeLeft) {
      this.progress += deltaSeconds / this.tileDuration;
      return 0;
    }
    this.progress = 1;
    // Protege contra resíduo negativo de ponto flutuante quando o delta
    // coincide exatamente com o tempo restante do passo.
    return Math.max(0, deltaSeconds - stepTimeLeft);
  }

  /**
   * Conclui o passo pendente (progresso 1), incrementando `completedSteps` uma
   * única vez e iniciando o próximo passo da fila, se houver. Não consome
   * tempo nem interpola: serve à cena quando libera a conclusão lógica (ex.:
   * ao terminar o turno dos inimigos).
   *
   * @returns {boolean} true se havia um passo pendente e ele foi concluído.
   */
  completePendingStep() {
    if (!this.isStepPending) return false;
    this._completeStep();
    return true;
  }

  /**
   * Avança um quadro no ritmo da fase do herói: interpola até o fim do passo
   * atual e, se chegar lá, conclui-o — no máximo uma conclusão por chamada,
   * garantindo que um quadro nunca abra mais de um turno. O tempo excedente é
   * devolvido para ser aplicado visualmente ao próximo passo (já durante o
   * turno dos inimigos) sem concluí-lo.
   *
   * @param {number} deltaSeconds Tempo decorrido em segundos.
   * @returns {{completed: boolean, leftoverSeconds: number}}
   */
  advanceStep(deltaSeconds) {
    if (!this.isMoving) return { completed: false, leftoverSeconds: 0 };
    const leftoverSeconds = this.advanceVisual(deltaSeconds);
    const completed = this.isStepPending ? this.completePendingStep() : false;
    return { completed, leftoverSeconds };
  }

  /** Inicia o próximo passo da fila a partir da célula atual. @private */
  _startNextStep() {
    const next = this.queue.shift();
    const direction = directionBetween(this.to, next);
    this.from = { x: this.to.x, y: this.to.y };
    this.to = { x: next.x, y: next.y };
    this.progress = 0;
    if (direction) this.direction = direction;
  }

  /** Finaliza o passo atual e, se houver fila, inicia o próximo. @private */
  _completeStep() {
    this.completedSteps += 1;
    const completed = this.to;
    this.from = { x: completed.x, y: completed.y };
    this.progress = 0;

    if (this.queue.length > 0) {
      const next = this.queue.shift();
      const direction = directionBetween(this.from, next);
      this.to = { x: next.x, y: next.y };
      if (direction) this.direction = direction;
    } else {
      this.to = { x: this.from.x, y: this.from.y };
    }
  }
}
