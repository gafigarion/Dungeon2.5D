/**
 * Interface HTML (DOM) sobreposta ao canvas.
 * Cuida apenas de exibir textos e repassar cliques dos botões; não conhece
 * regras do jogo, mapa ou Phaser.
 */

import { DIRECTION_LABELS } from '../systems/directions.js';

/**
 * Formata uma célula lógica (base 0) para exibição humana (base 1).
 *
 * @param {{x: number, y: number}} cell
 * @returns {string} Ex.: "(5, 16)".
 */
export function formatCell(cell) {
  return `(${cell.x + 1}, ${cell.y + 1})`;
}

/**
 * Texto amigável da direção encarada.
 *
 * @param {string} direction Constante de DIRECTIONS.
 * @returns {string}
 */
export function formatDirection(direction) {
  return DIRECTION_LABELS[direction] ?? '—';
}

export class Hud {
  /**
   * @param {Document} [doc] Documento usado (injetável para testes).
   */
  constructor(doc = document) {
    this.doc = doc;
    this.el = {
      hud: doc.getElementById('hud'),
      loading: doc.getElementById('loading'),
      loadingFill: doc.getElementById('loading-bar-fill'),
      loadingText: doc.getElementById('loading-text'),
      loadingError: doc.getElementById('loading-error'),
      mapName: doc.getElementById('hud-map-name'),
      position: doc.getElementById('hud-position'),
      facing: doc.getElementById('hud-facing'),
      state: doc.getElementById('hud-state'),
      route: doc.getElementById('hud-route'),
      hover: doc.getElementById('hud-hover'),
      hoverCell: doc.getElementById('hud-hover-cell'),
      zoom: doc.getElementById('hud-zoom'),
      toast: doc.getElementById('hud-toast'),
      buttons: Array.from(doc.querySelectorAll('#hud [data-action]')),
    };
    this._toastTimer = null;
  }

  /** Mostra o overlay de carregamento (estado inicial). */
  showLoading() {
    if (this.el.loading) {
      this.el.loading.hidden = false;
      this.el.loading.classList.remove('is-error');
    }
    if (this.el.loadingError) {
      this.el.loadingError.hidden = true;
      this.el.loadingError.textContent = '';
    }
    this.setLoadingProgress(0);
  }

  /**
   * Atualiza a barra de progresso do carregamento.
   *
   * @param {number} value Fração entre 0 e 1.
   */
  setLoadingProgress(value) {
    const clamped = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
    const percentage = Math.round(clamped * 100);
    if (this.el.loadingFill) this.el.loadingFill.style.width = `${percentage}%`;
    if (this.el.loadingText) this.el.loadingText.textContent = `Carregando recursos… ${percentage}%`;
  }

  /** Esconde o overlay de carregamento e exibe o HUD. */
  finishLoading() {
    if (this.el.loading) this.el.loading.hidden = true;
    if (this.el.hud) this.el.hud.hidden = false;
  }

  /**
   * Exibe um erro de carregamento no overlay, com orientação de uso.
   *
   * @param {string} message Mensagem principal.
   */
  showLoadError(message) {
    if (this.el.loading) {
      this.el.loading.hidden = false;
      this.el.loading.classList.add('is-error');
    }
    if (this.el.loadingText) this.el.loadingText.textContent = 'Falha ao carregar os recursos.';
    if (this.el.loadingError) {
      this.el.loadingError.hidden = false;
      this.el.loadingError.textContent = message;
    }
    if (this.el.hud) this.el.hud.hidden = true;
  }

  /**
   * Associa os botões do HUD a callbacks.
   *
   * @param {{onCenter?: Function, onZoomIn?: Function, onZoomOut?: Function, onCancel?: Function}} handlers
   * @returns {Function} Função para remover os listeners.
   */
  bind(handlers = {}) {
    const map = {
      center: handlers.onCenter,
      'zoom-in': handlers.onZoomIn,
      'zoom-out': handlers.onZoomOut,
      cancel: handlers.onCancel,
    };
    const listeners = [];
    for (const button of this.el.buttons) {
      const action = button.dataset.action;
      const callback = map[action];
      if (!callback) continue;
      const listener = (event) => {
        event.preventDefault();
        callback();
      };
      button.addEventListener('click', listener);
      listeners.push([button, listener]);
    }
    return () => {
      for (const [button, listener] of listeners) button.removeEventListener('click', listener);
    };
  }

  /** @param {string} name Nome do mapa. */
  setMapName(name) {
    if (this.el.mapName) this.el.mapName.textContent = name;
  }

  /**
   * Atualiza posição e direção do herói no painel de status.
   *
   * @param {{x: number, y: number}} cell Célula de referência.
   * @param {string} direction Direção encarada.
   */
  setHero(cell, direction) {
    if (this.el.position) this.el.position.textContent = formatCell(cell);
    if (this.el.facing) this.el.facing.textContent = formatDirection(direction);
  }

  /** @param {string} text Estado atual (ex.: "Parado", "Andando"). */
  setState(text) {
    if (this.el.state) this.el.state.textContent = text;
  }

  /** @param {string} text Resumo da rota. */
  setRoute(text) {
    if (this.el.route) this.el.route.textContent = text;
  }

  /**
   * Informa o que está sob o cursor.
   *
   * @param {string} label Descrição da célula/obstáculo.
   * @param {{x: number, y: number} | null} cell Célula ou null quando fora do mapa.
   */
  setHover(label, cell) {
    if (this.el.hover) this.el.hover.textContent = label;
    if (this.el.hoverCell) this.el.hoverCell.textContent = cell ? formatCell(cell) : '';
  }

  /**
   * Exibe o zoom atual da câmera.
   *
   * @param {number} zoom
   */
  setZoom(zoom) {
    if (this.el.zoom) this.el.zoom.textContent = `${zoom.toFixed(2)}×`;
  }

  /**
   * Mostra uma mensagem temporária no rodapé do HUD.
   *
   * @param {string} text Mensagem.
   * @param {{durationMs?: number, tone?: 'info'|'warn'|'good'}} [options]
   */
  setStatus(text, { durationMs = 2600, tone = 'info' } = {}) {
    const toast = this.el.toast;
    if (!toast) return;
    toast.textContent = text;
    toast.dataset.tone = tone;
    toast.classList.add('is-visible');
    if (this._toastTimer) clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      toast.classList.remove('is-visible');
      this._toastTimer = null;
    }, durationMs);
  }

  /** Remove listeners/timers pendentes. */
  destroy() {
    if (this._toastTimer) clearTimeout(this._toastTimer);
    this._toastTimer = null;
  }
}
