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
import {
  UI_PANELS,
  UI_SELECTION_SOURCES,
  clearSelection,
  closePanel as closeUiPanel,
  createUiState,
  openPanel as openUiPanel,
  resolveSelectedItem,
  selectSlot,
  setDebugVisible as setUiDebugVisible,
  toggleDebug as toggleUiDebug,
  togglePanel as toggleUiPanel,
} from '../systems/uiState.js';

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

/** Texto de ajuda quando o painel do personagem ainda não recebeu dados. */
const CHARACTER_HINT = 'Os atributos atuais do herói aparecerão aqui.';

/**
 * Textos do painel do personagem para nível e experiência. No nível máximo
 * não existe próximo requisito; a XP acumulada continua sendo exibida.
 *
 * @param {{
 *   level?: number,
 *   xp?: number,
 *   xpForNext?: number | null,
 *   xpRemaining?: number,
 *   isMaxLevel?: boolean,
 * } | null | undefined} progress
 * @returns {{ accumulated: string, next: string }}
 */
export function formatCharacterXp(progress) {
  if (!progress || typeof progress !== 'object') {
    return { accumulated: '0 XP', next: CHARACTER_HINT };
  }
  const xp = Number.isFinite(progress.xp) ? Math.max(0, progress.xp) : 0;
  const accumulated = `${xp} XP`;
  if (progress.isMaxLevel) {
    return { accumulated, next: 'Nível máximo alcançado' };
  }
  const level = Number.isInteger(progress.level) && progress.level >= 1 ? progress.level : 1;
  const threshold = Number.isFinite(progress.xpForNext) ? progress.xpForNext : null;
  const xpInLevel = Number.isFinite(progress.xpInLevel)
    ? Math.max(0, progress.xpInLevel)
    : null;
  const remaining = Number.isFinite(progress.xpRemaining)
    ? Math.max(0, progress.xpRemaining)
    : threshold !== null && xpInLevel !== null
      ? Math.max(0, threshold - xpInLevel)
      : 0;
  const suffix = threshold === null ? '' : ` (${threshold} XP)`;
  return {
    accumulated,
    next: `Faltam ${remaining} XP para o nível ${level + 1}${suffix}`,
  };
}

/**
 * Texto dos detalhes de um item selecionado no inventário (nome, bônus,
 * espaço e ação disponível). Retorna null quando não há item selecionado.
 *
 * @param {{ item?: object | null, label?: string, source?: 'bag' | 'equipment' } | null} selection
 * @returns {string | null}
 */
export function describeSelectedItem(selection) {
  if (!selection || !selection.item) return null;
  const summary = formatItemSummary(selection.item);
  const label = selection.label ? ` (${selection.label})` : '';
  const action =
    selection.source === UI_SELECTION_SOURCES.EQUIPMENT
      ? 'clique para guardar na mochila'
      : 'clique para equipar';
  return `Selecionado: ${summary}${label} — ${action}.`;
}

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
   * @param {{ debug?: boolean }} [options] `debug` abre o painel técnico já
   *   visível (equivale a `?debug` na URL); no modo normal ele fica oculto.
   */
  constructor(doc = document, options = {}) {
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
      characterOverlay: doc.getElementById('character-overlay'),
      characterLevel: doc.getElementById('character-level'),
      characterXpTotal: doc.getElementById('character-xp-total'),
      characterXpNext: doc.getElementById('character-xp-next'),
      characterXpBar: doc.getElementById('character-xp-bar'),
      characterXpFill: doc.getElementById('character-xp-fill'),
      characterHp: doc.getElementById('character-hp'),
      characterAtk: doc.getElementById('character-atk'),
      characterDef: doc.getElementById('character-def'),
      characterAcc: doc.getElementById('character-acc'),
      characterEva: doc.getElementById('character-eva'),
      characterCrit: doc.getElementById('character-crit'),
      characterInt: doc.getElementById('character-int'),
      characterMdef: doc.getElementById('character-mdef'),
      settingsOverlay: doc.getElementById('settings-overlay'),
      debugPanel: doc.getElementById('hud-debug-panel'),
      debugToggle: doc.getElementById('settings-debug-toggle'),
      debugLabel: doc.getElementById('settings-debug-label'),
      defeatOverlay: doc.getElementById('defeat-overlay'),
      doorOverlay: doc.getElementById('door-overlay'),
      doorMessage: doc.getElementById('door-message'),
      buttons: Array.from(doc.querySelectorAll('#hud [data-action]')),
    };
    this._toastTimer = null;
    this._levelUpTimer = null;
    this._floaterTimers = new Set();
    this._inventory = null;
    this._heroStats = null;
    this._progress = null;
    this._hoveringInventory = false;
    /** Estado puro da interface: painel ativo, seleção e painel técnico. */
    this.uiState = createUiState({ debugVisible: Boolean(options.debug) });
    this._applyDebugVisibility();
    this._applyPanelVisibility();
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
    this._doorConfirm = handlers.onDoorConfirm ?? null;
    this._doorCancel = handlers.onDoorCancel ?? null;
    const map = {
      center: handlers.onCenter,
      'zoom-in': handlers.onZoomIn,
      'zoom-out': handlers.onZoomOut,
      cancel: handlers.onCancel,
      wait: handlers.onWait,
      restart: handlers.onRestart,
      inventory: handlers.onInventory,
      'inventory-close': handlers.onInventoryClose,
      character: handlers.onCharacter,
      'character-close': handlers.onCharacterClose,
      settings: handlers.onSettings,
      'settings-close': handlers.onSettingsClose,
      'door-confirm': handlers.onDoorConfirm ?? null,
      'door-cancel': handlers.onDoorCancel ?? null,
    };
    const listeners = [];
    const listen = (element, type, listener) => {
      if (!element) return;
      element.addEventListener(type, listener);
      listeners.push([element, type, listener]);
    };
    // Botões da UI não devem deixar o evento chegar a listeners globais do
    // documento (evita cliques acidentais no cenário em dispositivos de toque).
    const stopEvent = (event) => {
      event?.preventDefault?.();
      event?.stopPropagation?.();
    };
    for (const button of this.el.buttons) {
      const action = button.dataset.action;
      if (action === 'debug-toggle') {
        listen(button, 'click', (event) => {
          stopEvent(event);
          this.toggleDebug();
        });
        listen(button, 'pointerdown', (event) => event?.stopPropagation?.());
        continue;
      }
      const callback = map[action];
      if (!callback) continue;
      listen(button, 'click', (event) => {
        stopEvent(event);
        callback();
      });
      listen(button, 'pointerdown', (event) => event?.stopPropagation?.());
    }

    // Clique no fundo escurecido fecha o painel correspondente.
    const backdropHandlers = [
      [this.el.inventoryOverlay, handlers.onInventoryClose],
      [this.el.characterOverlay, handlers.onCharacterClose],
      [this.el.settingsOverlay, handlers.onSettingsClose],
      [this.el.doorOverlay, handlers.onDoorCancel],
    ];
    for (const [overlay, close] of backdropHandlers) {
      if (!overlay || !close) continue;
      listen(overlay, 'click', (event) => {
        if (event.target === overlay) close();
      });
      listen(overlay, 'pointerdown', (event) => event?.stopPropagation?.());
    }

    const equipment = this.el.inventoryEquipment;
    const grid = this.el.inventoryGrid;
    if (equipment) {
      listen(equipment, 'pointerdown', (event) => event?.stopPropagation?.());
    }
    if (grid) {
      listen(grid, 'pointerdown', (event) => event?.stopPropagation?.());
    }
    if (equipment && handlers.onUnequipSlot) {
      listen(equipment, 'click', (event) => {
        const node = event.target?.closest?.('[data-equip-slot]');
        if (!node || !equipment.contains(node)) return;
        event?.preventDefault?.();
        event?.stopPropagation?.();
        const slotId = node.dataset.equipSlot;
        const equipped = this._inventory?.equipment?.[slotId] ?? null;
        if (equipped) this.selectInventory({ source: UI_SELECTION_SOURCES.EQUIPMENT, key: slotId });
        else this.selectInventory(null);
        handlers.onUnequipSlot(slotId);
      });
    }
    if (grid && handlers.onEquipItem) {
      listen(grid, 'click', (event) => {
        const node = event.target?.closest?.('[data-inventory-slot]');
        if (!node || !grid.contains(node)) return;
        event?.preventDefault?.();
        event?.stopPropagation?.();
        const index = Number(node.dataset.inventorySlot);
        if (!Number.isInteger(index)) return;
        const item = this._inventory?.slots?.[index] ?? null;
        if (item) this.selectInventory({ source: UI_SELECTION_SOURCES.BAG, key: index });
        else this.selectInventory(null);
        handlers.onEquipItem(index);
      });
    }

    const showSlotDetails = (container, slotAttr, describe) => {
      listen(container, 'mouseover', (event) => {
        const node = event.target?.closest?.(`[${slotAttr}]`);
        if (!node || !container.contains(node)) return;
        this._hoveringInventory = true;
        this._setInventoryDetails(describe(node.getAttribute(slotAttr)));
      });
      listen(container, 'mouseout', (event) => {
        if (container.contains(event.relatedTarget)) return;
        this._hoveringInventory = false;
        this._showSelectionDetails();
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

  /**
   * Mostra os detalhes do item selecionado (ou a dica padrão quando não há
   * seleção válida). Não sobrescreve o texto durante um hover ativo.
   * @private
   */
  _showSelectionDetails() {
    if (this._hoveringInventory) return;
    const selected = resolveSelectedItem(this.uiState, this._inventory);
    this.setInventoryMessage(describeSelectedItem(selected) ?? INVENTORY_HINT);
  }

  /** @private */
  _resetInventoryDetails() {
    this._hoveringInventory = false;
    this._showSelectionDetails();
  }

  /**
   * Seleciona um espaço do inventário (destaque visual e detalhes do item).
   * Passe `null` para limpar a seleção. Só tem efeito com o inventário aberto.
   *
   * @param {{ source: 'bag' | 'equipment', key: number | string } | null} selection
   * @returns {boolean} true quando a seleção mudou.
   */
  selectInventory(selection) {
    const previous = this.uiState;
    this.uiState = selection
      ? selectSlot(this.uiState, selection.source, selection.key)
      : clearSelection(this.uiState);
    const changed = this.uiState !== previous;
    if (changed) {
      this._renderSelection();
      this._showSelectionDetails();
    }
    return changed;
  }

  /** @private */
  _renderSelection() {
    const equipment = this.el.inventoryEquipment;
    const grid = this.el.inventoryGrid;
    if (equipment) {
      for (const node of Array.from(equipment.querySelectorAll?.('[data-equip-slot]') ?? [])) {
        const slotId = node.dataset?.equipSlot ?? node.getAttribute?.('data-equip-slot');
        const selected = this.uiState.selection?.source === 'equipment' &&
          this.uiState.selection?.key === slotId;
        this._setSelectedAttr(node, selected);
      }
    }
    if (grid) {
      for (const node of Array.from(grid.querySelectorAll?.('[data-inventory-slot]') ?? [])) {
        const rawIndex = node.dataset?.inventorySlot ?? node.getAttribute?.('data-inventory-slot');
        const selected = this.uiState.selection?.source === 'bag' &&
          this.uiState.selection?.key === Number(rawIndex);
        this._setSelectedAttr(node, selected);
      }
    }
  }

  /** @private */
  _setSelectedAttr(node, selected) {
    if (!node) return;
    const value = selected ? 'true' : 'false';
    if (node.dataset) node.dataset.selected = value;
    else node.setAttribute?.('data-selected', value);
    node.setAttribute?.('aria-pressed', value);
  }

  /** @param {string} name Nome do mapa. */
  setMapName(name) {
    if (this.el.mapName) this.el.mapName.textContent = name;
  }

  /**
   * Atualiza o painel de vitais do herói: PV e barra no HUD compacto e os
   * atributos (ATK, DEF, ACC, EVA, CRIT, INT e MDEF, já com bônus de
   * equipamentos) no painel do personagem.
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
    this._heroStats = { ...stats };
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
    this._syncCharacterVitals(stats);
  }

  /**
   * Espelha os atributos atuais (já com bônus de equipamentos) no painel do
   * personagem.
   * @param {object} stats
   * @private
   */
  _syncCharacterVitals(stats) {
    if (this.el.characterHp) this.el.characterHp.textContent = `${stats.hp}/${stats.maxHp}`;
    if (this.el.characterAtk) this.el.characterAtk.textContent = String(stats.atk);
    if (this.el.characterDef) this.el.characterDef.textContent = String(stats.def);
    if (this.el.characterAcc) this.el.characterAcc.textContent = `${stats.acc ?? 0}%`;
    if (this.el.characterEva) this.el.characterEva.textContent = `${stats.eva ?? 0}%`;
    if (this.el.characterCrit) this.el.characterCrit.textContent = `${stats.crit ?? 0}%`;
    if (this.el.characterInt) this.el.characterInt.textContent = String(stats.int ?? 0);
    if (this.el.characterMdef) this.el.characterMdef.textContent = String(stats.mdef ?? 0);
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
    this._progress = { ...progress };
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
    this._syncCharacterProgression(progress);
  }

  /**
   * Espelha nível, XP acumulada, XP para o próximo nível e barra no painel do
   * personagem.
   * @param {object} progress
   * @private
   */
  _syncCharacterProgression(progress) {
    const isMaxLevel = Boolean(progress.isMaxLevel);
    const fraction = Number.isFinite(progress.fraction)
      ? Math.max(0, Math.min(1, progress.fraction))
      : 0;
    const texts = formatCharacterXp(progress);
    if (this.el.characterLevel) this.el.characterLevel.textContent = String(progress.level);
    if (this.el.characterXpTotal) this.el.characterXpTotal.textContent = texts.accumulated;
    if (this.el.characterXpNext) this.el.characterXpNext.textContent = texts.next;
    if (this.el.characterXpFill) {
      this.el.characterXpFill.style.width = `${(fraction * 100).toFixed(1)}%`;
    }
    if (this.el.characterXpBar) {
      const max = isMaxLevel
        ? 100
        : Math.max(0, Number.isFinite(progress.xpSpan) ? progress.xpSpan : 0);
      const now = isMaxLevel
        ? 100
        : Math.max(0, Number.isFinite(progress.xpInLevel) ? progress.xpInLevel : 0);
      this.el.characterXpBar.setAttribute('aria-valuemax', String(max));
      this.el.characterXpBar.setAttribute('aria-valuenow', String(now));
    }
    if (this.el.characterOverlay) {
      this.el.characterOverlay.dataset.maxLevel = isMaxLevel ? 'true' : 'false';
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
    if (this.uiState.selection && !resolveSelectedItem(this.uiState, this._inventory)) {
      this.uiState = clearSelection(this.uiState);
    }
    this._renderSelection();
    this._showSelectionDetails();
  }

  /**
   * Abre um painel modal (`inventory`, `character` ou `settings`). Abrir o
   * inventário com um estado opcional atualiza a mochila antes de exibir.
   *
   * @param {'inventory'|'character'|'settings'} panel
   * @param {object} [inventory]
   * @returns {string | null} Painel ativo.
   */
  openPanel(panel, inventory) {
    if (panel === UI_PANELS.INVENTORY) {
      if (inventory) this.setInventory(inventory);
      else if (!this._inventory) this.setInventory(null);
    }
    this.uiState = openUiPanel(this.uiState, panel);
    this._applyPanelVisibility();
    this._hoveringInventory = false;
    if (panel === UI_PANELS.INVENTORY) {
      this._renderSelection();
      this._showSelectionDetails();
    } else if (panel === UI_PANELS.CHARACTER) {
      this._syncCharacterPanel();
    } else if (panel === UI_PANELS.SETTINGS) {
      this._applyDebugVisibility();
    }
    return this.uiState.activePanel;
  }

  /**
   * Fecha o painel modal ativo e limpa a seleção do inventário.
   * @returns {null}
   */
  closePanel() {
    this.uiState = closeUiPanel(this.uiState);
    this._applyPanelVisibility();
    this._hoveringInventory = false;
    this._renderSelection();
    this._showSelectionDetails();
    return this.uiState.activePanel;
  }

  /**
   * Abre o prompt de confirmação de travessia de porta.
   * @param {string} message Mensagem a exibir.
   */
  openDoorPrompt(message) {
    if (this.el.doorMessage) this.el.doorMessage.textContent = message;
    if (this.el.doorOverlay) this.el.doorOverlay.hidden = false;
  }

  /**
   * Fecha o prompt de porta e limpa os callbacks.
   */
  closeDoorPrompt() {
    if (this.el.doorOverlay) this.el.doorOverlay.hidden = true;
    this._doorConfirm = null;
    this._doorCancel = null;
  }

  /**
   * @param {'inventory'|'character'|'settings'} panel
   * @param {object} [inventory]
   * @returns {string | null}
   */
  togglePanel(panel, inventory) {
    if (this.uiState.activePanel === panel) return this.closePanel();
    return this.openPanel(panel, inventory);
  }

  /** @returns {string | null} Painel modal ativo (`inventory`, `character`, `settings` ou null). */
  get activePanel() {
    return this.uiState.activePanel;
  }

  /** @private */
  _applyPanelVisibility() {
    const active = this.uiState.activePanel;
    const pairs = [
      [this.el.inventoryOverlay, UI_PANELS.INVENTORY],
      [this.el.characterOverlay, UI_PANELS.CHARACTER],
      [this.el.settingsOverlay, UI_PANELS.SETTINGS],
    ];
    for (const [overlay, panel] of pairs) {
      if (overlay) overlay.hidden = active !== panel;
    }
  }

  /** @private */
  _syncCharacterPanel() {
    if (this._heroStats) this._syncCharacterVitals(this._heroStats);
    if (this._progress) this._syncCharacterProgression(this._progress);
  }

  /** Abre o painel do personagem (pausa o mundo via cena). */
  openCharacter() {
    return this.openPanel(UI_PANELS.CHARACTER);
  }

  /** Fecha o painel do personagem. */
  closeCharacter() {
    if (this.uiState.activePanel === UI_PANELS.CHARACTER) this.closePanel();
  }

  /** Abre o painel de configurações. */
  openSettings() {
    return this.openPanel(UI_PANELS.SETTINGS);
  }

  /** Fecha o painel de configurações. */
  closeSettings() {
    if (this.uiState.activePanel === UI_PANELS.SETTINGS) this.closePanel();
  }

  /**
   * Abre a tela de inventário/equipamentos, opcionalmente atualizando o estado.
   *
   * @param {object} [inventory]
   */
  openInventory(inventory) {
    this.openPanel(UI_PANELS.INVENTORY, inventory);
  }

  /** Fecha a tela de inventário/equipamentos. */
  closeInventory() {
    if (this.uiState.activePanel === UI_PANELS.INVENTORY) {
      this.closePanel();
    } else if (this.el.inventoryOverlay) {
      this.el.inventoryOverlay.hidden = true;
    }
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

  /**
   * Liga/desliga o painel técnico de depuração (posição, direção, estado e
   * rota). O painel fica oculto no modo normal e não interfere no HUD
   * principal.
   *
   * @param {boolean} visible
   */
  setDebugVisible(visible) {
    this.uiState = setUiDebugVisible(this.uiState, visible);
    this._applyDebugVisibility();
  }

  /** Alterna o painel técnico de depuração. */
  toggleDebug() {
    this.uiState = toggleUiDebug(this.uiState);
    this._applyDebugVisibility();
  }

  /** @returns {boolean} true quando o painel de depuração está visível. */
  get isDebugVisible() {
    return this.uiState.debugVisible;
  }

  /** @private */
  _applyDebugVisibility() {
    const visible = this.uiState.debugVisible;
    if (this.el.debugPanel) this.el.debugPanel.hidden = !visible;
    if (this.el.hud?.setAttribute) {
      this.el.hud.setAttribute('data-debug', visible ? 'true' : 'false');
    }
    const toggle = this.el.debugToggle;
    if (toggle) {
      toggle.setAttribute('aria-pressed', visible ? 'true' : 'false');
      if (toggle.dataset) toggle.dataset.state = visible ? 'on' : 'off';
      toggle.classList?.toggle?.('is-active', visible);
    }
    if (this.el.debugLabel) {
      this.el.debugLabel.textContent = `Painel de depuração: ${visible ? 'ligado' : 'desligado'}`;
    }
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
    this.closeDoorPrompt();
    this.clearLevelUp();
    this.clearFloatingTexts();
  }
}
