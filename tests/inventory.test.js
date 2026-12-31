import test from 'node:test';
import assert from 'node:assert/strict';

import {
  EQUIPMENT_SLOTS,
  EQUIPMENT_SLOT_IDS,
  INVENTORY_CONFIG,
} from '../js/config/inventoryConfig.js';
import { ITEMS_BY_ID } from '../js/config/items.js';
import { HERO_COMBAT_STATS } from '../js/config/combatConfig.js';
import { createStats, withStatBonuses } from '../js/systems/stats.js';
import {
  EQUIP_RESULT,
  UNEQUIP_RESULT,
  canEquipItem,
  computeEquipmentBonuses,
  countEquippedItems,
  countInventoryItems,
  createInventory,
  equipItemFromInventory,
  findFirstEmptyInventorySlot,
  getEquipmentItem,
  getEquipmentSlot,
  getInventoryItem,
  isEquipmentSlotId,
  isValidInventoryIndex,
  setEquipmentItem,
  setInventoryItem,
  unequipSlot,
} from '../js/systems/inventory.js';

test('configuração define 10 espaços de equipamento e 20 de mochila', () => {
  assert.equal(EQUIPMENT_SLOTS.length, 10);
  assert.deepEqual(
    EQUIPMENT_SLOTS.map((slot) => slot.label),
    [
      'Elmo',
      'Armadura',
      'Calça',
      'Bota',
      'Capa',
      'Luva',
      'Escudo',
      'Arma',
      'Acessório 1',
      'Acessório 2',
    ],
  );
  assert.equal(new Set(EQUIPMENT_SLOT_IDS).size, 10);
  assert.equal(EQUIPMENT_SLOT_IDS.includes('sword'), true);
  assert.equal(EQUIPMENT_SLOTS.find((slot) => slot.id === 'accessory1').accepts, 'accessory');
  assert.equal(EQUIPMENT_SLOTS.find((slot) => slot.id === 'accessory2').accepts, 'accessory');
  assert.equal(EQUIPMENT_SLOTS.every((slot) => Object.isFrozen(slot)), true);

  assert.equal(INVENTORY_CONFIG.capacity, 20);
  assert.equal(INVENTORY_CONFIG.columns * INVENTORY_CONFIG.rows, INVENTORY_CONFIG.capacity);
});

test('createInventory nasce vazio, com estado congelado', () => {
  const inventory = createInventory();
  assert.equal(Object.isFrozen(inventory), true);
  assert.equal(Object.isFrozen(inventory.equipment), true);
  assert.equal(Object.isFrozen(inventory.slots), true);
  assert.equal(Object.keys(inventory.equipment).length, 10);
  assert.equal(inventory.slots.length, 20);
  assert.equal(EQUIPMENT_SLOT_IDS.every((id) => inventory.equipment[id] === null), true);
  assert.equal(inventory.slots.every((slot) => slot === null), true);
  assert.equal(countInventoryItems(inventory), 0);
  assert.equal(countEquippedItems(inventory), 0);
  assert.equal(findFirstEmptyInventorySlot(inventory), 0);
});

test('setInventoryItem e setEquipmentItem são imutáveis e validam entradas', () => {
  const inventory = createInventory();
  const sword = { id: 'sword', name: 'Espada curta', category: 'sword' };
  const withSword = setInventoryItem(inventory, 4, sword);
  assert.equal(inventory.slots[4], null, 'estado original não muda');
  assert.equal(getInventoryItem(withSword, 4), sword);
  assert.equal(getInventoryItem(withSword, 0), null);

  const equipped = setEquipmentItem(withSword, 'sword', sword);
  assert.equal(getEquipmentItem(equipped, 'sword'), sword);
  assert.equal(getEquipmentItem(withSword, 'sword'), null, 'estado anterior preservado');
  assert.equal(countEquippedItems(equipped), 1);
  assert.equal(countInventoryItems(equipped), 1, 'mochila preservada');

  const cleared = setEquipmentItem(equipped, 'sword', null);
  assert.equal(getEquipmentItem(cleared, 'sword'), null);
  assert.equal(countEquippedItems(cleared), 0);

  assert.throws(() => setEquipmentItem(inventory, 'anel', sword), RangeError);
  assert.throws(() => setInventoryItem(inventory, -1, sword), RangeError);
  assert.throws(() => setInventoryItem(inventory, 20, sword), RangeError);
  assert.throws(() => setInventoryItem(inventory, 1.5, sword), RangeError);
  assert.throws(() => setInventoryItem(inventory, 0, 'espada'), TypeError);
  assert.throws(() => setEquipmentItem(null, 'sword', sword), TypeError);
  assert.throws(() => setInventoryItem({ ...inventory, slots: [] }, 0, sword), TypeError);
});

test('helpers de consulta e contagem refletem os espaços ocupados', () => {
  assert.equal(isEquipmentSlotId('helmet'), true);
  assert.equal(isEquipmentSlotId('ring'), false);
  assert.equal(isValidInventoryIndex(0), true);
  assert.equal(isValidInventoryIndex(19), true);
  assert.equal(isValidInventoryIndex(20), false);
  assert.equal(isValidInventoryIndex('0'), false);
  assert.equal(getEquipmentSlot('accessory2').accepts, 'accessory');
  assert.equal(getEquipmentSlot('desconhecido'), null);
  assert.throws(() => getInventoryItem(createInventory(), 20), RangeError);

  let inventory = createInventory();
  const first = { id: 'pocao', name: 'Poção' };
  const second = { id: 'capa', name: 'Capa' };
  inventory = setInventoryItem(inventory, 0, first);
  inventory = setInventoryItem(inventory, 3, second);
  assert.equal(findFirstEmptyInventorySlot(inventory), 1);
  assert.equal(countInventoryItems(inventory), 2);
  assert.equal(getInventoryItem(inventory, 3), second);
});

test('equipItemFromInventory equipa no espaço compatível e valida categorias', () => {
  const plate = ITEMS_BY_ID.platemail;
  const inventory = setInventoryItem(createInventory(), 2, plate);

  const equipped = equipItemFromInventory(inventory, 2);
  assert.equal(equipped.changed, true);
  assert.equal(equipped.reason, EQUIP_RESULT.EQUIPPED);
  assert.equal(equipped.slotId, 'armor');
  assert.equal(equipped.item, plate);
  assert.equal(equipped.previousItem, null);
  assert.equal(getEquipmentItem(equipped.inventory, 'armor'), plate);
  assert.equal(getInventoryItem(equipped.inventory, 2), null);
  assert.equal(getEquipmentItem(inventory, 'armor'), null, 'estado original preservado');
  assert.equal(getInventoryItem(inventory, 2), plate);

  assert.equal(canEquipItem(ITEMS_BY_ID.leather_cap, 'helmet'), true);
  assert.equal(canEquipItem(ITEMS_BY_ID.leather_cap, 'armor'), false);
  assert.equal(canEquipItem(null, 'helmet'), false);
  assert.equal(canEquipItem(ITEMS_BY_ID.leather_cap, 'sword'), false);

  const incompatible = equipItemFromInventory(inventory, 2, 'helmet');
  assert.equal(incompatible.changed, false);
  assert.equal(incompatible.reason, EQUIP_RESULT.INCOMPATIBLE);
  assert.equal(incompatible.inventory, inventory);

  const empty = equipItemFromInventory(inventory, 0);
  assert.equal(empty.changed, false);
  assert.equal(empty.reason, EQUIP_RESULT.EMPTY);
  assert.equal(empty.inventory, inventory);

  assert.throws(() => equipItemFromInventory(inventory, 20), RangeError);
  assert.throws(() => equipItemFromInventory(inventory, -1), RangeError);
  assert.throws(() => equipItemFromInventory(inventory, 2, 'anel'), RangeError);
});

test('equipar com espaço ocupado troca e acessórios alternam entre os dois espaços', () => {
  let inventory = setInventoryItem(createInventory(), 0, ITEMS_BY_ID.platemail);
  inventory = equipItemFromInventory(inventory, 0).inventory;
  inventory = setInventoryItem(inventory, 5, ITEMS_BY_ID.chainmail_alt);

  const swapped = equipItemFromInventory(inventory, 5);
  assert.equal(swapped.changed, true);
  assert.equal(swapped.reason, EQUIP_RESULT.SWAPPED);
  assert.equal(swapped.slotId, 'armor');
  assert.equal(swapped.item, ITEMS_BY_ID.chainmail_alt);
  assert.equal(swapped.previousItem, ITEMS_BY_ID.platemail);
  assert.equal(getEquipmentItem(swapped.inventory, 'armor'), ITEMS_BY_ID.chainmail_alt);
  assert.equal(getInventoryItem(swapped.inventory, 5), ITEMS_BY_ID.platemail, 'item antigo volta à mochila');

  let rings = setInventoryItem(createInventory(), 0, ITEMS_BY_ID.copper_ring);
  rings = setInventoryItem(rings, 1, ITEMS_BY_ID.gold_ring);
  rings = setInventoryItem(rings, 2, ITEMS_BY_ID.silver_ring);
  const first = equipItemFromInventory(rings, 0);
  assert.equal(first.slotId, 'accessory1');
  const second = equipItemFromInventory(first.inventory, 1);
  assert.equal(second.slotId, 'accessory2');
  const third = equipItemFromInventory(second.inventory, 2);
  assert.equal(third.slotId, 'accessory1');
  assert.equal(third.reason, EQUIP_RESULT.SWAPPED);
  assert.equal(getEquipmentItem(third.inventory, 'accessory1'), ITEMS_BY_ID.silver_ring);
  assert.equal(getEquipmentItem(third.inventory, 'accessory2'), ITEMS_BY_ID.gold_ring);
  assert.equal(getInventoryItem(third.inventory, 2), ITEMS_BY_ID.copper_ring);

  const explicit = equipItemFromInventory(
    setInventoryItem(createInventory(), 0, ITEMS_BY_ID.iron_ring),
    0,
    'accessory2',
  );
  assert.equal(explicit.slotId, 'accessory2');
  assert.equal(getEquipmentItem(explicit.inventory, 'accessory2'), ITEMS_BY_ID.iron_ring);
});

test('unequipSlot guarda no primeiro espaço livre e impede quando a mochila está cheia', () => {
  let inventory = setInventoryItem(createInventory(), 0, ITEMS_BY_ID.platemail);
  inventory = equipItemFromInventory(inventory, 0).inventory;

  const emptySlot = unequipSlot(inventory, 'helmet');
  assert.equal(emptySlot.changed, false);
  assert.equal(emptySlot.reason, UNEQUIP_RESULT.EMPTY);
  assert.equal(emptySlot.inventory, inventory);

  const stored = unequipSlot(inventory, 'armor');
  assert.equal(stored.changed, true);
  assert.equal(stored.reason, UNEQUIP_RESULT.UNEQUIPPED);
  assert.equal(stored.index, 0);
  assert.equal(stored.item, ITEMS_BY_ID.platemail);
  assert.equal(getEquipmentItem(stored.inventory, 'armor'), null);
  assert.equal(getInventoryItem(stored.inventory, 0), ITEMS_BY_ID.platemail);
  assert.equal(getEquipmentItem(inventory, 'armor'), ITEMS_BY_ID.platemail, 'original preservado');

  let full = createInventory();
  for (let index = 0; index < INVENTORY_CONFIG.capacity; index += 1) {
    full = setInventoryItem(full, index, { id: `item-${index}`, category: 'accessory' });
  }
  full = setEquipmentItem(full, 'helmet', ITEMS_BY_ID.leather_cap);
  const blocked = unequipSlot(full, 'helmet');
  assert.equal(blocked.changed, false);
  assert.equal(blocked.reason, UNEQUIP_RESULT.FULL);
  assert.equal(blocked.inventory, full);
  assert.equal(getEquipmentItem(blocked.inventory, 'helmet'), ITEMS_BY_ID.leather_cap);
  assert.throws(() => unequipSlot(full, 'anel'), RangeError);
});

test('computeEquipmentBonuses soma apenas itens equipados e ignora valores inválidos', () => {
  let inventory = createInventory();
  inventory = setEquipmentItem(inventory, 'armor', ITEMS_BY_ID.platemail);
  inventory = setEquipmentItem(inventory, 'helmet', ITEMS_BY_ID.horned_helmet);
  inventory = setEquipmentItem(inventory, 'accessory1', ITEMS_BY_ID.gold_ring);
  inventory = setInventoryItem(inventory, 0, ITEMS_BY_ID.tower_shield);

  const bonuses = computeEquipmentBonuses(inventory);
  assert.deepEqual(bonuses, {
    maxHp: 0,
    atk: 0,
    def: 88,
    eva: 0,
    acc: 4,
    crit: 0,
    int: 0,
    mdef: 48,
  });
  assert.equal(Object.isFrozen(bonuses), true);
  const emptyBonuses = {
    maxHp: 0,
    atk: 0,
    def: 0,
    eva: 0,
    acc: 0,
    crit: 0,
    int: 0,
    mdef: 0,
  };
  assert.deepEqual(computeEquipmentBonuses(createInventory()), emptyBonuses);

  const withoutBonuses = setEquipmentItem(createInventory(), 'helmet', { id: 'x' });
  assert.deepEqual(computeEquipmentBonuses(withoutBonuses), emptyBonuses);

  const partial = setEquipmentItem(createInventory(), 'helmet', {
    id: 'y',
    bonuses: { atk: 2, def: Number.NaN, eva: 3, acc: 4, crit: Number.NaN },
  });
  assert.deepEqual(computeEquipmentBonuses(partial), {
    maxHp: 0,
    atk: 2,
    def: 0,
    eva: 3,
    acc: 4,
    crit: 0,
    int: 0,
    mdef: 0,
  });

  // Bônus futuros de PV máximo (maxHp ou alias hp), INT e MDEF entram na soma.
  const future = setEquipmentItem(createInventory(), 'helmet', {
    id: 'future',
    bonuses: { maxHp: 15, hp: 5, int: 3, mdef: 4 },
  });
  assert.deepEqual(computeEquipmentBonuses(future), {
    maxHp: 20,
    atk: 0,
    def: 0,
    eva: 0,
    acc: 0,
    crit: 0,
    int: 3,
    mdef: 4,
  });
});

test('bônus de ACC/CRIT de itens equipados são somados, removidos ao desequipar e não duplicam', () => {
  const relic = {
    id: 'relic_of_precision',
    name: 'Relíquia da precisão',
    category: 'accessory',
    bonuses: { acc: 10, crit: 5 },
  };
  let inventory = setInventoryItem(createInventory(), 0, relic);
  const base = createStats({
    ...HERO_COMBAT_STATS,
    hp: 30, // PV atuais devem ser preservados
  });

  const equipped = equipItemFromInventory(inventory, 0);
  assert.equal(equipped.changed, true);
  assert.equal(equipped.slotId, 'accessory1');
  const equippedBonuses = computeEquipmentBonuses(equipped.inventory);
  assert.deepEqual(equippedBonuses, {
    maxHp: 0,
    atk: 0,
    def: 0,
    eva: 0,
    acc: 10,
    crit: 5,
    int: 0,
    mdef: 0,
  });

  const withRelic = withStatBonuses(base, equippedBonuses);
  assert.equal(withRelic.hp, 30, 'PV atuais preservados');
  assert.equal(withRelic.maxHp, 50);
  assert.equal(withRelic.acc, 25, '15 base + 10 do item');
  assert.equal(withRelic.crit, 10, '5 base + 5 do item');

  // Recalcular novamente a partir da base não acumula os bônus.
  const recomputed = withStatBonuses(
    createStats({ ...HERO_COMBAT_STATS, hp: withRelic.hp }),
    computeEquipmentBonuses(equipped.inventory),
  );
  assert.equal(recomputed.acc, 25);
  assert.equal(recomputed.crit, 10);
  assert.equal(recomputed.hp, 30);

  const stored = unequipSlot(equipped.inventory, 'accessory1');
  assert.equal(stored.changed, true);
  const withoutBonuses = computeEquipmentBonuses(stored.inventory);
  assert.deepEqual(withoutBonuses, {
    maxHp: 0,
    atk: 0,
    def: 0,
    eva: 0,
    acc: 0,
    crit: 0,
    int: 0,
    mdef: 0,
  });
  const withoutRelic = withStatBonuses(base, withoutBonuses);
  assert.equal(withoutRelic.acc, 15, 'bônus removido ao desequipar');
  assert.equal(withoutRelic.crit, 5);
  assert.equal(withoutRelic.hp, 30);

  // Reequipar a partir da mochila volta a somar uma única vez.
  const storedIndex = stored.index;
  const reequipped = equipItemFromInventory(stored.inventory, storedIndex);
  assert.equal(reequipped.changed, true);
  const again = withStatBonuses(base, computeEquipmentBonuses(reequipped.inventory));
  assert.equal(again.acc, 25);
  assert.equal(again.crit, 10);

  // Atributos existentes continuam funcionando junto com ACC/CRIT.
  const fullInventory = setEquipmentItem(reequipped.inventory, 'armor', ITEMS_BY_ID.platemail);
  const mixed = withStatBonuses(
    createStats({ ...HERO_COMBAT_STATS, hp: 30 }),
    computeEquipmentBonuses(fullInventory),
  );
  assert.deepEqual(mixed, {
    maxHp: 50,
    hp: 30,
    atk: 15,
    def: 83,
    eva: 3,
    acc: 25,
    crit: 10,
    int: 5,
    mdef: 39,
  });

  // Limites configuráveis também valem para bônus de itens.
  const overload = setEquipmentItem(createInventory(), 'accessory1', {
    id: 'overload',
    category: 'accessory',
    bonuses: { acc: 200, crit: 200 },
  });
  const overloaded = withStatBonuses(base, computeEquipmentBonuses(overload));
  assert.equal(overloaded.acc, 100);
  assert.equal(overloaded.crit, 50);

  // `inventory` original permanece vazio.
  assert.equal(inventory.slots[0], relic);
  assert.equal(equipped.inventory.equipment.accessory1, relic);
});
