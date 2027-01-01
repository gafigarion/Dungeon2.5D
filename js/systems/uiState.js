/**
 * Estado puro da interface (painéis modais, seleção do inventário e painel de
 * depuração). Não conhece Phaser, DOM, eventos nem regras de jogo: apenas
 * descreve qual janela está aberta, o que está selecionado e se o modo de
 * depuração está visível.
 *
 * O estado é imutável (objetos congelados); cada função devolve um novo
 * estado. O HUD usa estas funções para decidir o que mostrar e a cena apenas
 * informa quando abrir/fechar um painel.
 */

import { INVENTORY_CONFIG, EQUIPMENT_SLOTS } from '../config/inventoryConfig.js';

/** Painéis modais disponíveis no HUD. */
export const UI_PANELS = Object.freeze({
  INVENTORY: 'inventory',
  CHARACTER: 'character',
  SETTINGS: 'settings',
});

/** Origens possíveis de uma seleção no inventário. */
export const UI_SELECTION_SOURCES = Object.freeze({
  BAG: 'bag',
  EQUIPMENT: 'equipment',
});

const VALID_PANELS = new Set(Object.values(UI_PANELS));
const VALID_SOURCES = new Set(Object.values(UI_SELECTION_SOURCES));
const VALID_SLOT_IDS = new Set(EQUIPMENT_SLOTS.map((slot) => slot.id));

/**
 * @param {unknown} value
 * @returns {boolean} true se o valor é um nome de painel válido.
 */
export function isPanelName(value) {
  return typeof value === 'string' && VALID_PANELS.has(value);
}

/**
 * Cria o estado inicial da interface.
 *
 * @param {{ activePanel?: string | null, debugVisible?: boolean, selection?: {source: string, key: number | string} | null }} [initial]
 * @returns {{ activePanel: string | null, debugVisible: boolean, selection: { source: 'bag' | 'equipment', key: number | string } | null }}
 */
export function createUiState(initial = {}) {
  const activePanel = isPanelName(initial.activePanel) ? initial.activePanel : null;
  const debugVisible = Boolean(initial.debugVisible);
  const selection = normalizeSelection(initial.selection);
  return Object.freeze({
    activePanel,
    debugVisible,
    selection: selection && activePanel === UI_PANELS.INVENTORY ? selection : null,
  });
}

/**
 * Normaliza uma seleção; retorna null quando inválida.
 *
 * @param {{source?: unknown, key?: unknown} | null | undefined} selection
 * @returns {{ source: 'bag' | 'equipment', key: number | string } | null}
 */
export function normalizeSelection(selection) {
  if (!selection || typeof selection !== 'object') return null;
  if (!VALID_SOURCES.has(selection.source)) return null;
  if (selection.source === UI_SELECTION_SOURCES.BAG) {
    const index = Number(selection.key);
    if (!Number.isInteger(index) || index < 0 || index >= INVENTORY_CONFIG.capacity) {
      return null;
    }
    return Object.freeze({ source: UI_SELECTION_SOURCES.BAG, key: index });
  }
  if (typeof selection.key !== 'string' || !VALID_SLOT_IDS.has(selection.key)) return null;
  return Object.freeze({ source: UI_SELECTION_SOURCES.EQUIPMENT, key: selection.key });
}

/**
 * Abre um painel modal. Abrir outro painel limpa a seleção do inventário;
 * painel inválido não altera o estado.
 *
 * @param {ReturnType<typeof createUiState>} state
 * @param {string} panel
 * @returns {ReturnType<typeof createUiState>}
 */
export function openPanel(state, panel) {
  if (!isPanelName(panel)) return state;
  const selection = panel === state.activePanel ? state.selection : null;
  return Object.freeze({ ...state, activePanel: panel, selection });
}

/**
 * Fecha o painel modal ativo e limpa a seleção do inventário.
 *
 * @param {ReturnType<typeof createUiState>} state
 * @returns {ReturnType<typeof createUiState>}
 */
export function closePanel(state) {
  if (state.activePanel === null && state.selection === null) return state;
  return Object.freeze({ ...state, activePanel: null, selection: null });
}

/**
 * Alterna um painel: fecha se já estiver aberto ou abre o informado.
 *
 * @param {ReturnType<typeof createUiState>} state
 * @param {string} panel
 * @returns {ReturnType<typeof createUiState>}
 */
export function togglePanel(state, panel) {
  if (!isPanelName(panel)) return state;
  return state.activePanel === panel ? closePanel(state) : openPanel(state, panel);
}

/**
 * @param {ReturnType<typeof createUiState>} state
 * @param {string | null} [panel] Painel específico ou qualquer painel quando omitido.
 * @returns {boolean}
 */
export function isPanelOpen(state, panel = null) {
  if (panel === null || panel === undefined) return state.activePanel !== null;
  return state.activePanel === panel;
}

/**
 * Liga/desliga o painel técnico de depuração (independente dos modais).
 *
 * @param {ReturnType<typeof createUiState>} state
 * @param {boolean} visible
 * @returns {ReturnType<typeof createUiState>}
 */
export function setDebugVisible(state, visible) {
  const next = Boolean(visible);
  if (state.debugVisible === next) return state;
  return Object.freeze({ ...state, debugVisible: next });
}

/**
 * @param {ReturnType<typeof createUiState>} state
 * @returns {ReturnType<typeof createUiState>}
 */
export function toggleDebug(state) {
  return setDebugVisible(state, !state.debugVisible);
}

/**
 * Seleciona um espaço do inventário (mochila ou equipamento). A seleção só
 * existe com o painel de inventário aberto; seleção inválida limpa a atual.
 *
 * @param {ReturnType<typeof createUiState>} state
 * @param {'bag' | 'equipment'} source
 * @param {number | string} key Índice da mochila ou id do espaço de equipamento.
 * @returns {ReturnType<typeof createUiState>}
 */
export function selectSlot(state, source, key) {
  if (state.activePanel !== UI_PANELS.INVENTORY) return state;
  const selection = normalizeSelection({ source, key });
  if (
    selection &&
    state.selection &&
    selection.source === state.selection.source &&
    selection.key === state.selection.key
  ) {
    return state;
  }
  return Object.freeze({ ...state, selection });
}

/**
 * @param {ReturnType<typeof createUiState>} state
 * @returns {ReturnType<typeof createUiState>}
 */
export function clearSelection(state) {
  if (!state.selection) return state;
  return Object.freeze({ ...state, selection: null });
}

/**
 * @param {ReturnType<typeof createUiState>} state
 * @param {'bag' | 'equipment'} source
 * @param {number | string} key
 * @returns {boolean}
 */
export function isSlotSelected(state, source, key) {
  const selection = state.selection;
  if (!selection) return false;
  return selection.source === source && selection.key === key;
}

/**
 * Resolve a seleção atual contra um estado de inventário, devolvendo o item e
 * o rótulo do espaço. Retorna null quando não há seleção válida ou o espaço
 * está vazio.
 *
 * @param {ReturnType<typeof createUiState>} state
 * @param {{ equipment?: Record<string, object | null>, slots?: Array<object | null> } | null | undefined} inventory
 * @returns {{ source: 'bag' | 'equipment', key: number | string, item: object, label: string, index: number | null, slotId: string | null } | null}
 */
export function resolveSelectedItem(state, inventory) {
  const selection = state?.selection;
  if (!selection || !inventory) return null;
  if (selection.source === UI_SELECTION_SOURCES.BAG) {
    const index = selection.key;
    const item = inventory.slots?.[index] ?? null;
    if (!item) return null;
    return {
      source: UI_SELECTION_SOURCES.BAG,
      key: index,
      item,
      label: `Mochila · espaço ${index + 1}`,
      index,
      slotId: null,
    };
  }
  const slotId = selection.key;
  const item = inventory.equipment?.[slotId] ?? null;
  if (!item) return null;
  const slot = EQUIPMENT_SLOTS.find((entry) => entry.id === slotId);
  return {
    source: UI_SELECTION_SOURCES.EQUIPMENT,
    key: slotId,
    item,
    label: slot?.label ?? slotId,
    index: null,
    slotId,
  };
}
