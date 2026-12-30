/**
 * Interface HTML (DOM) sobreposta ao canvas.
 * Cuida apenas de exibir textos e repassar cliques dos botões; não conhece
 * regras do jogo, mapa ou Phaser.
 */

import { DIRECTION_LABELS } from '../systems/directions.js';
import {
  EQUIPMENT_SLOTS,
  INVENTORY_CONFIG,
} from '../config/inventoryConfig.js';

/** Silhuetas pixeladas (grade 16×16) exibidas nos espaços de equipamento vazios. */
const EQUIPMENT_SLOT_ICONS = Object.freeze({
  helmet:
    '<path fill="currentColor" fill-rule="evenodd" d="M4 1h8v1h1v2h1v3h1v6h-3v-2H4v2H1V7h1V4h1V2h1zM5 6h6v2H5z"/>',
  armor:
    '<path fill="currentColor" fill-rule="evenodd" d="M4 1h3l1 1 1-1h3v1h1v3h1v4h-2v5H4v-5H2V5h1V2h1zm2 2v1h4V3H6zm1 3v4h2V6H7z"/>',
  legs: '<path fill="currentColor" d="M4 1h8v2h1v12h-4V9H7v6H3V3h1z"/>',
  boots: '<path fill="currentColor" d="M4 1h6v1h1v7h3v1h1v4h-2v1H3V5h1z"/>',
  cape: '<path fill="currentColor" d="M6 1h4v1h1v2h1v2l1 2 2 9-3-1-1 1-2-1-2 1-1-1-3 1 2-9 1-2V2h1z"/>',
  gloves:
    '<path fill="currentColor" d="M4 5V2h2v3h1V1h2v4h1V2h2v3h1V4h2v5l-2 3v3H5v-3L3 9V6h1z"/>',
  shield:
    '<path fill="currentColor" fill-rule="evenodd" d="M2 1h12v7l-6 7-6-7zm2 2v5l4 5 4-5V3z"/>',
  sword: '<path fill="currentColor" d="M7 1h2v9h3v2H9v3H7v-3H4v-2h3z"/>',
  accessory1:
    '<path fill="currentColor" fill-rule="evenodd" d="M7 1h2v1h1v2H6V2h1zM5 4h6v1h1v1h1v5h-1v1h-1v1H5v-1H4v-1H3V6h1V5h1zm1 2v4h4V6z"/>',
  accessory2:
    '<path fill="currentColor" fill-rule="evenodd" d="M7 1h2v1h1v2H6V2h1zM5 4h6v1h1v1h1v5h-1v1h-1v1H5v-1H4v-1H3V6h1V5h1zm1 2v4h4V6z"/>',
});

/**
 * Texto exibido no espaço para um item (aceita string ou objeto com
 * `name`/`label`); retorna null quando o espaço está vazio.
 *
 * @param {unknown} item
 * @returns {string | null}
 */
function itemLabelOf(item) {
  if (!item) return null;
  if (typeof item === 'string') return item;
  if (typeof item === 'object') {
    if (typeof item.name === 'string') return item.name;
    if (typeof item.label === 'string') return item.label;
  }
  return null;
}

/** Texto padrão da área de detalhes do inventário. */
const INVENTORY_HINT =
  'Clique em um item da mochila para equipar; clique em um equipado para guardar.';

/**
 * Formata os bônus de um item para exibição (ex.: "ATK +1 · DEF +2 · ACC +5%
 * · EVA −3% · CRIT +2%", ou ainda PV/INT/MDEF em itens futuros). Bônus
 * zerados são omitidos; sem bônus retorna "Sem bônus".
 *
 * @param {{
 *   maxHp?: number,
 *   hp?: number,
 *   atk?: number,
 *   def?: number,
 *   eva?: number,
 *   acc?: number,
 *   crit?: number,
 *   int?: number,
 *   mdef?: number,
 * } | null | undefined} bonuses
 * @returns {string}
 */
export function formatItemBonuses(bonuses) {
  if (!bonuses || typeof bonuses !== 'object') return 'Sem bônus';
  const parts = [];
  const format = (value, suffix = '') => {
    const sign = value > 0 ? '+' : '−';
    return `${sign}${Math.abs(value)}${suffix}`;
  };
  const bonusMaxHp =
    (Number.isFinite(bonuses.maxHp) ? bonuses.maxHp : 0) +
    (Number.isFinite(bonuses.hp) ? bonuses.hp : 0);
  if (bonusMaxHp !== 0) parts.push(`PV ${format(bonusMaxHp)}`);
  if (Number.isFinite(bonuses.atk) && bonuses.atk !== 0) parts.push(`ATK ${format(bonuses.atk)}`);
  if (Number.isFinite(bonuses.def) && bonuses.def !== 0) parts.push(`DEF ${format(bonuses.def)}`);
  if (Number.isFinite(bonuses.acc) && bonuses.acc !== 0) {
    parts.push(`ACC ${format(bonuses.acc, '%')}`);
  }
  if (Number.isFinite(bonuses.eva) && bonuses.eva !== 0) {
    parts.push(`EVA ${format(bonuses.eva, '%')}`);
  }
  if (Number.isFinite(bonuses.crit) && bonuses.crit !== 0) {
    parts.push(`CRIT ${format(bonuses.crit, '%')}`);
  }
  if (Number.isFinite(bonuses.int) && bonuses.int !== 0) {
    parts.push(`INT ${format(bonuses.int)}`);
  }
  if (Number.isFinite(bonuses.mdef) && bonuses.mdef !== 0) {
    parts.push(`MDEF ${format(bonuses.mdef)}`);
  }
  return parts.length > 0 ? parts.join(' · ') : 'Sem bônus';
}

/** Rótulos curtos dos atributos exibidos no feedback de evolução. */
const LEVEL_STAT_LABELS = Object.freeze({
  maxHp: 'PV',
  atk: 'ATK',
  def: 'DEF',
  acc: 'ACC',
  eva: 'EVA',
  int: 'INT',
  mdef: 'MDEF',
});

/**
 * Texto do feedback discreto de evolução de nível. Vários níveis ganhos de
 * uma vez continuam gerando um único aviso, com o nível final e a quantidade
 * de níveis.
 *
 * @param {{
 *   previousLevel?: number,
 *   level: number,
 *   levelsGained?: number,
 *   gains?: Record<string, number> | null,
 *   isMaxLevel?: boolean,
 * }} info
 * @returns {{ title: string, detail: string } | null}
 */
export function describeLevelUp({
  previousLevel,
  level,
  levelsGained,
  gains = null,
  isMaxLevel = false,
} = {}) {
  if (!Number.isInteger(level) || level < 1) return null;
  const from = Number.isInteger(previousLevel) ? previousLevel : level - 1;
  const count =
    Number.isInteger(levelsGained) && levelsGained > 0
      ? levelsGained
      : Math.max(1, level - from);
  const title =
    count > 1
      ? `NÍVEL ${level} ALCANÇADO! (+${count} níveis)`
      : `NÍVEL ${level} ALCANÇADO!`;
  const gainParts = [];
  if (gains && typeof gains === 'object') {
    for (const [field, label] of Object.entries(LEVEL_STAT_LABELS)) {
      const value = gains[field];
      if (!Number.isFinite(value) || value <= 0) continue;
      gainParts.push(`${label} +${value}`);
    }
  }
  const gainText = gainParts.join(' · ');
  const maxText = isMaxLevel ? 'Nível máximo' : '';
  const detail = [maxText, gainText].filter(Boolean).join(' · ');
  return { title, detail };
}

/**
 * Texto de XP/nível exibido no painel do herói. No nível máximo não há
 * requisito seguinte: mostra a XP acumulada e o indicador de nível máximo.
 *
 * @param {{
 *   level?: number,
 *   xp?: number,
 *   xpForNext?: number | null,
 *   isMaxLevel?: boolean,
 * } | null | undefined} progress
 * @returns {string}
 */
export function formatProgressionText(progress) {
  if (!progress || typeof progress !== 'object') return 'XP 0/0';
  const xp = Number.isFinite(progress.xp) ? progress.xp : 0;
  if (progress.isMaxLevel) return `XP ${xp} · NÍVEL MÁXIMO`;
  const next = Number.isFinite(progress.xpForNext) ? progress.xpForNext : 0;
  return `XP ${xp}/${next}`;
}

/**
 * Resumo de uma linha para o item (nome + bônus).
 *
 * @param {unknown} item
 * @returns {string}
 */
export function formatItemSummary(item) {
  const name = itemLabelOf(item) ?? 'Item';
  if (item && typeof item === 'object' && item.bonuses) {
    return `${name} — ${formatItemBonuses(item.bonuses)}`;
  }
  return name;
}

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

/**
 * Descreve o estado visual do botão-ampulheta (esperar um turno).
 *
 * @param {{
 *   phase?: 'hero'|'enemies',
 *   disabled?: boolean,
 *   pending?: boolean,
 * }} [state] `disabled` cobre inventário aberto e derrota; `pending` indica
 *   espera já agendada para o próximo turno do herói.
 * @returns {{state: 'hero'|'enemies'|'disabled', pending: boolean, tag: string, title: string}}
 */
export function describeWaitButton({
  phase = 'hero',
  disabled = false,
  pending = false,
} = {}) {
  const locked = Boolean(disabled);
  const enemies = phase === 'enemies';
  const waiting = Boolean(pending) && !locked;
  const visualState = locked ? 'disabled' : enemies ? 'enemies' : 'hero';
  let tag = '1 turno';
  let title = 'Esperar um turno (os inimigos agem)';
  if (locked) {
    tag = '—';
    title = 'Esperar indisponível durante o inventário ou após a derrota';
  } else if (waiting) {
    tag = 'agendada';
    title = 'Espera agendada para o próximo turno do herói';
  } else if (enemies) {
    tag = 'inimigos';
    title = 'Turno dos inimigos — clique para agendar uma espera';
  }
  return { state: visualState, pending: waiting, tag, title };
}

export class Hud {
  /**
   * @param {Document} [doc] Documento usado (injetável para testes).
   */
  constructor(doc = document) {
    this.doc = doc;
    this.el = {
      hud: doc.getElementById('hud'),
      vignette: doc.getElementById('vignette'),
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
      waitButton: doc.querySelector('#hud [data-action="wait"]'),
      waitTag: doc.getElementById('hud-wait-tag'),
      heroHpBar: doc.getElementById('hud-hero-hp-bar'),
      heroHpFill: doc.getElementById('hud-hero-hp-fill'),
      heroHpText: doc.getElementById('hud-hero-hp'),
      heroAtk: doc.getElementById('hud-hero-atk'),
      heroDef: doc.getElementById('hud-hero-def'),
      heroAcc: doc.getElementById('hud-hero-acc'),
      heroEva: doc.getElementById('hud-hero-eva'),
      heroCrit: doc.getElementById('hud-hero-crit'),
      heroInt: doc.getElementById('hud-hero-int'),
      heroMdef: doc.getElementById('hud-hero-mdef'),
      progression: doc.querySelector('#hud .hud-progression'),
      heroLevel: doc.getElementById('hud-hero-level'),
      heroXpText: doc.getElementById('hud-hero-xp'),
      heroXpBar: doc.getElementById('hud-hero-xp-bar'),
      heroXpFill: doc.getElementById('hud-hero-xp-fill'),
      levelUp: doc.getElementById('hud-levelup'),
      levelUpTitle: doc.getElementById('hud-levelup-title'),
      levelUpDetail: doc.getElementById('hud-levelup-detail'),
      enemyPanel: doc.getElementById('hud-enemy-panel'),
      enemyName: doc.getElementById('hud-enemy-name'),
      enemyState: doc.getElementById('hud-enemy-state'),
      enemyHpBar: doc.getElementById('hud-enemy-hp-bar'),
      enemyHpFill: doc.getElementById('hud-enemy-hp-fill'),
      enemyHpText: doc.getElementById('hud-enemy-hp'),
      floaters: doc.getElementById('hud-floaters'),
      inventoryOverlay: doc.getElementById('inventory-overlay'),
      inventoryEquipment: doc.getElementById('inventory-equipment'),
      inventoryGrid: doc.getElementById('inventory-grid'),
      inventoryUsed: doc.getElementById('inventory-used'),
      inventoryCapacity: doc.getElementById('inventory-capacity'),
      inventoryEquipped: doc.getElementById('inventory-equipped'),
      inventoryEquippedCapacity: doc.getElementById('inventory-equipped-capacity'),
      inventoryDetails: doc.getElementById('inventory-details'),
      defeatOverlay: doc.getElementById('defeat-overlay'),
      buttons: Array.from(doc.querySelectorAll('#hud [data-action]')),
    };
    this._toastTimer = null;
    this._levelUpTimer = null;
    this._floaterTimers = new Set();
    this._inventory = null;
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
   *   onWait?: Function,
   *   onRestart?: Function,
   *   onInventory?: Function,
   *   onInventoryClose?: Function,
   *   onEquipItem?: (index: number) => void,
   *   onUnequipSlot?: (slotId: string) => void,
   * }} handlers
   * @returns {Function} Função para remover os listeners.
   */
  bind(handlers = {}) {
    const map = {
      center: handlers.onCenter,
      'zoom-in': handlers.onZoomIn,
      'zoom-out': handlers.onZoomOut,
      cancel: handlers.onCancel,
      wait: handlers.onWait,
      restart: handlers.onRestart,
      inventory: handlers.onInventory,
      'inventory-close': handlers.onInventoryClose,
    };
    const listeners = [];
    const listen = (element, type, listener) => {
      if (!element) return;
      element.addEventListener(type, listener);
      listeners.push([element, type, listener]);
    };
    for (const button of this.el.buttons) {
      const action = button.dataset.action;
      const callback = map[action];
      if (!callback) continue;
      listen(button, 'click', (event) => {
        event.preventDefault();
        callback();
      });
    }
    const overlay = this.el.inventoryOverlay;
    if (overlay && handlers.onInventoryClose) {
      listen(overlay, 'click', (event) => {
        if (event.target === overlay) handlers.onInventoryClose();
      });
    }

    const equipment = this.el.inventoryEquipment;
    const grid = this.el.inventoryGrid;
    if (equipment && handlers.onUnequipSlot) {
      listen(equipment, 'click', (event) => {
        const node = event.target?.closest?.('[data-equip-slot]');
        if (node && equipment.contains(node)) handlers.onUnequipSlot(node.dataset.equipSlot);
      });
    }
    if (grid && handlers.onEquipItem) {
      listen(grid, 'click', (event) => {
        const node = event.target?.closest?.('[data-inventory-slot]');
        if (!node || !grid.contains(node)) return;
        const index = Number(node.dataset.inventorySlot);
        if (Number.isInteger(index)) handlers.onEquipItem(index);
      });
    }

    const showSlotDetails = (container, slotAttr, describe) => {
      listen(container, 'mouseover', (event) => {
        const node = event.target?.closest?.(`[${slotAttr}]`);
        if (!node || !container.contains(node)) return;
        this._setInventoryDetails(describe(node.getAttribute(slotAttr)));
      });
      listen(container, 'mouseout', (event) => {
        if (container.contains(event.relatedTarget)) return;
        this._resetInventoryDetails();
      });
    };
    if (equipment) {
      showSlotDetails(equipment, 'data-equip-slot', (slotId) => {
        const slot = EQUIPMENT_SLOTS.find((entry) => entry.id === slotId);
        const item = this._inventory?.equipment?.[slotId] ?? null;
        if (!item) return INVENTORY_HINT;
        return `${formatItemSummary(item)} — clique para guardar na mochila${slot ? ` (${slot.label})` : ''}.`;
      });
    }
    if (grid) {
      showSlotDetails(grid, 'data-inventory-slot', (rawIndex) => {
        const index = Number(rawIndex);
        const item = Number.isInteger(index) ? (this._inventory?.slots?.[index] ?? null) : null;
        if (!item) return `Espaço ${index + 1} — vazio.`;
        return `${formatItemSummary(item)} — clique para equipar.`;
      });
    }

    return () => {
      for (const [element, type, listener] of listeners) {
        element.removeEventListener(type, listener);
      }
    };
  }

  /**
   * Atualiza a mensagem da área de detalhes do inventário.
   * @param {string} text
   */
  setInventoryMessage(text) {
    if (this.el.inventoryDetails) {
      this.el.inventoryDetails.textContent = text || INVENTORY_HINT;
    }
  }

  /** @private */
  _setInventoryDetails(text) {
    this.setInventoryMessage(text);
  }

  /** @private */
  _resetInventoryDetails() {
    this.setInventoryMessage(INVENTORY_HINT);
  }

  /** @param {string} name Nome do mapa. */
  setMapName(name) {
    if (this.el.mapName) this.el.mapName.textContent = name;
  }

  /**
   * Atualiza o painel de vitais do herói (PV e atributos, incluindo ACC e
   * CRIT em percentual, além de INT e MDEF).
   *
   * @param {{
   *   maxHp: number,
   *   hp: number,
   *   atk: number,
   *   def: number,
   *   eva: number,
   *   acc?: number,
   *   crit?: number,
   *   int?: number,
   *   mdef?: number,
   * }} stats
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
    if (this.el.heroAcc) this.el.heroAcc.textContent = `${stats.acc ?? 0}%`;
    if (this.el.heroEva) this.el.heroEva.textContent = `${stats.eva}%`;
    if (this.el.heroCrit) this.el.heroCrit.textContent = `${stats.crit ?? 0}%`;
    if (this.el.heroInt) this.el.heroInt.textContent = String(stats.int ?? 0);
    if (this.el.heroMdef) this.el.heroMdef.textContent = String(stats.mdef ?? 0);
  }

  /**
   * Atualiza nível, XP acumulada e barra de XP a partir do resultado puro de
   * `getXpProgress`. No nível máximo a barra fica cheia e o texto indica
   * "NÍVEL MÁXIMO", sem próximo requisito.
   *
   * @param {{
   *   level: number,
   *   xp: number,
   *   xpInLevel?: number,
   *   xpSpan?: number,
   *   xpForNext?: number | null,
   *   fraction?: number,
   *   isMaxLevel?: boolean,
   * } | null} progress
   */
  setProgression(progress) {
    if (!progress) return;
    const isMaxLevel = Boolean(progress.isMaxLevel);
    const fraction = Number.isFinite(progress.fraction)
      ? Math.max(0, Math.min(1, progress.fraction))
      : 0;
    if (this.el.heroLevel) this.el.heroLevel.textContent = String(progress.level);
    if (this.el.heroXpText) this.el.heroXpText.textContent = formatProgressionText(progress);
    if (this.el.heroXpFill) {
      this.el.heroXpFill.style.width = `${(fraction * 100).toFixed(1)}%`;
    }
    if (this.el.heroXpBar) {
      const max = isMaxLevel
        ? 100
        : Math.max(0, Number.isFinite(progress.xpSpan) ? progress.xpSpan : 0);
      const now = isMaxLevel
        ? 100
        : Math.max(0, Number.isFinite(progress.xpInLevel) ? progress.xpInLevel : 0);
      this.el.heroXpBar.setAttribute('aria-valuemax', String(max));
      this.el.heroXpBar.setAttribute('aria-valuenow', String(now));
    }
    if (this.el.progression) {
      this.el.progression.dataset.maxLevel = isMaxLevel ? 'true' : 'false';
    }
  }

  /**
   * Exibe o aviso discreto de evolução de nível (não bloqueia cliques nem
   * pausa o jogo) e o oculta automaticamente após `durationMs`.
   *
   * @param {{
   *   previousLevel?: number,
   *   level: number,
   *   levelsGained?: number,
   *   gains?: Record<string, number> | null,
   *   isMaxLevel?: boolean,
   * }} info
   * @param {{durationMs?: number}} [options]
   */
  showLevelUp(info, { durationMs = 3200 } = {}) {
    const banner = this.el.levelUp;
    if (!banner) return;
    const description = describeLevelUp(info);
    if (!description) return;
    if (this.el.levelUpTitle) this.el.levelUpTitle.textContent = description.title;
    if (this.el.levelUpDetail) this.el.levelUpDetail.textContent = description.detail;
    banner.hidden = false;
    if (this._levelUpTimer) clearTimeout(this._levelUpTimer);
    const duration = Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 3200;
    this._levelUpTimer = setTimeout(() => {
      this._levelUpTimer = null;
      const node = this.el.levelUp;
      if (node) node.hidden = true;
    }, duration);
  }

  /** Oculta e limpa o aviso de evolução de nível. */
  clearLevelUp() {
    if (this._levelUpTimer) clearTimeout(this._levelUpTimer);
    this._levelUpTimer = null;
    if (this.el.levelUp) this.el.levelUp.hidden = true;
    if (this.el.levelUpTitle) this.el.levelUpTitle.textContent = '';
    if (this.el.levelUpDetail) this.el.levelUpDetail.textContent = '';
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
   * @param {{tone?: 'damage'|'critical'|'miss'|'defeat'|'info', durationMs?: number}} [options]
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
   * Atualiza o botão-ampulheta (esperar um turno): ícone, estado acessível e
   * rótulo curto conforme a fase do turno, a derrota e o inventário.
   *
   * @param {{phase?: 'hero'|'enemies', disabled?: boolean, pending?: boolean}} [state]
   */
  setTurnState(state = {}) {
    const info = describeWaitButton(state);
    const button = this.el.waitButton;
    if (button) {
      const locked = info.state === 'disabled';
      button.dataset.state = info.state;
      button.dataset.pending = info.pending ? 'true' : 'false';
      button.disabled = locked;
      button.setAttribute('aria-disabled', locked ? 'true' : 'false');
      button.title = info.title;
      button.setAttribute('aria-label', info.title);
    }
    if (this.el.waitTag) {
      this.el.waitTag.textContent = info.tag;
    }
  }

  /**
   * Atualiza a vinheta de campo de visão do herói (apenas visual).
   *
   * @param {{screenX: number, screenY: number, innerRadiusPx: number,
   *   midRadiusPx: number, outerRadiusPx: number, midOpacity: number,
   *   maxOpacity: number}} layout Medidas vindas de `computeVisionOverlayLayout`.
   */
  setVisionOverlay(layout) {
    const node = this.el.vignette;
    if (!node || !layout) return;
    const style = node.style;
    style.setProperty('--vision-x', `${layout.screenX.toFixed(1)}px`);
    style.setProperty('--vision-y', `${layout.screenY.toFixed(1)}px`);
    style.setProperty('--vision-inner', `${layout.innerRadiusPx.toFixed(1)}px`);
    style.setProperty('--vision-mid', `${layout.midRadiusPx.toFixed(1)}px`);
    style.setProperty('--vision-outer', `${layout.outerRadiusPx.toFixed(1)}px`);
    style.setProperty('--vision-mid-opacity', layout.midOpacity.toFixed(3));
    style.setProperty('--vision-max-opacity', layout.maxOpacity.toFixed(3));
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

  /**
   * Renderiza os espaços de equipamento e a mochila a partir do estado puro
   * criado por `createInventory()`. Os slots são criados uma única vez e
   * atualizados nas chamadas seguintes.
   *
   * @param {object | null} inventory Estado do inventário (ou null = tudo vazio).
   */
  setInventory(inventory) {
    this._inventory = inventory ?? null;
    this._renderEquipmentSlots();
    this._renderInventoryGrid();
  }

  /**
   * Abre a tela de inventário/equipamentos, opcionalmente atualizando o estado.
   *
   * @param {object} [inventory]
   */
  openInventory(inventory) {
    if (inventory) this.setInventory(inventory);
    else if (!this._inventory) this.setInventory(null);
    this._resetInventoryDetails();
    const overlay = this.el.inventoryOverlay;
    if (overlay) overlay.hidden = false;
  }

  /** Fecha a tela de inventário/equipamentos. */
  closeInventory() {
    const overlay = this.el.inventoryOverlay;
    if (overlay) overlay.hidden = true;
    this._resetInventoryDetails();
  }

  /**
   * Alterna a tela de inventário.
   *
   * @param {object} [inventory]
   * @returns {boolean} true se a tela ficou aberta.
   */
  toggleInventory(inventory) {
    if (this.isInventoryOpen) {
      this.closeInventory();
      return false;
    }
    this.openInventory(inventory);
    return true;
  }

  /** @returns {boolean} true enquanto a tela de inventário estiver visível. */
  get isInventoryOpen() {
    return Boolean(this.el.inventoryOverlay && !this.el.inventoryOverlay.hidden);
  }

  /** @private */
  _renderEquipmentSlots() {
    const container = this.el.inventoryEquipment;
    if (!container) return;
    const inventory = this._inventory;

    if (this.el.inventoryEquippedCapacity) {
      this.el.inventoryEquippedCapacity.textContent = String(EQUIPMENT_SLOTS.length);
    }

    for (const slot of EQUIPMENT_SLOTS) {
      let node = container.querySelector(`[data-equip-slot="${slot.id}"]`);
      if (!node) {
        node = this.doc.createElement('button');
        node.type = 'button';
        node.className = 'equip-slot';
        node.dataset.equipSlot = slot.id;
        node.setAttribute('role', 'listitem');

        const icon = this.doc.createElement('span');
        icon.className = 'equip-slot-icon';
        icon.setAttribute('aria-hidden', 'true');
        icon.innerHTML = `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" focusable="false">${EQUIPMENT_SLOT_ICONS[slot.id] ?? ''}</svg>`;

        const image = this.doc.createElement('img');
        image.className = 'equip-slot-image';
        image.alt = '';
        image.draggable = false;
        image.hidden = true;

        const label = this.doc.createElement('span');
        label.className = 'equip-slot-label';

        node.appendChild(icon);
        node.appendChild(image);
        node.appendChild(label);
        container.appendChild(node);
      }

      const item = inventory?.equipment?.[slot.id] ?? null;
      const itemLabel = itemLabelOf(item);
      const empty = item === null || item === undefined;
      const hasImage = !empty && typeof item.icon === 'string';
      node.dataset.empty = empty ? 'true' : 'false';
      node.dataset.itemId = !empty && typeof item.id === 'string' ? item.id : '';
      node.title = empty
        ? `${slot.label} — vazio`
        : `${slot.label}: ${formatItemSummary(item)} — clique para guardar na mochila`;
      node.setAttribute('aria-label', node.title);
      const icon = node.querySelector('.equip-slot-icon');
      if (icon) icon.style.display = hasImage || !empty ? 'none' : '';
      const image = node.querySelector('.equip-slot-image');
      if (image) {
        if (hasImage) {
          if (image.getAttribute('src') !== item.icon) image.setAttribute('src', item.icon);
          image.hidden = false;
        } else {
          image.hidden = true;
          image.removeAttribute('src');
        }
      }
      const label = node.querySelector('.equip-slot-label');
      if (label) label.textContent = empty ? slot.label : (itemLabel ?? slot.label);
    }

    if (this.el.inventoryEquipped) {
      const equipped = EQUIPMENT_SLOTS.reduce(
        (total, slot) => total + (inventory?.equipment?.[slot.id] ? 1 : 0),
        0,
      );
      this.el.inventoryEquipped.textContent = String(equipped);
    }
  }

  /** @private */
  _renderInventoryGrid() {
    const grid = this.el.inventoryGrid;
    if (!grid) return;

    if (this.el.inventoryCapacity) {
      this.el.inventoryCapacity.textContent = String(INVENTORY_CONFIG.capacity);
    }

    if (grid.childElementCount === 0) {
      grid.style.gridTemplateColumns = `repeat(${INVENTORY_CONFIG.columns}, minmax(0, 1fr))`;
      for (let index = 0; index < INVENTORY_CONFIG.capacity; index += 1) {
        const node = this.doc.createElement('button');
        node.type = 'button';
        node.className = 'inventory-slot';
        node.dataset.inventorySlot = String(index);
        node.setAttribute('role', 'listitem');

        const icon = this.doc.createElement('span');
        icon.className = 'inventory-slot-icon';
        icon.setAttribute('aria-hidden', 'true');

        const image = this.doc.createElement('img');
        image.className = 'inventory-slot-image';
        image.alt = '';
        image.draggable = false;
        image.hidden = true;

        const number = this.doc.createElement('span');
        number.className = 'inventory-slot-index';
        number.textContent = String(index + 1);

        node.appendChild(icon);
        node.appendChild(image);
        node.appendChild(number);
        grid.appendChild(node);
      }
    }

    const slots = this._inventory?.slots ?? [];
    let used = 0;
    for (let index = 0; index < grid.children.length; index += 1) {
      const node = grid.children[index];
      const item = slots[index] ?? null;
      const itemLabel = itemLabelOf(item);
      const empty = item === null || item === undefined;
      const hasImage = !empty && typeof item.icon === 'string';
      if (!empty) used += 1;
      node.dataset.empty = empty ? 'true' : 'false';
      node.dataset.itemId = !empty && typeof item.id === 'string' ? item.id : '';
      node.title = empty
        ? `Espaço ${index + 1} — vazio`
        : `${formatItemSummary(item)} — clique para equipar`;
      node.setAttribute('aria-label', node.title);
      const icon = node.querySelector('.inventory-slot-icon');
      if (icon) icon.textContent = !empty && !hasImage && itemLabel ? itemLabel.slice(0, 1).toUpperCase() : '';
      const image = node.querySelector('.inventory-slot-image');
      if (image) {
        if (hasImage) {
          if (image.getAttribute('src') !== item.icon) image.setAttribute('src', item.icon);
          image.hidden = false;
        } else {
          image.hidden = true;
          image.removeAttribute('src');
        }
      }
      const number = node.querySelector('.inventory-slot-index');
      if (number) number.textContent = empty ? String(index + 1) : '';
    }

    if (this.el.inventoryUsed) this.el.inventoryUsed.textContent = String(used);
  }

  /** Remove listeners/timers pendentes. */
  destroy() {
    if (this._toastTimer) clearTimeout(this._toastTimer);
    this._toastTimer = null;
    this.clearLevelUp();
    this.clearFloatingTexts();
  }
}
