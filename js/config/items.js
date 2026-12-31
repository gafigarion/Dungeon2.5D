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
 * Cria um objeto imutável com os bônus dos equipamentos.
 *
 * @param {Object} [attributes={}] Atributos concedidos pelo equipamento.
 * @param {number} [attributes.hp=0] Bônus de vida máxima.
 * @param {number} [attributes.atk=0] Bônus de ataque.
 * @param {number} [attributes.def=0] Bônus de defesa física.
 * @param {number} [attributes.acc=0] Bônus de precisão.
 * @param {number} [attributes.eva=0] Bônus de evasão.
 * @param {number} [attributes.crit=0] Bônus de crítico.
 * @param {number} [attributes.int=0] Bônus de inteligência.
 * @param {number} [attributes.mdef=0] Bônus de defesa mágica.
 */
function bonuses(attributes = {}) {
  return Object.freeze({
    hp: attributes.hp ?? 0,
    atk: attributes.atk ?? 0,
    def: attributes.def ?? 0,
    acc: attributes.acc ?? 0,
    eva: attributes.eva ?? 0,
    crit: attributes.crit ?? 0,
    int: attributes.int ?? 0,
    mdef: attributes.mdef ?? 0,
  });
}

/**
 * Cria um equipamento com seus atributos e informações.
 *
 * @param {string} id Identificador e nome do arquivo em assets/items/.
 * @param {string} name Nome exibido em português.
 * @param {string} category Categoria aceita por um espaço de equipamento.
 * @param {Object} [attributes={}] Bônus concedidos pelo equipamento.
 * @returns {Readonly<object>}
 */
function item(id, name, category, attributes = {}) {
  return Object.freeze({
    id,
    name,
    category,
    icon: `assets/items/${id}.png`,
    bonuses: bonuses(attributes),
  });
}

/** Catálogo completo, na ordem do pacote original. */
export const ITEMS = Object.freeze([
  // --- Set inicial -----------------------------------------------------------
  item("cloth_hood", "Capuz de pano", "helmet", {
    def: 1,
    mdef: 1,
  }),
  item("tattered_shirt", "Camisa esfarrapada", "armor", {
    def: 1,
    mdef: 1,
  }),
  item("cloth_pants", "Calças de pano", "legs", {
    def: 1,
    mdef: 1,
  }),
  item("cloth_shoes", "Sapatos", "boots", {
    def: 1,
    eva: 1,
  }),
  item("cloth_gloves", "Luvas de pano", "gloves", {
    def: 1,
    eva: 1,
  }),
  item("wooden_buckler", "Broquel de madeira", "shield", {
    def: 2,
  }),
  item("cloth_robe", "Manto de pano", "armor", {
    def: 2,
    mdef: 2,
  }),

  // --- Set nivel bronze -----------------------------------------------------------
  item("leather_cap", "Capacete de couro", "helmet", {
    def: 2,
    mdef: 2,
  }),
  item("leather_pants", "Calças de couro", "legs", {
    def: 2,
    mdef: 2,
  }),
  item("leather_boots", "Botas de couro", "boots", {
    def: 2,
    eva: 1,
  }),
  item("leather_jacket", "Armadura de couro", "armor", {
    def: 3,
    mdef: 1,
  }),
  item("leather_jacket_alt", "Couraça de couro", "armor", {
    def: 1,
    mdef: 3,
  }),
  item("leather_gloves", "Luvas de couro", "gloves", {
    def: 2,
    eva: 2,
  }),
  item("leather_bracers", "Braçadeiras de couro", "gloves", {
    def: 2,
    eva: 2,
    crit: 1,
  }),
  item("wood_kite_shield", "Escudo de madeira", "shield", {
    def: 8,
    eva: -1,
  }),

  // --- Set nivel ferro -----------------------------------------------------------
  item("studded_helmet", "Elmo tachado", "helmet", {
    def: 3,
    mdef: 3,
  }),
  item("studded_jacket", "Couro tachado", "armor", {
    def: 4,
    mdef: 2,
  }),
  item("studded_jacket_alt", "Couraça tachada", "armor", {
    def: 2,
    mdef: 4,
  }),
  item("studded_pants", "Calças tachadas", "legs", {
    def: 3,
    mdef: 3,
  }),
  item("studded_boots", "Botas tachadas", "boots", {
    def: 3,
    eva: 2,
  }),
  item("studded_gloves", "Luvas tachadas", "gloves", {
    def: 3,
    eva: 3,
  }),
  item("wood_kite_shield_alt", "Escudo de madeira reforçado", "shield", {
    def: 16,
    eva: -2,
  }),

  // --- Set nivel aço -----------------------------------------------------------

  item("chainmail_coif", "Coifa de malha", "helmet", {
    def: 3,
    mdef: 2,
  }),
  item("chainmail_jacket", "Camisa de malha", "armor", {
    def: 8,
    mdef: 3,
  }),
  item("chainmail_alt", "Cota de malha", "armor", {
    def: 3,
    mdef: 8,
  }),
  item("chainmail_pants", "Calças de malha", "legs", {
    def: 4,
    mdef: 4,
  }),
  item("chainmail_boots", "Botas de malha", "boots", {
    def: 4,
    eva: 3,
  }),
  item("chainmail_gloves", "Luvas de malha", "gloves", {
    def: 4,
    eva: 4,
  }),
  item("iron_buckler", "Broquel de ferro", "shield", {
    def: 24,
    eva: -3,
  }),

  // --- Set nivel prata -----------------------------------------------------------

  item("horned_helmet", "Elmo com chifres", "helmet", {
    def: 14,
    mdef: 10,
  }),
  item("quilted_armor", "Armadura acolchoada", "armor", {
    def: 38,
    mdef: 16,
  }),
  item("iron_bracers", "Braçadeiras de ferro", "gloves", {
    def: 14,
    eva: 5,
  }),
  item("kite_shield", "Escudo heráldico", "shield", {
    def: 48,
    eva: -3,
  }),

  // --- Set nivel mithril -----------------------------------------------------------

  item("platemail_helmet", "Elmo de placas", "helmet", {
    def: 20,
    mdef: 14,
  }),
  item("breastplate", "Peitoral", "armor", {
    def: 52,
    mdef: 24,
  }),
  item("gauntlets", "Manoplas de aço", "gloves", {
    def: 20,
    eva: 6,
  }),
  // --- Set nivel ouro -----------------------------------------------------------
  item("close_helmet", "Elmo fechado", "helmet", {
    def: 26,
    mdef: 20,
  }),
  item("greaves", "Grevas", "legs", {
    def: 13,
    mdef: 13,
  }),
  item("tower_shield", "Escudo torre", "shield", {
    def: 60,
    eva: -5,
  }),

  // --- Set nivel platina -----------------------------------------------------------

  item("platemail", "Armadura de placas", "armor", {
    def: 70,
    mdef: 34,
  }),
  item("platemail_pants", "Calças de placas", "legs", {
    def: 35,
    mdef: 35,
  }),

  // --- Capa (1) ------------------------------------------------------------
  item("cloak", "Capa azul", "cape", {
    eva: 10,
  }),

  // --- Acessórios: anéis e amuletos (8) -----------------------------------
  item("copper_ring", "Anel de cobre", "accessory", {
    def: 1,
    mdef: 1,
    acc: 1,
  }),
  item("iron_ring", "Anel de ferro", "accessory", {
    def: 2,
    mdef: 2,
    acc: 2,
  }),
  item("silver_ring", "Anel de prata", "accessory", {
    def: 3,
    mdef: 3,
    acc: 3,
  }),
  item("gold_ring", "Anel de ouro", "accessory", {
    def: 4,
    mdef: 4,
    acc: 4,
  }),

  item("tile046", "Amuleto de presa", "accessory", {
    def: 1,
    mdef: 1,
    acc: 1,
  }),
  item("tile047", "Amuleto de rubi", "accessory", {
    def: 2,
    mdef: 2,
    acc: 2,
  }),
  item("tile048", "Amuleto de esmeralda", "accessory", {
    def: 3,
    mdef: 3,
    acc: 3,
  }),
  item("tile049", "Amuleto de safira", "accessory", {
    def: 4,
    mdef: 4,
    acc: 4,
  }),

  // --- Armas (10) ----------------------------------------------------------
  // Todas usam a categoria 'sword' (único espaço de arma, id 'sword').
  item("wooden_club", "Clava de madeira", "sword", {
    atk: 5,
    acc: -3,
    crit: 2,
  }),
  item("nature_staff", "Cajado da natureza", "sword", {
    atk: 3,
    mdef: 10,
    int: 5,
  }),
  item("stone_mace", "Maça de pedra", "sword", {
    atk: 4,
    acc: -1,
    crit: 1,
  }),
  item("crystal_lance", "Lança de cristal", "sword", {
    atk: 14,
    acc: 1,
  }),
  item("silver_sword", "Espada de prata", "sword", {
    atk: 28,
  }),
  item("crimson_sword", "Espada carmesim", "sword", {
    atk: 42,
  }),
  item("lightning_blade", "Lâmina de relâmpago", "sword", {
    atk: 56,
    acc: 2,
    crit: 1,
  }),
  item("twilight_sword", "Espada crepuscular", "sword", {
    atk: 68,
    acc: 1,
  }),
  item("solar_sword", "Espada solar", "sword", {
    atk: 80,
    acc: 3,
    crit: 3,
  }),
  item("arcane_sword", "Espada arcana", "sword", {
    atk: 70,
    mdef: 20,
    int: 12,
  }),
]);

/** Índice por identificador, congelado, para consultas O(1). */
export const ITEMS_BY_ID = Object.freeze(
  Object.fromEntries(ITEMS.map((entry) => [entry.id, entry])),
);

/** Equipamento inicial simples (leve) para o herói começar com bônus pequenos. */
export const STARTER_EQUIPMENT = Object.freeze({
  armor: "tattered_shirt",
  boots: "cloth_shoes",
  sword: "wooden_club",
  helmet: "cloth_hood",
  gloves: "cloth_gloves",
  shield: "wooden_buckler",
});

/**
 * Itens na mochila inicial: armaduras variadas (leve, média e pesada) e as
 * demais 9 armas do catálogo, deixando dois espaços livres para trocas.
 */
export const STARTER_BACKPACK = Object.freeze([]);
