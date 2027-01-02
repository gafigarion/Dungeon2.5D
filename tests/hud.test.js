import test from 'node:test';
import assert from 'node:assert/strict';

import {
  Hud,
  describeLevelUp,
  describeSelectedItem,
  describeWaitButton,
  formatCell,
  formatCharacterXp,
  formatDirection,
  formatItemBonuses,
  formatItemSummary,
  formatProgressionText,
} from '../js/ui/hud.js';
import { UI_PANELS, UI_SELECTION_SOURCES } from '../js/systems/uiState.js';

/**
 * Documento mínimo para exercitar o Hud sem navegador.
 * @returns {{doc: object, elements: Map<string, object>}}
 */
function createStubDocument() {
  const elements = new Map();
  const makeElement = () => {
    const attrs = {};
    const node = {
      textContent: '',
      hidden: true,
      dataset: {},
      children: [],
      style: { setProperty(name, value) { this[name] = value; } },
      classList: { toggle() {}, add() {}, remove() {} },
      setAttribute(name, value) { attrs[name] = String(value); },
      getAttribute(name) { return attrs[name] ?? null; },
      addEventListener() {},
      removeEventListener() {},
      appendChild(child) { node.children.push(child); return child; },
      querySelector() { return null; },
      querySelectorAll() { return []; },
      get childElementCount() { return node.children.length; },
    };
    return node;
  };
  const getElementById = (id) => {
    if (!elements.has(id)) {
      const element = makeElement();
      if (id === 'hud-floaters') {
        element.children = [];
        element.appendChild = (node) => {
          element.children.push(node);
          return node;
        };
        element.removeChild = (node) => {
          const index = element.children.indexOf(node);
          if (index >= 0) element.children.splice(index, 1);
          return node;
        };
        Object.defineProperty(element, 'firstChild', {
          get() { return element.children[0] ?? null; },
        });
      }
      elements.set(id, element);
    }
    return elements.get(id);
  };
  const doc = {
    getElementById,
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: () => makeElement(),
    addEventListener() {},
    removeEventListener() {},
    activeElement: null,
  };
  return { doc, elements };
}

test('formatCell exibe coordenadas em base 1', () => {
  assert.equal(formatCell({ x: 0, y: 0 }), '(1, 1)');
  assert.equal(formatCell({ x: 4, y: 15 }), '(5, 16)');
  assert.equal(formatCell({ x: 24, y: 18 }), '(25, 19)');
});

test('formatDirection traduz as direções e trata valores desconhecidos', () => {
  assert.equal(formatDirection('se'), 'Sudeste');
  assert.equal(formatDirection('sw'), 'Sudoeste');
  assert.equal(formatDirection('ne'), 'Nordeste');
  assert.equal(formatDirection('nw'), 'Noroeste');
  assert.equal(formatDirection('x'), '—');
});

test('formatItemBonuses e formatItemSummary exibem atributos em português', () => {
  assert.equal(formatItemBonuses({ atk: 0, def: 0, eva: 0 }), 'Sem bônus');
  assert.equal(formatItemBonuses(null), 'Sem bônus');
  assert.equal(
    formatItemBonuses({ atk: 1, def: 2, eva: -1 }),
    'ATK +1 · DEF +2 · EVA −1%',
  );
  assert.equal(formatItemBonuses({ eva: 3 }), 'EVA +3%');
  assert.equal(formatItemBonuses({ def: Number.NaN }), 'Sem bônus');
  assert.equal(
    formatItemBonuses({ atk: 1, def: 2, acc: 5, eva: -1, crit: 3 }),
    'ATK +1 · DEF +2 · ACC +5% · EVA −1% · CRIT +3%',
  );
  assert.equal(formatItemBonuses({ acc: 4 }), 'ACC +4%');
  assert.equal(formatItemBonuses({ crit: -2 }), 'CRIT −2%');
  assert.equal(formatItemBonuses({ acc: 0, crit: 0 }), 'Sem bônus');
  assert.equal(
    formatItemSummary({ name: 'Peitoral', bonuses: { atk: 0, def: 5, eva: -4 } }),
    'Peitoral — DEF +5 · EVA −4%',
  );
  assert.equal(formatItemSummary('Poção'), 'Poção');
  assert.equal(formatItemSummary(null), 'Item');

  // Bônus de PV máximo (maxHp ou alias hp), INT e MDEF também aparecem.
  assert.equal(
    formatItemBonuses({ maxHp: 10, int: 2, mdef: 3 }),
    'PV +10 · INT +2 · MDEF +3',
  );
  assert.equal(formatItemBonuses({ hp: 5, mdef: -1 }), 'PV +5 · MDEF −1');
});

test('formatProgressionText exibe XP/nível e trata o nível máximo sem requisito', () => {
  assert.equal(
    formatProgressionText({ level: 1, xp: 0, xpForNext: 16, isMaxLevel: false }),
    'XP 0/16',
  );
  assert.equal(
    formatProgressionText({ level: 9, xp: 1000, xpForNext: 2049, isMaxLevel: false }),
    'XP 1000/2049',
  );
  assert.equal(
    formatProgressionText({ level: 99, xp: 9999682, xpForNext: null, isMaxLevel: true }),
    'XP 9999682 · NÍVEL MÁXIMO',
  );
  assert.equal(formatProgressionText(null), 'XP 0/0');
});

test('describeLevelUp gera aviso único para um ou vários níveis e lista ganhos', () => {
  assert.deepEqual(
    describeLevelUp({ previousLevel: 1, level: 2, levelsGained: 1, gains: { maxHp: 7 } }),
    { title: 'NÍVEL 2 ALCANÇADO!', detail: 'PV +7' },
  );
  const multi = describeLevelUp({
    previousLevel: 1,
    level: 10,
    levelsGained: 9,
    gains: { maxHp: 87, atk: 7, def: 9, acc: 7, eva: 2, int: 5, mdef: 7 },
  });
  assert.equal(multi.title, 'NÍVEL 10 ALCANÇADO! (+9 níveis)');
  assert.equal(
    multi.detail,
    'PV +87 · ATK +7 · DEF +9 · ACC +7 · EVA +2 · INT +5 · MDEF +7',
  );
  const maxed = describeLevelUp({
    previousLevel: 98,
    level: 99,
    levelsGained: 1,
    gains: {},
    isMaxLevel: true,
  });
  assert.deepEqual(maxed, { title: 'NÍVEL 99 ALCANÇADO!', detail: 'Nível máximo' });
  assert.equal(describeLevelUp({ level: 0 }), null);
});

test('Hud.setHeroVitals exibe PV no HUD e atributos no painel do personagem', () => {
  const { doc, elements } = createStubDocument();
  const hud = new Hud(doc);
  hud.setHeroVitals({
    maxHp: 100,
    hp: 73,
    atk: 18,
    def: 6,
    eva: 15,
    acc: 25,
    crit: 10,
    int: 7,
    mdef: 9,
  });

  assert.equal(elements.get('hud-hero-hp').textContent, '73/100');
  assert.equal(elements.get('hud-hero-hp-fill').style.width, '73.0%');
  assert.equal(elements.get('hud-hero-hp-bar').getAttribute('aria-valuenow'), '73');
  assert.equal(elements.get('hud-hero-hp-bar').getAttribute('aria-valuemax'), '100');
  assert.equal(elements.get('character-hp').textContent, '73/100');
  assert.equal(elements.get('character-atk').textContent, '18');
  assert.equal(elements.get('character-def').textContent, '6');
  assert.equal(elements.get('character-acc').textContent, '25%');
  assert.equal(elements.get('character-eva').textContent, '15%');
  assert.equal(elements.get('character-crit').textContent, '10%');
  assert.equal(elements.get('character-int').textContent, '7');
  assert.equal(elements.get('character-mdef').textContent, '9');

  hud.setHeroVitals({ maxHp: 100, hp: 100, atk: 15, def: 5, eva: 10 });
  assert.equal(elements.get('character-acc').textContent, '0%');
  assert.equal(elements.get('character-crit').textContent, '0%');
  assert.equal(elements.get('character-int').textContent, '0');
  assert.equal(elements.get('character-mdef').textContent, '0');
});

test('Hud.setProgression atualiza nível, texto, barra e estado de nível máximo', () => {
  const { doc, elements } = createStubDocument();
  const hud = new Hud(doc);

  hud.setProgression({
    level: 1,
    xp: 8,
    xpInLevel: 8,
    xpSpan: 16,
    xpForNext: 16,
    fraction: 0.5,
    isMaxLevel: false,
  });
  assert.equal(elements.get('hud-hero-level').textContent, '1');
  assert.equal(elements.get('hud-hero-xp').textContent, 'XP 8/16');
  assert.equal(elements.get('hud-hero-xp-fill').style.width, '50.0%');
  assert.equal(elements.get('hud-hero-xp-bar').getAttribute('aria-valuenow'), '8');
  assert.equal(elements.get('hud-hero-xp-bar').getAttribute('aria-valuemax'), '16');
  assert.equal(elements.get('character-level').textContent, '1');
  assert.equal(elements.get('character-xp-total').textContent, '8 XP');
  assert.equal(
    elements.get('character-xp-next').textContent,
    'Faltam 8 XP para o nível 2 (16 XP)',
  );
  assert.equal(elements.get('character-xp-fill').style.width, '50.0%');
  assert.equal(elements.get('character-xp-bar').getAttribute('aria-valuenow'), '8');

  hud.setProgression({
    level: 99,
    xp: 9999682,
    xpInLevel: 0,
    xpSpan: 0,
    xpForNext: null,
    fraction: 1,
    isMaxLevel: true,
  });
  assert.equal(elements.get('hud-hero-level').textContent, '99');
  assert.equal(elements.get('hud-hero-xp').textContent, 'XP 9999682 · NÍVEL MÁXIMO');
  assert.equal(elements.get('hud-hero-xp-fill').style.width, '100.0%');
  assert.equal(elements.get('hud-hero-xp-bar').getAttribute('aria-valuenow'), '100');
  assert.equal(elements.get('hud-hero-xp-bar').getAttribute('aria-valuemax'), '100');
  assert.equal(elements.get('character-level').textContent, '99');
  assert.equal(elements.get('character-xp-total').textContent, '9999682 XP');
  assert.equal(elements.get('character-xp-next').textContent, 'Nível máximo alcançado');
  assert.equal(elements.get('character-xp-fill').style.width, '100.0%');
  assert.equal(elements.get('character-xp-bar').getAttribute('aria-valuenow'), '100');
});

test('Hud.showLevelUp e clearLevelUp controlam o aviso discreto', () => {
  const { doc, elements } = createStubDocument();
  const hud = new Hud(doc);
  hud.showLevelUp({ previousLevel: 1, level: 2, levelsGained: 1, gains: { maxHp: 7 } });
  assert.equal(elements.get('hud-levelup').hidden, false);
  assert.equal(elements.get('hud-levelup-title').textContent, 'NÍVEL 2 ALCANÇADO!');
  assert.equal(elements.get('hud-levelup-detail').textContent, 'PV +7');
  hud.clearLevelUp();
  assert.equal(elements.get('hud-levelup').hidden, true);
  assert.equal(elements.get('hud-levelup-title').textContent, '');
  assert.equal(elements.get('hud-levelup-detail').textContent, '');
});

test('Hud.spawnFloatingText aceita o tom critical com "CRÍTICO!" e destaque', () => {
  const { doc, elements } = createStubDocument();
  const hud = new Hud(doc);
  hud.spawnFloatingText('CRÍTICO! −18', 120, 80, { tone: 'critical', durationMs: 500 });
  const layer = elements.get('hud-floaters');
  assert.equal(layer.children.length, 1);
  assert.equal(layer.children[0].textContent, 'CRÍTICO! −18');
  assert.equal(layer.children[0].className, 'float-text float-text--critical');
  assert.equal(layer.children[0].style.left, '120px');
  assert.equal(layer.children[0].style.top, '80px');
  hud.clearFloatingTexts();
  assert.equal(layer.children.length, 0);
});

test('formatCharacterXp e describeSelectedItem geram textos do painel e do inventário', () => {
  assert.deepEqual(formatCharacterXp({
    level: 3,
    xp: 120,
    xpForNext: 585,
    xpRemaining: 465,
    isMaxLevel: false,
  }), {
    accumulated: '120 XP',
    next: 'Faltam 465 XP para o nível 4 (585 XP)',
  });
  assert.deepEqual(
    formatCharacterXp({ level: 99, xp: 9999682, xpForNext: null, isMaxLevel: true }),
    { accumulated: '9999682 XP', next: 'Nível máximo alcançado' },
  );
  assert.deepEqual(formatCharacterXp(null), {
    accumulated: '0 XP',
    next: 'Os atributos atuais do herói aparecerão aqui.',
  });

  const item = { id: 'wooden_club', name: 'Clava de madeira', bonuses: { atk: 5 } };
  assert.equal(
    describeSelectedItem({
      source: UI_SELECTION_SOURCES.BAG,
      item,
      label: 'Mochila · espaço 1',
    }),
    'Selecionado: Clava de madeira — ATK +5 (Mochila · espaço 1) — clique para equipar.',
  );
  assert.equal(
    describeSelectedItem({
      source: UI_SELECTION_SOURCES.EQUIPMENT,
      item,
      label: 'Arma',
    }),
    'Selecionado: Clava de madeira — ATK +5 (Arma) — clique para guardar na mochila.',
  );
  assert.equal(describeSelectedItem(null), null);
  assert.equal(describeSelectedItem({ item: null }), null);
});

test('Hud abre, alterna e fecha painéis modais e controla a seleção do inventário', () => {
  const { doc, elements } = createStubDocument();
  const hud = new Hud(doc);
  const inventory = {
    equipment: {
      sword: { id: 'wooden_club', name: 'Clava de madeira', bonuses: { atk: 5 } },
    },
    slots: [{ id: 'cloth_hood', name: 'Capuz de tecido', bonuses: { def: 1 } }, null],
  };
  hud.setInventory(inventory);
  assert.equal(hud.activePanel, null);
  assert.equal(hud.isInventoryOpen, false);
  // Selecionar com o inventário fechado não cria seleção.
  assert.equal(hud.selectInventory({ source: 'bag', key: 0 }), false);
  assert.equal(hud.uiState.selection, null);

  hud.openInventory(inventory);
  assert.equal(hud.activePanel, UI_PANELS.INVENTORY);
  assert.equal(hud.isInventoryOpen, true);
  assert.equal(elements.get('inventory-overlay').hidden, false);
  assert.equal(elements.get('character-overlay').hidden, true);
  assert.equal(elements.get('settings-overlay').hidden, true);
  assert.equal(elements.get('inventory-used').textContent, '1');

  assert.equal(hud.selectInventory({ source: 'bag', key: 0 }), true);
  assert.deepEqual(hud.uiState.selection, { source: 'bag', key: 0 });
  assert.equal(hud.selectInventory({ source: 'bag', key: 0 }), false);
  assert.equal(hud.selectInventory({ source: 'bag', key: 9 }), true);
  assert.deepEqual(hud.uiState.selection, { source: 'bag', key: 9 });
  assert.equal(hud.selectInventory({ source: 'bag', key: 20 }), true);
  assert.equal(hud.uiState.selection, null);

  // Trocar para o painel do personagem fecha o inventário e limpa a seleção.
  hud.selectInventory({ source: 'bag', key: 0 });
  hud.openCharacter();
  assert.equal(hud.activePanel, UI_PANELS.CHARACTER);
  assert.equal(hud.isInventoryOpen, false);
  assert.equal(hud.uiState.selection, null);
  assert.equal(elements.get('inventory-overlay').hidden, true);
  assert.equal(elements.get('character-overlay').hidden, false);

  hud.togglePanel(UI_PANELS.CHARACTER);
  assert.equal(hud.activePanel, null);
  assert.equal(elements.get('character-overlay').hidden, true);

  hud.openSettings();
  assert.equal(hud.activePanel, UI_PANELS.SETTINGS);
  assert.equal(elements.get('settings-overlay').hidden, false);
  hud.closeSettings();
  assert.equal(hud.activePanel, null);
  assert.equal(elements.get('settings-overlay').hidden, true);
});

test('Hud mantém a seleção válida ao atualizar o inventário e a limpa se o item sumir', () => {
  const { doc } = createStubDocument();
  const hud = new Hud(doc);
  const item = { id: 'cloth_hood', name: 'Capuz de tecido', bonuses: { def: 1 } };
  const inventory = { equipment: {}, slots: [item, null] };
  hud.openInventory(inventory);
  hud.selectInventory({ source: 'bag', key: 0 });
  assert.deepEqual(hud.uiState.selection, { source: 'bag', key: 0 });

  hud.setInventory({ equipment: {}, slots: [null, null] });
  assert.equal(hud.uiState.selection, null);
});

test('Hud controla o painel de depuração separado do HUD principal (?debug e Configurações)', () => {
  const { doc, elements } = createStubDocument();
  const normal = new Hud(doc);
  const debugPanel = elements.get('hud-debug-panel');
  const hudRoot = elements.get('hud');
  const toggle = elements.get('settings-debug-toggle');
  assert.equal(normal.isDebugVisible, false);
  assert.equal(debugPanel.hidden, true);
  assert.equal(hudRoot.getAttribute('data-debug'), 'false');
  assert.equal(toggle.getAttribute('aria-pressed'), 'false');

  normal.toggleDebug();
  assert.equal(normal.isDebugVisible, true);
  assert.equal(debugPanel.hidden, false);
  assert.equal(hudRoot.getAttribute('data-debug'), 'true');
  assert.equal(toggle.getAttribute('aria-pressed'), 'true');
  assert.equal(elements.get('settings-debug-label').textContent, 'Painel de depuração: ligado');
  // O painel técnico não abre nem fecha painéis modais.
  assert.equal(normal.activePanel, null);

  normal.setDebugVisible(false);
  assert.equal(debugPanel.hidden, true);

  const debugDoc = createStubDocument();
  const fromQuery = new Hud(debugDoc.doc, { debug: true });
  assert.equal(fromQuery.isDebugVisible, true);
  assert.equal(debugDoc.elements.get('hud-debug-panel').hidden, false);
});

test('describeWaitButton cobre fase do herói, turno dos inimigos, espera agendada e bloqueios', () => {
  assert.deepEqual(describeWaitButton(), {
    state: 'hero',
    pending: false,
    tag: '1 turno',
    title: 'Esperar um turno (os inimigos agem)',
  });

  assert.deepEqual(describeWaitButton({ phase: 'enemies' }), {
    state: 'enemies',
    pending: false,
    tag: 'inimigos',
    title: 'Turno dos inimigos — clique para agendar uma espera',
  });

  const pending = describeWaitButton({ phase: 'enemies', pending: true });
  assert.equal(pending.state, 'enemies');
  assert.equal(pending.pending, true);
  assert.equal(pending.tag, 'agendada');
  assert.match(pending.title, /Espera agendada/);

  const pendingHero = describeWaitButton({ phase: 'hero', pending: true });
  assert.equal(pendingHero.state, 'hero');
  assert.equal(pendingHero.pending, true);
  assert.equal(pendingHero.tag, 'agendada');

  for (const state of [
    describeWaitButton({ phase: 'hero', disabled: true, pending: true }),
    describeWaitButton({ phase: 'enemies', disabled: true }),
  ]) {
    assert.equal(state.state, 'disabled');
    assert.equal(state.pending, false);
    assert.equal(state.tag, '—');
    assert.match(state.title, /indisponível/);
  }
});

test('Hud abre e fecha o prompt de porta sem mexer no painel modal ativo', () => {
  const { doc, elements } = createStubDocument();
  const hud = new Hud(doc);
  const overlay = elements.get('door-overlay');
  assert.equal(overlay.hidden, true);

  hud.openDoorPrompt('Deseja atravessar esta porta?');
  assert.equal(overlay.hidden, false);
  assert.equal(elements.get('door-message').textContent, 'Deseja atravessar esta porta?');
  assert.equal(hud.activePanel, null);

  hud.closeDoorPrompt();
  assert.equal(overlay.hidden, true);
  assert.equal(hud._doorConfirm, null);
  assert.equal(hud._doorCancel, null);
});

test('Hud.destroy fecha o prompt de porta pendente', () => {
  const { doc, elements } = createStubDocument();
  const hud = new Hud(doc);
  hud.openDoorPrompt('Atravessar?');
  hud.destroy();
  assert.equal(elements.get('door-overlay').hidden, true);
});
