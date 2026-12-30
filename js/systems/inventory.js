/**
 * Modelo puro do inventário e dos equipamentos do herói.
 *
 * O estado é imutável: cada alteração devolve um novo objeto congelado, sem
 * tocar no anterior. As regras de equipar/desequipar, a soma de bônus dos itens
 * e o inventário inicial também são puras. Nenhuma função aqui conhece Phaser,
 * DOM ou cenas.
 */

import {
  EQUIPMENT_SLOTS,
  EQUIPMENT_SLOT_IDS,
  INVENTORY_CONFIG,
} from '../config/inventoryConfig.js';
import {
  ITEMS_BY_ID,
  STARTER_BACKPACK,
  STARTER_EQUIPMENT,
} from '../config/items.js';

const EQUIPMENT_SLOT_IDS_SET = new Set(EQUIPMENT_SLOT_IDS);

/** Resultados possíveis de `equipItemFromInventory`. */
export const EQUIP_RESULT = Object.freeze({
  EQUIPPED: 'equipped',
  SWAPPED: 'swapped',
  EMPTY: 'empty',
  INCOMPATIBLE: 'incompatible',
});

/** Resultados possíveis de `unequipSlot`. */
export const UNEQUIP_RESULT = Object.freeze({
  UNEQUIPPED: 'unequipped',
  EMPTY: 'empty',
  FULL: 'full',
});

/**
 * @param {string} slotId
 * @returns {boolean} true se o identificador corresponde a um espaço de equipamento.
 */
export function isEquipmentSlotId(slotId) {
  return EQUIPMENT_SLOT_IDS_SET.has(slotId);
}

/**
 * @param {number} index Índice base 0 na mochila.
 * @returns {boolean} true se o índice está dentro da capacidade.
 */
export function isValidInventoryIndex(index) {
  return (
    Number.isInteger(index) &&
    index >= 0 &&
    index < INVENTORY_CONFIG.capacity
  );
}

/**
 * @param {string} slotId
 * @returns {{id: string, label: string, accepts: string} | null}
 */
export function getEquipmentSlot(slotId) {
  return EQUIPMENT_SLOTS.find((slot) => slot.id === slotId) ?? null;
}

/**
 * Cria o estado inicial vazio: 10 espaços de equipamento e 20 espaços de mochila.
 *
 * @returns {Readonly<{equipment: Readonly<Record<string, object | null>>, slots: ReadonlyArray<object | null>}>}
 */
export function createInventory() {
  const equipment = {};
  for (const slot of EQUIPMENT_SLOTS) equipment[slot.id] = null;
  return Object.freeze({
    equipment: Object.freeze(equipment),
    slots: Object.freeze(Array.from({ length: INVENTORY_CONFIG.capacity }, () => null)),
  });
}

/**
 * @param {object} inventory
 * @returns {void}
 * @throws {TypeError} Quando o estado não tem o formato esperado.
 */
function assertInventory(inventory) {
  if (
    !inventory ||
    typeof inventory !== 'object' ||
    !inventory.equipment ||
    typeof inventory.equipment !== 'object' ||
    !Array.isArray(inventory.slots) ||
    inventory.slots.length !== INVENTORY_CONFIG.capacity
  ) {
    throw new TypeError('Inventário inválido.');
  }
}

/**
 * @param {unknown} item
 * @returns {object | null}
 * @throws {TypeError} Quando o item não é nulo nem um objeto.
 */
function normalizeItem(item) {
  if (item === null || item === undefined) return null;
  if (typeof item !== 'object') {
    throw new TypeError('Item de inventário inválido.');
  }
  return item;
}

/**
 * @param {object} inventory
 * @param {string} slotId
 * @returns {object | null}
 */
export function getEquipmentItem(inventory, slotId) {
  assertInventory(inventory);
  return inventory.equipment[slotId] ?? null;
}

/**
 * @param {object} inventory
 * @param {number} index
 * @returns {object | null}
 */
export function getInventoryItem(inventory, index) {
  assertInventory(inventory);
  if (!isValidInventoryIndex(index)) {
    throw new RangeError('Índice de inventário fora da capacidade.');
  }
  return inventory.slots[index] ?? null;
}

/**
 * Devolve um novo estado com o item (ou null) no espaço de equipamento.
 *
 * @param {object} inventory Estado atual.
 * @param {string} slotId Identificador do espaço de equipamento.
 * @param {object | null} item Item a guardar, ou null para esvaziar.
 * @returns {Readonly<object>} Novo estado congelado.
 */
export function setEquipmentItem(inventory, slotId, item = null) {
  assertInventory(inventory);
  if (!isEquipmentSlotId(slotId)) {
    throw new RangeError(`Espaço de equipamento desconhecido: "${slotId}".`);
  }
  const normalized = normalizeItem(item);
  return Object.freeze({
    equipment: Object.freeze({ ...inventory.equipment, [slotId]: normalized }),
    slots: inventory.slots,
  });
}

/**
 * Devolve um novo estado com o item (ou null) no espaço da mochila.
 *
 * @param {object} inventory Estado atual.
 * @param {number} index Índice base 0 na mochila.
 * @param {object | null} item Item a guardar, ou null para esvaziar.
 * @returns {Readonly<object>} Novo estado congelado.
 */
export function setInventoryItem(inventory, index, item = null) {
  assertInventory(inventory);
  if (!isValidInventoryIndex(index)) {
    throw new RangeError('Índice de inventário fora da capacidade.');
  }
  const normalized = normalizeItem(item);
  return Object.freeze({
    equipment: inventory.equipment,
    slots: Object.freeze(inventory.slots.map((current, i) => (i === index ? normalized : current))),
  });
}

/**
 * @param {object} inventory
 * @returns {number} Primeiro índice vazio da mochila ou -1 quando cheia.
 */
export function findFirstEmptyInventorySlot(inventory) {
  assertInventory(inventory);
  return inventory.slots.findIndex((slot) => slot === null || slot === undefined);
}

/**
 * @param {object} inventory
 * @returns {number} Quantidade de espaços ocupados na mochila.
 */
export function countInventoryItems(inventory) {
  assertInventory(inventory);
  return inventory.slots.reduce((total, slot) => total + (slot ? 1 : 0), 0);
}

/**
 * @param {object} inventory
 * @returns {number} Quantidade de espaços de equipamento ocupados.
 */
export function countEquippedItems(inventory) {
  assertInventory(inventory);
  return EQUIPMENT_SLOT_IDS.reduce(
    (total, slotId) => total + (inventory.equipment[slotId] ? 1 : 0),
    0,
  );
}

/**
 * Verifica se um item pode ocupar um espaço de equipamento pela categoria.
 *
 * @param {object | null} item
 * @param {string} slotId
 * @returns {boolean}
 */
export function canEquipItem(item, slotId) {
  if (!item || !isEquipmentSlotId(slotId)) return false;
  const slot = getEquipmentSlot(slotId);
  return Boolean(slot) && item.category === slot.accepts;
}

/**
 * Equipa um item da mochila em um espaço compatível.
 *
 * Sem `slotId`, escolhe o primeiro espaço compatível vazio; se todos os
 * compatíveis estiverem ocupados (ex.: dois acessórios), troca com o primeiro.
 * O item que estava equipado volta para o espaço de origem na mochila.
 *
 * @param {object} inventory Estado atual.
 * @param {number} index Índice base 0 na mochila.
 * @param {string | null} [slotId] Espaço de destino explícito (opcional).
 * @returns {{
 *   inventory: object,
 *   changed: boolean,
 *   reason: string,
 *   slotId: string | null,
 *   item: object | null,
 *   previousItem: object | null,
 * }}
 * @throws {RangeError} Quando o índice ou o espaço são inválidos.
 */
export function equipItemFromInventory(inventory, index, slotId = null) {
  assertInventory(inventory);
  if (!isValidInventoryIndex(index)) {
    throw new RangeError('Índice de inventário fora da capacidade.');
  }
  const item = inventory.slots[index] ?? null;
  if (!item) {
    return {
      inventory,
      changed: false,
      reason: EQUIP_RESULT.EMPTY,
      slotId: null,
      item: null,
      previousItem: null,
    };
  }

  let targetSlotId = null;
  if (slotId !== null) {
    if (!isEquipmentSlotId(slotId)) {
      throw new RangeError(`Espaço de equipamento desconhecido: "${slotId}".`);
    }
    if (!canEquipItem(item, slotId)) {
      return {
        inventory,
        changed: false,
        reason: EQUIP_RESULT.INCOMPATIBLE,
        slotId,
        item,
        previousItem: null,
      };
    }
    targetSlotId = slotId;
  } else {
    const compatible = EQUIPMENT_SLOTS.filter((slot) => slot.accepts === item.category);
    if (compatible.length === 0) {
      return {
        inventory,
        changed: false,
        reason: EQUIP_RESULT.INCOMPATIBLE,
        slotId: null,
        item,
        previousItem: null,
      };
    }
    const emptySlot = compatible.find((slot) => !inventory.equipment[slot.id]);
    targetSlotId = (emptySlot ?? compatible[0]).id;
  }

  const replacedItem = inventory.equipment[targetSlotId] ?? null;
  const next = Object.freeze({
    equipment: Object.freeze({ ...inventory.equipment, [targetSlotId]: item }),
    slots: Object.freeze(
      inventory.slots.map((current, i) => (i === index ? replacedItem : current)),
    ),
  });
  return {
    inventory: next,
    changed: true,
    reason: replacedItem ? EQUIP_RESULT.SWAPPED : EQUIP_RESULT.EQUIPPED,
    slotId: targetSlotId,
    item,
    previousItem: replacedItem,
  };
}

/**
 * Guarda o item equipado em um espaço no primeiro lugar vazio da mochila.
 *
 * @param {object} inventory Estado atual.
 * @param {string} slotId Espaço de equipamento.
 * @returns {{
 *   inventory: object,
 *   changed: boolean,
 *   reason: string,
 *   slotId: string,
 *   item: object | null,
 *   index: number,
 * }}
 * @throws {RangeError} Quando o espaço de equipamento não existe.
 */
export function unequipSlot(inventory, slotId) {
  assertInventory(inventory);
  if (!isEquipmentSlotId(slotId)) {
    throw new RangeError(`Espaço de equipamento desconhecido: "${slotId}".`);
  }
  const item = inventory.equipment[slotId] ?? null;
  if (!item) {
    return {
      inventory,
      changed: false,
      reason: UNEQUIP_RESULT.EMPTY,
      slotId,
      item: null,
      index: -1,
    };
  }
  const index = findFirstEmptyInventorySlot(inventory);
  if (index < 0) {
    return {
      inventory,
      changed: false,
      reason: UNEQUIP_RESULT.FULL,
      slotId,
      item,
      index,
    };
  }
  const next = Object.freeze({
    equipment: Object.freeze({ ...inventory.equipment, [slotId]: null }),
    slots: Object.freeze(inventory.slots.map((current, i) => (i === index ? item : current))),
  });
  return {
    inventory: next,
    changed: true,
    reason: UNEQUIP_RESULT.UNEQUIPPED,
    slotId,
    item,
    index,
  };
}

/**
 * Soma os bônus de todos os itens equipados. Itens sem `bonuses` contam como
 * zero; campos ausentes ou não finitos também são ignorados. Os campos `acc`,
 * `crit`, `maxHp` (com alias `hp`), `int` e `mdef` são opcionais no catálogo e
 * entram na soma quando presentes; o catálogo atual não usa os três últimos,
 * mas o modelo já os preserva para itens futuros.
 *
 * @param {object} inventory
 * @returns {Readonly<{
 *   maxHp: number,
 *   atk: number,
 *   def: number,
 *   eva: number,
 *   acc: number,
 *   crit: number,
 *   int: number,
 *   mdef: number,
 * }>}
 */
export function computeEquipmentBonuses(inventory) {
  assertInventory(inventory);
  let maxHp = 0;
  let atk = 0;
  let def = 0;
  let eva = 0;
  let acc = 0;
  let crit = 0;
  let int = 0;
  let mdef = 0;
  for (const slotId of EQUIPMENT_SLOT_IDS) {
    const item = inventory.equipment[slotId];
    const itemBonuses = item?.bonuses;
    if (!itemBonuses || typeof itemBonuses !== 'object') continue;
    if (Number.isFinite(itemBonuses.maxHp)) maxHp += itemBonuses.maxHp;
    if (Number.isFinite(itemBonuses.hp)) maxHp += itemBonuses.hp;
    if (Number.isFinite(itemBonuses.atk)) atk += itemBonuses.atk;
    if (Number.isFinite(itemBonuses.def)) def += itemBonuses.def;
    if (Number.isFinite(itemBonuses.eva)) eva += itemBonuses.eva;
    if (Number.isFinite(itemBonuses.acc)) acc += itemBonuses.acc;
    if (Number.isFinite(itemBonuses.crit)) crit += itemBonuses.crit;
    if (Number.isFinite(itemBonuses.int)) int += itemBonuses.int;
    if (Number.isFinite(itemBonuses.mdef)) mdef += itemBonuses.mdef;
  }
  return Object.freeze({ maxHp, atk, def, eva, acc, crit, int, mdef });
}

/**
 * Monta o inventário inicial do herói a partir de `STARTER_EQUIPMENT` e
 * `STARTER_BACKPACK` (em `js/config/items.js`), validando espaços e categorias.
 *
 * @returns {Readonly<{equipment: Readonly<Record<string, object | null>>, slots: ReadonlyArray<object | null>}>}
 * @throws {Error} Quando a configuração inicial é inválida.
 */
export function createStarterInventory() {
  const equipment = {};
  for (const slot of EQUIPMENT_SLOTS) equipment[slot.id] = null;

  for (const [slotId, itemId] of Object.entries(STARTER_EQUIPMENT)) {
    const item = ITEMS_BY_ID[itemId];
    const slot = getEquipmentSlot(slotId);
    if (!slot) throw new Error(`Equipamento inicial em espaço desconhecido: "${slotId}".`);
    if (!item) throw new Error(`Item inicial desconhecido: "${itemId}".`);
    if (!canEquipItem(item, slotId)) {
      throw new Error(`Item "${itemId}" não pode ocupar o espaço "${slotId}".`);
    }
    equipment[slotId] = item;
  }

  if (STARTER_BACKPACK.length > INVENTORY_CONFIG.capacity) {
    throw new Error('Mochila inicial excede a capacidade.');
  }
  const slots = Array.from({ length: INVENTORY_CONFIG.capacity }, () => null);
  const seen = new Set();
  STARTER_BACKPACK.forEach((itemId, index) => {
    const item = ITEMS_BY_ID[itemId];
    if (!item) throw new Error(`Item inicial desconhecido: "${itemId}".`);
    if (seen.has(itemId)) throw new Error(`Item inicial duplicado: "${itemId}".`);
    seen.add(itemId);
    slots[index] = item;
  });

  return Object.freeze({
    equipment: Object.freeze(equipment),
    slots: Object.freeze(slots),
  });
}
