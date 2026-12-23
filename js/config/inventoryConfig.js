/**
 * Dados dos espaços de equipamento e do inventário do herói.
 *
 * Fonte única para o modelo puro (`js/systems/inventory.js`), para a UI
 * (`js/ui/hud.js`) e para os testes. Os itens em si ficam em
 * `js/config/items.js`.
 */

/** Configuração da mochila (espaços iguais a linhas × colunas). */
export const INVENTORY_CONFIG = Object.freeze({
  capacity: 20,
  columns: 5,
  rows: 4,
});

/**
 * Espaços de equipamento na ordem de exibição.
 *
 * `accepts` é a categoria que um item precisa ter para ocupar o espaço (os
 * dois acessórios compartilham a categoria `accessory`; todas as armas usam a
 * categoria `sword`).
 */
export const EQUIPMENT_SLOTS = Object.freeze([
  Object.freeze({ id: 'helmet', label: 'Elmo', accepts: 'helmet' }),
  Object.freeze({ id: 'armor', label: 'Armadura', accepts: 'armor' }),
  Object.freeze({ id: 'legs', label: 'Calça', accepts: 'legs' }),
  Object.freeze({ id: 'boots', label: 'Bota', accepts: 'boots' }),
  Object.freeze({ id: 'cape', label: 'Capa', accepts: 'cape' }),
  Object.freeze({ id: 'gloves', label: 'Luva', accepts: 'gloves' }),
  Object.freeze({ id: 'shield', label: 'Escudo', accepts: 'shield' }),
  Object.freeze({ id: 'sword', label: 'Arma', accepts: 'sword' }),
  Object.freeze({ id: 'accessory1', label: 'Acessório 1', accepts: 'accessory' }),
  Object.freeze({ id: 'accessory2', label: 'Acessório 2', accepts: 'accessory' }),
]);

/** Identificadores dos espaços de equipamento, na mesma ordem. */
export const EQUIPMENT_SLOT_IDS = Object.freeze(EQUIPMENT_SLOTS.map((slot) => slot.id));
