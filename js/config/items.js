/**
 * Catálogo de itens do inventário: 50 peças de armadura do pacote "Idylwild's
 * Armory" e 10 armas do pacote "Weapons" (ícones 32×32).
 *
 * Fonte única de identificadores, nomes, categorias, ícones e bônus de
 * atributos. Cada item é um objeto congelado e opaco para o modelo de
 * inventário; as regras de equipar/desequipar e a soma de bônus vivem em
 * `js/systems/inventory.js`.
 *
 * Os bônus seguem a aparência de cada peça:
 * - armaduras pesadas (malha, placas, escudos grandes) somam DEF e penalizam EVA;
 * - roupas leves e capas somam EVA;
 * - peças de placas, manoplas e chifres podem somar ATK;
 * - anéis e amuletos distribuem bônus pequenos entre ATK, DEF e EVA;
 * - armas seguem a potência aparente: clava e cajado são leves; maça, lança e
 *   espadas variam entre equilíbrio, agilidade e dano puro (lâmina relâmpago
 *   soma EVA, armas pesadas como a espada crepuscular penalizam EVA; a espada
 *   arcana é a mais forte do catálogo).
 *
 * Os valores de `eva` são pontos percentuais (podem ser negativos; o total é
 * limitado entre 0 e 100 por `withStatBonuses` em `js/systems/stats.js`).
 */

/**
 * Cria bônus congelados com os três atributos sempre presentes.
 *
 * @param {number} [atk=0]
 * @param {number} [def=0]
 * @param {number} [eva=0]
 * @returns {Readonly<{atk: number, def: number, eva: number}>}
 */
function bonuses(atk = 0, def = 0, eva = 0) {
  return Object.freeze({ atk, def, eva });
}

/**
 * @param {string} id Identificador e nome do arquivo em `assets/items/`.
 * @param {string} name Nome exibido em português.
 * @param {string} category Categoria aceita por um espaço de equipamento.
 * @param {[number, number, number]} values [atk, def, eva].
 * @returns {Readonly<object>}
 */
function item(id, name, category, [atk, def, eva]) {
  return Object.freeze({
    id,
    name,
    category,
    icon: `assets/items/${id}.png`,
    bonuses: bonuses(atk, def, eva),
  });
}

/** Catálogo completo, na ordem do pacote original. */
export const ITEMS = Object.freeze([
  // --- Elmos (7) -----------------------------------------------------------
  item('cloth_hood', 'Capuz de pano', 'helmet', [0, 0, 2]),
  item('leather_cap', 'Capacete de couro', 'helmet', [0, 1, 1]),
  item('chainmail_coif', 'Coifa de malha', 'helmet', [0, 2, -1]),
  item('studded_helmet', 'Elmo tachado', 'helmet', [0, 2, 0]),
  item('horned_helmet', 'Elmo com chifres', 'helmet', [1, 2, -1]),
  item('close_helmet', 'Elmo fechado', 'helmet', [0, 4, -4]),
  item('platemail_helmet', 'Elmo de placas', 'helmet', [0, 3, -3]),

  // --- Armaduras (11) ------------------------------------------------------
  item('tattered_shirt', 'Camisa esfarrapada', 'armor', [0, 0, 1]),
  item('cloth_robe', 'Manto de pano', 'armor', [0, 0, 2]),
  item('quilted_armor', 'Armadura acolchoada', 'armor', [0, 1, 1]),
  item('leather_jacket', 'Armadura de couro', 'armor', [0, 1, 2]),
  item('leather_jacket_alt', 'Couraça de couro', 'armor', [0, 2, 1]),
  item('studded_jacket', 'Couro tachado', 'armor', [0, 2, 1]),
  item('studded_jacket_alt', 'Couraça tachada', 'armor', [0, 3, 0]),
  item('chainmail_jacket', 'Camisa de malha', 'armor', [0, 3, -2]),
  item('chainmail_alt', 'Cota de malha', 'armor', [0, 4, -3]),
  item('breastplate', 'Peitoral', 'armor', [0, 5, -4]),
  item('platemail', 'Armadura de placas', 'armor', [0, 6, -6]),

  // --- Calças (6) ----------------------------------------------------------
  item('cloth_pants', 'Calças de pano', 'legs', [0, 0, 2]),
  item('leather_pants', 'Calças de couro', 'legs', [0, 1, 1]),
  item('studded_pants', 'Calças tachadas', 'legs', [0, 2, 0]),
  item('chainmail_pants', 'Calças de malha', 'legs', [0, 2, -1]),
  item('greaves', 'Grevas', 'legs', [0, 3, -2]),
  item('platemail_pants', 'Calças de placas', 'legs', [0, 4, -4]),

  // --- Botas (4) -----------------------------------------------------------
  item('cloth_shoes', 'Sapatos', 'boots', [0, 0, 2]),
  item('leather_boots', 'Botas de couro', 'boots', [0, 0, 1]),
  item('studded_boots', 'Botas tachadas', 'boots', [0, 1, 1]),
  item('chainmail_boots', 'Botas de malha', 'boots', [0, 2, -1]),

  // --- Luvas e braçadeiras (7) --------------------------------------------
  item('cloth_gloves', 'Luvas de pano', 'gloves', [0, 0, 1]),
  item('leather_gloves', 'Luvas de couro', 'gloves', [0, 1, 1]),
  item('leather_bracers', 'Braçadeiras de couro', 'gloves', [0, 1, 0]),
  item('studded_gloves', 'Luvas tachadas', 'gloves', [1, 2, 0]),
  item('chainmail_gloves', 'Luvas de malha', 'gloves', [0, 2, -1]),
  item('iron_bracers', 'Braçadeiras de ferro', 'gloves', [0, 2, -1]),
  item('gauntlets', 'Manoplas de aço', 'gloves', [1, 3, -3]),

  // --- Capa (1) ------------------------------------------------------------
  item('cloak', 'Capa azul', 'cape', [0, 0, 3]),

  // --- Escudos (6) ---------------------------------------------------------
  item('wooden_buckler', 'Broquel de madeira', 'shield', [0, 1, 1]),
  item('iron_buckler', 'Broquel de ferro', 'shield', [0, 2, 0]),
  item('wood_kite_shield', 'Escudo de madeira', 'shield', [0, 2, -1]),
  item('wood_kite_shield_alt', 'Escudo de madeira reforçado', 'shield', [0, 3, -1]),
  item('kite_shield', 'Escudo heráldico', 'shield', [0, 3, -2]),
  item('tower_shield', 'Escudo torre', 'shield', [0, 5, -5]),

  // --- Acessórios: anéis e amuletos (8) -----------------------------------
  item('copper_ring', 'Anel de cobre', 'accessory', [1, 0, 1]),
  item('iron_ring', 'Anel de ferro', 'accessory', [0, 1, 0]),
  item('silver_ring', 'Anel de prata', 'accessory', [1, 0, 2]),
  item('gold_ring', 'Anel de ouro', 'accessory', [1, 1, 2]),
  item('tile046', 'Amuleto de presa', 'accessory', [2, 0, 0]),
  item('tile047', 'Amuleto de rubi', 'accessory', [1, 0, 1]),
  item('tile048', 'Amuleto de esmeralda', 'accessory', [0, 1, 2]),
  item('tile049', 'Amuleto de safira', 'accessory', [0, 2, 1]),

  // --- Armas (10) ----------------------------------------------------------
  // Todas usam a categoria 'sword' (único espaço de arma, id 'sword').
  item('wooden_club', 'Clava de madeira', 'sword', [2, 0, 0]),
  item('nature_staff', 'Cajado da natureza', 'sword', [3, 1, 1]),
  item('stone_mace', 'Maça de pedra', 'sword', [4, 0, -1]),
  item('crystal_lance', 'Lança de cristal', 'sword', [5, 0, 1]),
  item('silver_sword', 'Espada de prata', 'sword', [5, 1, 0]),
  item('crimson_sword', 'Espada carmesim', 'sword', [7, 0, -1]),
  item('lightning_blade', 'Lâmina de relâmpago', 'sword', [7, 0, 2]),
  item('twilight_sword', 'Espada crepuscular', 'sword', [9, 0, -2]),
  item('solar_sword', 'Espada solar', 'sword', [10, 0, -1]),
  item('arcane_sword', 'Espada arcana', 'sword', [12, 0, 1]),
]);

/** Índice por identificador, congelado, para consultas O(1). */
export const ITEMS_BY_ID = Object.freeze(
  Object.fromEntries(ITEMS.map((entry) => [entry.id, entry])),
);

/** Equipamento inicial simples (leve) para o herói começar com bônus pequenos. */
export const STARTER_EQUIPMENT = Object.freeze({
  armor: 'leather_jacket',
  boots: 'cloth_shoes',
  accessory1: 'copper_ring',
  sword: 'wooden_club',
});

/**
 * Itens na mochila inicial: armaduras variadas (leve, média e pesada) e as
 * demais 9 armas do catálogo, deixando dois espaços livres para trocas.
 */
export const STARTER_BACKPACK = Object.freeze([
  'cloth_hood',
  'chainmail_jacket',
  'platemail',
  'platemail_pants',
  'chainmail_boots',
  'gauntlets',
  'cloak',
  'tower_shield',
  'silver_ring',
  'nature_staff',
  'stone_mace',
  'crystal_lance',
  'silver_sword',
  'crimson_sword',
  'lightning_blade',
  'twilight_sword',
  'solar_sword',
  'arcane_sword',
]);
