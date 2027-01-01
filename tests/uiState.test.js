import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  UI_ASSETS,
  UI_BREAKPOINTS,
  UI_BUTTON_SPRITES,
  UI_ICON_GRID,
  UI_ICONS,
  UI_PALETTE,
  UI_WINDOW_SPRITE,
} from '../js/config/uiConfig.js';
import {
  UI_PANELS,
  UI_SELECTION_SOURCES,
  clearSelection,
  closePanel,
  createUiState,
  isPanelName,
  isPanelOpen,
  isSlotSelected,
  normalizeSelection,
  openPanel,
  resolveSelectedItem,
  selectSlot,
  setDebugVisible,
  toggleDebug,
  togglePanel,
} from '../js/systems/uiState.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Lê largura/altura de um PNG pelo cabeçalho IHDR (sem dependências). */
function pngSize(relativePath) {
  const full = resolve(ROOT, relativePath);
  assert.equal(existsSync(full), true, `${relativePath} existe`);
  const header = readFileSync(full).subarray(0, 24);
  return { width: header.readUInt32BE(16), height: header.readUInt32BE(20) };
}

const SAMPLE_ITEM = Object.freeze({
  id: 'wooden_club',
  name: 'Clava de madeira',
  category: 'sword',
  bonuses: { atk: 5 },
});
const SAMPLE_INVENTORY = Object.freeze({
  equipment: Object.freeze({ sword: SAMPLE_ITEM, helmet: null }),
  slots: Object.freeze([SAMPLE_ITEM, null, null]),
});

test('createUiState começa sem painel, sem seleção e com depuração desligada', () => {
  const state = createUiState();
  assert.equal(Object.isFrozen(state), true);
  assert.equal(state.activePanel, null);
  assert.equal(state.selection, null);
  assert.equal(state.debugVisible, false);
  assert.equal(isPanelOpen(state), false);

  const withOptions = createUiState({ activePanel: 'character', debugVisible: true });
  assert.equal(withOptions.activePanel, UI_PANELS.CHARACTER);
  assert.equal(withOptions.debugVisible, true);
  // Sem o painel de inventário aberto, a seleção inicial é descartada.
  assert.equal(withOptions.selection, null);
});

test('painéis modais abrem, alternam, fecham e ignoram nomes inválidos', () => {
  let state = createUiState();
  assert.equal(isPanelName('inventory'), true);
  assert.equal(isPanelName('character'), true);
  assert.equal(isPanelName('settings'), true);
  assert.equal(isPanelName('loja'), false);
  assert.equal(isPanelName(null), false);

  const invalid = openPanel(state, 'loja');
  assert.equal(invalid, state);
  assert.equal(isPanelOpen(state), false);

  state = openPanel(state, UI_PANELS.INVENTORY);
  assert.equal(state.activePanel, 'inventory');
  assert.equal(isPanelOpen(state, 'inventory'), true);
  assert.equal(isPanelOpen(state, 'character'), false);
  assert.equal(isPanelOpen(state), true);

  // Abrir o mesmo painel preserva a seleção.
  state = selectSlot(state, UI_SELECTION_SOURCES.BAG, 0);
  const same = openPanel(state, UI_PANELS.INVENTORY);
  assert.deepEqual(same.selection, { source: 'bag', key: 0 });

  // Abrir outro painel limpa a seleção do inventário.
  const character = openPanel(state, UI_PANELS.CHARACTER);
  assert.equal(character.activePanel, 'character');
  assert.equal(character.selection, null);
  assert.equal(state.activePanel, 'inventory', 'estado anterior não é mutado');

  const toggledClosed = togglePanel(character, UI_PANELS.CHARACTER);
  assert.equal(toggledClosed.activePanel, null);
  assert.equal(toggledClosed.selection, null);

  const toggledOpen = togglePanel(toggledClosed, UI_PANELS.SETTINGS);
  assert.equal(toggledOpen.activePanel, 'settings');
  assert.equal(togglePanel(toggledOpen, 'inválido'), toggledOpen);

  const closed = closePanel(toggledOpen);
  assert.equal(closed.activePanel, null);
  assert.equal(closed.selection, null);
  assert.equal(closePanel(closed), closed, 'fechar sem painel é idempotente');
});

test('seleção do inventário valida origem/chave e só existe com o inventário aberto', () => {
  const closed = createUiState();
  assert.equal(selectSlot(closed, 'bag', 0), closed);
  assert.equal(selectSlot(closed, 'equipment', 'sword'), closed);

  const open = openPanel(closed, UI_PANELS.INVENTORY);
  assert.equal(normalizeSelection(null), null);
  assert.equal(normalizeSelection({ source: 'bag', key: -1 }), null);
  assert.equal(normalizeSelection({ source: 'bag', key: 20 }), null);
  assert.equal(normalizeSelection({ source: 'bag', key: 1.5 }), null);
  assert.equal(normalizeSelection({ source: 'equipment', key: 'slot-x' }), null);
  assert.equal(normalizeSelection({ source: 'outro', key: 0 }), null);
  assert.deepEqual(normalizeSelection({ source: 'bag', key: '2' }), { source: 'bag', key: 2 });
  assert.deepEqual(normalizeSelection({ source: 'equipment', key: 'sword' }), {
    source: 'equipment',
    key: 'sword',
  });

  let state = selectSlot(open, UI_SELECTION_SOURCES.BAG, 0);
  assert.deepEqual(state.selection, { source: 'bag', key: 0 });
  assert.equal(isSlotSelected(state, 'bag', 0), true);
  assert.equal(isSlotSelected(state, 'bag', 1), false);
  assert.equal(isSlotSelected(state, 'equipment', 0), false);
  assert.equal(selectSlot(state, 'bag', 0), state, 'selecionar o mesmo espaço é estável');

  state = selectSlot(state, UI_SELECTION_SOURCES.EQUIPMENT, 'sword');
  assert.deepEqual(state.selection, { source: 'equipment', key: 'sword' });
  assert.equal(isSlotSelected(state, 'equipment', 'sword'), true);
  assert.equal(isSlotSelected(state, 'bag', 0), false);

  // Entrada inválida limpa a seleção atual.
  state = selectSlot(state, 'bag', 99);
  assert.equal(state.selection, null);
  state = clearSelection(selectSlot(open, 'bag', 1));
  assert.equal(state.selection, null);
});

test('resolveSelectedItem devolve item, rótulo e ação conforme a origem', () => {
  const closed = createUiState();
  assert.equal(resolveSelectedItem(closed, SAMPLE_INVENTORY), null);

  const open = openPanel(closed, UI_PANELS.INVENTORY);
  const bag = resolveSelectedItem(selectSlot(open, 'bag', 0), SAMPLE_INVENTORY);
  assert.equal(bag.source, 'bag');
  assert.equal(bag.item, SAMPLE_ITEM);
  assert.equal(bag.index, 0);
  assert.equal(bag.slotId, null);
  assert.equal(bag.label, 'Mochila · espaço 1');

  const equipment = resolveSelectedItem(
    selectSlot(open, 'equipment', 'sword'),
    SAMPLE_INVENTORY,
  );
  assert.equal(equipment.source, 'equipment');
  assert.equal(equipment.item, SAMPLE_ITEM);
  assert.equal(equipment.index, null);
  assert.equal(equipment.slotId, 'sword');
  assert.equal(equipment.label, 'Arma');

  // Espaço vazio ou inventário ausente não resolvem item.
  assert.equal(resolveSelectedItem(selectSlot(open, 'bag', 1), SAMPLE_INVENTORY), null);
  assert.equal(resolveSelectedItem(selectSlot(open, 'equipment', 'helmet'), SAMPLE_INVENTORY), null);
  assert.equal(resolveSelectedItem(selectSlot(open, 'bag', 0), null), null);
});

test('painel de depuração é independente dos modais e alterna sem mutar o estado', () => {
  const base = createUiState();
  const on = setDebugVisible(base, true);
  assert.equal(on.debugVisible, true);
  assert.equal(base.debugVisible, false);
  assert.equal(on.activePanel, null);
  assert.equal(setDebugVisible(on, true), on);

  const toggled = toggleDebug(toggleDebug(on));
  assert.equal(toggled.debugVisible, true);

  const withPanel = openPanel(on, UI_PANELS.SETTINGS);
  assert.equal(withPanel.debugVisible, true);
  const closed = closePanel(withPanel);
  assert.equal(closed.debugVisible, true, 'fechar painel não desliga a depuração');
});

test('uiConfig aponta para PNGs originais existentes e recortes dentro das folhas', () => {
  const icons = pngSize(UI_ASSETS.icons);
  assert.deepEqual(icons, { width: UI_ICON_GRID.sheetWidth, height: UI_ICON_GRID.sheetHeight });
  assert.equal(UI_ICON_GRID.columns * UI_ICON_GRID.size, UI_ICON_GRID.sheetWidth);
  assert.equal(UI_ICON_GRID.rows * UI_ICON_GRID.size, UI_ICON_GRID.sheetHeight);

  const seenNames = new Set();
  for (const [name, icon] of Object.entries(UI_ICONS)) {
    assert.equal(Number.isInteger(icon.col) && Number.isInteger(icon.row), true, name);
    assert.ok(icon.col >= 0 && icon.col < UI_ICON_GRID.columns, `${name}.col`);
    assert.ok(icon.row >= 0 && icon.row < UI_ICON_GRID.rows, `${name}.row`);
    assert.ok(typeof icon.label === 'string' && icon.label.length > 0, `${name}.label`);
    assert.equal(seenNames.has(name), false);
    seenNames.add(name);
    assert.equal(Object.isFrozen(icon), true);
  }

  const buttons = pngSize(UI_ASSETS.buttons);
  assert.deepEqual(buttons, { width: 400, height: 528 });
  for (const [name, sprite] of Object.entries(UI_BUTTON_SPRITES)) {
    assert.ok(sprite.width > 0 && sprite.height > 0, `${name} dimensões`);
    for (const state of ['normal', 'active']) {
      const pos = sprite[state];
      assert.ok(pos.x >= 0 && pos.y >= 0, `${name}.${state} origem`);
      assert.ok(pos.x + sprite.width <= buttons.width, `${name}.${state} largura`);
      assert.ok(pos.y + sprite.height <= buttons.height, `${name}.${state} altura`);
    }
  }

  const inventorySheet = pngSize(UI_ASSETS.inventory);
  assert.deepEqual(inventorySheet, {
    width: UI_WINDOW_SPRITE.sheetWidth,
    height: UI_WINDOW_SPRITE.sheetHeight,
  });
  const win = UI_WINDOW_SPRITE.window;
  assert.ok(win.x >= 0 && win.y >= 0 && win.width > 0 && win.height > 0);
  assert.ok(win.x + win.width <= inventorySheet.width);
  assert.ok(win.y + win.height <= inventorySheet.height);
  assert.ok(UI_WINDOW_SPRITE.headerHeight > 0 && UI_WINDOW_SPRITE.headerHeight < win.height);

  assert.equal(Object.isFrozen(UI_ASSETS), true);
  assert.equal(Object.isFrozen(UI_PALETTE), true);
  for (const value of Object.values(UI_PALETTE)) {
    assert.match(value, /^#[0-9a-f]{6}$/i);
  }
  assert.ok(UI_BREAKPOINTS.touchTargetPx >= 44);
  assert.ok(UI_BREAKPOINTS.touchTargetPreferredPx >= UI_BREAKPOINTS.touchTargetPx);
});

test('index.html e style.css expõem os contratos de UI, toque e responsividade', () => {
  const html = readFileSync(resolve(ROOT, 'index.html'), 'utf8');
  const css = readFileSync(resolve(ROOT, 'style.css'), 'utf8');

  // Estrutura principal do HUD compacto e painéis separados.
  for (const id of [
    'hud-hero-hp',
    'hud-hero-hp-bar',
    'hud-hero-hp-fill',
    'hud-hero-level',
    'hud-hero-xp',
    'hud-hero-xp-bar',
    'hud-hero-xp-fill',
    'hud-wait-tag',
    'hud-debug-panel',
    'inventory-overlay',
    'inventory-equipment',
    'inventory-grid',
    'inventory-details',
    'character-overlay',
    'character-level',
    'character-xp-total',
    'character-xp-next',
    'character-hp',
    'character-atk',
    'character-def',
    'character-acc',
    'character-eva',
    'character-crit',
    'character-int',
    'character-mdef',
    'settings-overlay',
    'settings-debug-toggle',
    'defeat-overlay',
  ]) {
    assert.match(html, new RegExp(`id="${id}"`), `#${id} existe no HTML`);
  }
  for (const action of [
    'inventory',
    'character',
    'settings',
    'inventory-close',
    'character-close',
    'settings-close',
    'debug-toggle',
    'wait',
    'cancel',
    'center',
    'zoom-in',
    'zoom-out',
    'restart',
  ]) {
    assert.match(html, new RegExp(`data-action="${action}"`), `ação ${action}`);
  }
  // O painel técnico tem os quatro campos e começa oculto (modo normal).
  assert.match(html, /id="hud-debug-panel"[^>]*hidden/);
  for (const label of ['Posição', 'Direção', 'Estado', 'Rota']) {
    assert.match(html, new RegExp(`<dt>${label}</dt>`), `campo ${label}`);
  }
  // O HUD principal não exibe mais os sete atributos (foram para Personagem).
  for (const id of ['hud-hero-atk', 'hud-hero-def', 'hud-hero-acc', 'hud-hero-eva']) {
    assert.doesNotMatch(html, new RegExp(`id="${id}"`));
  }
  assert.match(html, /name="viewport"[^>]*viewport-fit=cover/);

  // CSS: sprites originais, pixel art sem suavização, áreas seguras e toque.
  assert.match(css, /assets\/ui\/Icons\.png/);
  assert.match(css, /assets\/ui\/Buttons\.png/);
  assert.match(css, /assets\/ui\/Inventory\.png/);
  assert.match(css, /image-rendering:\s*pixelated/);
  assert.match(css, /env\(safe-area-inset-top/);
  assert.match(css, /env\(safe-area-inset-bottom/);
  assert.match(css, /touch-action:\s*manipulation/);
  assert.match(css, /touch-action:\s*none/);
  assert.match(css, /overscroll-behavior:\s*contain/);
  assert.match(css, /-webkit-overflow-scrolling:\s*touch/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);

  // Breakpoints cobrindo desktop, tablet, celular horizontal e vertical.
  assert.match(css, /@media \(max-width: 1100px\)/);
  assert.match(css, /@media \(max-width: 900px\)/);
  assert.match(css, /@media \(max-height: 480px\)/);
  assert.match(css, /@media \(max-width: 640px\)/);
  assert.match(css, /@media \(max-width: 380px\)/);
  assert.match(css, /@media \(max-height: 390px\) and \(orientation: landscape\)/);
});
