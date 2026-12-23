import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ITEMS,
  ITEMS_BY_ID,
  STARTER_BACKPACK,
  STARTER_EQUIPMENT,
} from '../js/config/items.js';
import { EQUIPMENT_SLOTS } from '../js/config/inventoryConfig.js';
import {
  canEquipItem,
  countEquippedItems,
  countInventoryItems,
  createStarterInventory,
  getEquipmentItem,
  getInventoryItem,
} from '../js/systems/inventory.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const EXPECTED_COUNTS = Object.freeze({
  helmet: 7,
  armor: 11,
  legs: 6,
  boots: 4,
  gloves: 7,
  cape: 1,
  shield: 6,
  accessory: 8,
  sword: 10,
});

test('catálogo contém os 60 itens dos pacotes com categorias e bônus válidos', () => {
  assert.equal(ITEMS.length, 60);
  const ids = ITEMS.map((item) => item.id);
  assert.equal(new Set(ids).size, 60, 'identificadores únicos');
  assert.equal(Object.keys(ITEMS_BY_ID).length, 60);

  const counts = {};
  const accepts = new Set(EQUIPMENT_SLOTS.map((slot) => slot.accepts));
  for (const entry of ITEMS) {
    assert.equal(Object.isFrozen(entry), true, `${entry.id} congelado`);
    assert.equal(typeof entry.name, 'string');
    assert.ok(entry.name.length > 0, `${entry.id} tem nome`);
    assert.ok(accepts.has(entry.category), `${entry.id} categoria conhecida`);
    assert.equal(ITEMS_BY_ID[entry.id], entry);
    assert.equal(entry.icon, `assets/items/${entry.id}.png`);
    counts[entry.category] = (counts[entry.category] ?? 0) + 1;

    const { bonuses } = entry;
    assert.equal(Object.isFrozen(bonuses), true, `${entry.id} bônus congelados`);
    for (const field of ['atk', 'def', 'eva']) {
      assert.ok(Number.isInteger(bonuses[field]), `${entry.id}.${field} inteiro`);
    }
    assert.ok(bonuses.atk >= 0, `${entry.id} ATK não negativo`);
    assert.ok(bonuses.def >= 0, `${entry.id} DEF não negativo`);
    assert.ok(bonuses.eva >= -100 && bonuses.eva <= 100, `${entry.id} EVA percentual`);
    assert.ok(
      bonuses.atk !== 0 || bonuses.def !== 0 || bonuses.eva !== 0,
      `${entry.id} tem algum efeito`,
    );
  }
  assert.deepEqual(counts, EXPECTED_COUNTS);
});

test('todos os ícones existem em assets/items e medem 32×32', () => {
  for (const entry of ITEMS) {
    const filePath = resolve(ROOT, entry.icon);
    assert.equal(existsSync(filePath), true, `ícone ausente: ${entry.icon}`);
    const header = readFileSync(filePath).subarray(0, 24);
    assert.equal(header.toString('ascii', 1, 4), 'PNG', `${entry.icon} é PNG`);
    const width = header.readUInt32BE(16);
    const height = header.readUInt32BE(20);
    assert.equal(width, 32, `${entry.icon} largura`);
    assert.equal(height, 32, `${entry.icon} altura`);
  }
});

test('bônus dos itens acompanham a aparência (pesado defende mais e evade menos)', () => {
  const byId = ITEMS_BY_ID;
  const light = byId.leather_jacket;
  const heavy = byId.platemail;
  assert.ok(heavy.bonuses.def > light.bonuses.def, 'placas defendem mais que couro');
  assert.ok(heavy.bonuses.eva < light.bonuses.eva, 'placas penalizam mais a evasão');
  assert.ok(heavy.bonuses.eva < 0, 'armadura pesada tem evasão negativa');
  assert.ok(light.bonuses.eva > 0, 'couro leve soma evasão');
  assert.ok(byId.cloak.bonuses.eva > 0, 'capa soma evasão');
  assert.ok(byId.tower_shield.bonuses.def > byId.wooden_buckler.bonuses.def);
  assert.ok(byId.gauntlets.bonuses.atk > 0, 'manoplas somam ataque');
  assert.ok(byId.tile046.bonuses.atk > 0, 'amuleto de presa soma ataque');
  assert.ok(
    byId.gold_ring.bonuses.def > byId.copper_ring.bonuses.def &&
      byId.gold_ring.bonuses.eva > byId.copper_ring.bonuses.eva,
    'anel de ouro supera o de cobre em defesa e evasão',
  );
});

test('armas usam a categoria sword, somam ATK e escalam pela aparência', () => {
  const weapons = ITEMS.filter((entry) => entry.category === 'sword');
  assert.equal(weapons.length, 10);
  for (const weapon of weapons) {
    assert.ok(weapon.bonuses.atk > 0, `${weapon.id} soma ataque`);
  }
  const byId = ITEMS_BY_ID;
  const byAtk = (id) => byId[id].bonuses.atk;
  assert.ok(byAtk('wooden_club') < byAtk('silver_sword'), 'clava é mais fraca que espada');
  assert.ok(byAtk('silver_sword') < byAtk('twilight_sword'));
  assert.ok(byAtk('twilight_sword') < byAtk('solar_sword'));
  assert.ok(byAtk('solar_sword') < byAtk('arcane_sword'), 'espada arcana é a mais forte');
  assert.equal(
    weapons.filter((weapon) => weapon.bonuses.atk === Math.max(...weapons.map((w) => w.bonuses.atk)))
      .length,
    1,
    'maior ATK é exclusivo da espada arcana',
  );
  assert.ok(byId.stone_mace.bonuses.eva < 0, 'maça de pedra é pesada');
  assert.ok(byId.lightning_blade.bonuses.eva > 0, 'lâmina de relâmpago é ágil');
  assert.ok(byId.nature_staff.bonuses.def > 0, 'cajado da natureza dá defesa');
  assert.ok(byId.silver_sword.bonuses.def > 0, 'espada de prata equilibra ataque e defesa');
});

test('configuração inicial monta equipamento e mochila sem duplicatas', () => {
  const starter = createStarterInventory();
  assert.equal(Object.isFrozen(starter), true);
  assert.equal(Object.isFrozen(starter.equipment), true);
  assert.equal(Object.isFrozen(starter.slots), true);
  assert.equal(countEquippedItems(starter), Object.keys(STARTER_EQUIPMENT).length);
  assert.equal(countInventoryItems(starter), STARTER_BACKPACK.length);
  assert.ok(STARTER_BACKPACK.length <= 20);

  const seen = new Set();
  for (const [slotId, itemId] of Object.entries(STARTER_EQUIPMENT)) {
    const item = ITEMS_BY_ID[itemId];
    assert.ok(item, `item inicial existe: ${itemId}`);
    assert.equal(canEquipItem(item, slotId), true, `${itemId} cabe em ${slotId}`);
    assert.equal(getEquipmentItem(starter, slotId), item);
    seen.add(itemId);
  }
  STARTER_BACKPACK.forEach((itemId, index) => {
    assert.equal(seen.has(itemId), false, `sem duplicata: ${itemId}`);
    seen.add(itemId);
    assert.equal(getInventoryItem(starter, index), ITEMS_BY_ID[itemId]);
  });
  for (let index = STARTER_BACKPACK.length; index < 20; index += 1) {
    assert.equal(getInventoryItem(starter, index), null);
  }

  assert.equal(getEquipmentItem(starter, 'sword'), ITEMS_BY_ID.wooden_club);
  const weaponIds = new Set(
    ITEMS.filter((entry) => entry.category === 'sword').map((entry) => entry.id),
  );
  const starterIds = [
    ...Object.values(STARTER_EQUIPMENT),
    ...STARTER_BACKPACK,
  ];
  for (const weaponId of weaponIds) {
    assert.ok(starterIds.includes(weaponId), `arma inicial disponível: ${weaponId}`);
  }
  assert.equal(getEquipmentItem(starter, 'sword'), ITEMS_BY_ID.wooden_club);
});
