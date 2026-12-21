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
      heroHpBar: doc.getElementById('hud-hero-hp-bar'),
      heroHpFill: doc.getElementById('hud-hero-hp-fill'),
      heroHpText: doc.getElementById('hud-hero-hp'),
      heroAtk: doc.getElementById('hud-hero-atk'),
      heroDef: doc.getElementById('hud-hero-def'),
      heroEva: doc.getElementById('hud-hero-eva'),
      enemyPanel: doc.getElementById('hud-enemy-panel'),
      enemyName: doc.getElementById('hud-enemy-name'),
      enemyState: doc.getElementById('hud-enemy-state'),
      enemyHpBar: doc.getElementById('hud-enemy-hp-bar'),
      enemyHpFill: doc.getElementById('hud-enemy-hp-fill'),
      enemyHpText: doc.getElementById('hud-enemy-hp'),
      floaters: doc.getElementById('hud-floaters'),
      defeatOverlay: doc.getElementById('defeat-overlay'),
      buttons: Array.from(doc.querySelectorAll('#hud [data-action]')),
    };
    this._toastTimer = null;
    this._floaterTimers = new Set();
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
   * @param {{
   *   onCenter?: Function,
   *   onZoomIn?: Function,
   *   onZoomOut?: Function,
   *   onCancel?: Function,
   *   onRestart?: Function,
   * }} handlers
   * @returns {Function} Função para remover os listeners.
   */
  bind(handlers = {}) {
    const map = {
      center: handlers.onCenter,
      'zoom-in': handlers.onZoomIn,
      'zoom-out': handlers.onZoomOut,
      cancel: handlers.onCancel,
      restart: handlers.onRestart,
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
   * Atualiza o painel de vitais do herói (PV e atributos).
   *
   * @param {{maxHp: number, hp: number, atk: number, def: number, eva: number}} stats
   */
  setHeroVitals(stats) {
    if (!stats) return;
    const fraction = stats.maxHp > 0 ? Math.max(0, Math.min(1, stats.hp / stats.maxHp)) : 0;
    if (this.el.heroHpFill) {
      this.el.heroHpFill.style.width = `${(fraction * 100).toFixed(1)}%`;
      this.el.heroHpFill.classList.toggle('is-low', fraction <= 0.3);
    }
    if (this.el.heroHpText) this.el.heroHpText.textContent = `${stats.hp}/${stats.maxHp}`;
    if (this.el.heroHpBar) {
      this.el.heroHpBar.setAttribute('aria-valuemax', String(stats.maxHp));
      this.el.heroHpBar.setAttribute('aria-valuenow', String(stats.hp));
    }
    if (this.el.heroAtk) this.el.heroAtk.textContent = String(stats.atk);
    if (this.el.heroDef) this.el.heroDef.textContent = String(stats.def);
    if (this.el.heroEva) this.el.heroEva.textContent = `${stats.eva}%`;
  }

  /**
   * Atualiza o painel do inimigo (nome, PV, estado da IA). Passe `null` para
   * ocultar o painel quando não houver inimigos.
   *
   * @param {{
   *   name: string,
   *   hp: number,
   *   maxHp: number,
   *   state?: string,
   *   stateLabel: string,
   *   alive?: boolean,
   * } | null} status
   */
  setEnemyStatus(status) {
    const panel = this.el.enemyPanel;
    if (!panel) return;
    if (!status) {
      panel.hidden = true;
      return;
    }
    panel.hidden = false;
    panel.dataset.alive = status.alive === false ? 'false' : 'true';

    const fraction = status.maxHp > 0 ? Math.max(0, Math.min(1, status.hp / status.maxHp)) : 0;
    if (this.el.enemyName) this.el.enemyName.textContent = status.name;
    if (this.el.enemyState) {
      this.el.enemyState.textContent = status.stateLabel;
      this.el.enemyState.dataset.state = status.state ?? '';
    }
    if (this.el.enemyHpFill) {
      this.el.enemyHpFill.style.width = `${(fraction * 100).toFixed(1)}%`;
      this.el.enemyHpFill.classList.toggle('is-low', fraction <= 0.35);
    }
    if (this.el.enemyHpText) this.el.enemyHpText.textContent = `${status.hp}/${status.maxHp}`;
    if (this.el.enemyHpBar) {
      this.el.enemyHpBar.setAttribute('aria-valuemax', String(status.maxHp));
      this.el.enemyHpBar.setAttribute('aria-valuenow', String(status.hp));
    }
  }

  /**
   * Cria um número/texto flutuante sobre um ponto da tela (feedback de dano,
   * esquiva etc.). A animação e a remoção são feitas via CSS/timer.
   *
   * @param {string} text Texto curto (ex.: "−12", "Esquiva!").
   * @param {number} screenX Posição x em pixels da tela.
   * @param {number} screenY Posição y em pixels da tela.
   * @param {{tone?: 'damage'|'miss'|'defeat'|'info', durationMs?: number}} [options]
   */
  spawnFloatingText(text, screenX, screenY, { tone = 'damage', durationMs = 850 } = {}) {
    const layer = this.el.floaters;
    if (!layer || !Number.isFinite(screenX) || !Number.isFinite(screenY)) return;
    const node = this.doc.createElement('span');
    const duration = Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 850;
    node.className = `float-text float-text--${tone}`;
    node.textContent = text;
    node.style.left = `${Math.round(screenX)}px`;
    node.style.top = `${Math.round(screenY)}px`;
    node.style.setProperty('--float-duration', `${duration}ms`);
    layer.appendChild(node);

    const timer = setTimeout(() => {
      node.remove();
      this._floaterTimers.delete(timer);
    }, duration + 90);
    this._floaterTimers.add(timer);
  }

  /** Remove todos os textos flutuantes e cancela seus timers. */
  clearFloatingTexts() {
    for (const timer of this._floaterTimers) clearTimeout(timer);
    this._floaterTimers.clear();
    const layer = this.el.floaters;
    if (layer) {
      while (layer.firstChild) layer.removeChild(layer.firstChild);
    }
  }

  /** Exibe o overlay de derrota e foca o botão de reinício. */
  showDefeat() {
    const overlay = this.el.defeatOverlay;
    if (!overlay) return;
    overlay.hidden = false;
    const button = overlay.querySelector?.('[data-action="restart"]');
    button?.focus?.({ preventScroll: true });
  }

  /** Esconde o overlay de derrota (usado ao iniciar/reiniciar a cena). */
  hideDefeat() {
    const overlay = this.el.defeatOverlay;
    if (!overlay) return;
    overlay.hidden = true;
    if (overlay.contains?.(this.doc.activeElement)) this.doc.activeElement.blur?.();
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
    this.clearFloatingTexts();
  }
}
