import test from 'node:test';
import assert from 'node:assert/strict';

import {
  HERO_LEVEL_TABLE,
  MAX_LEVEL,
  MIN_XP,
} from '../js/config/progressionConfig.js';
import {
  HERO_BASE_CRIT,
  HERO_COMBAT_STATS,
} from '../js/config/combatConfig.js';
import { ENEMY_TYPES } from '../js/config/enemyConfig.js';
import { EQUIPMENT_SLOT_IDS } from '../js/config/inventoryConfig.js';
import { ITEMS_BY_ID } from '../js/config/items.js';
import {
  createInventory,
  computeEquipmentBonuses,
  setEquipmentItem,
} from '../js/systems/inventory.js';
import {
  carryHpOnMaxHpIncrease,
  createStats,
  withStatBonuses,
} from '../js/systems/stats.js';
import {
  LEVEL_STAT_FIELDS,
  awardDefeatExperience,
  createProgression,
  getLevelEntry,
  getLevelForXp,
  getLevelStatDeltas,
  getXpProgress,
  getXpThreshold,
  getXpToNextLevel,
  grantExperience,
} from '../js/systems/progression.js';

/**
 * Monta os atributos-base do herói a partir de um registro da tabela,
 * mantendo CRIT independente (mesmo racional da cena).
 * @param {number} level
 * @returns {Readonly<object>}
 */
function baseStatsForLevel(level) {
  const entry = getLevelEntry(level);
  return createStats({
    maxHp: entry.maxHp,
    atk: entry.atk,
    def: entry.def,
    eva: entry.eva,
    acc: entry.acc,
    int: entry.int,
    mdef: entry.mdef,
    crit: HERO_BASE_CRIT,
  });
}

/**
 * Calcula os atributos finais do herói em um nível, com os equipamentos
 * iniciais, sem duplicar bônus.
 * @param {number} level
 * @returns {Readonly<object>}
 */
function equippedStatsForLevel(level) {
  return withStatBonuses(baseStatsForLevel(level), {
    atk: 3,
    def: 1,
    eva: 5,
  });
}

test('tabela oficial tem 99 níveis ordenados, completos e sem duplicatas', () => {
  assert.equal(MAX_LEVEL, 99);
  assert.equal(MIN_XP, 0);
  assert.equal(HERO_LEVEL_TABLE.length, 99);
  assert.equal(Object.isFrozen(HERO_LEVEL_TABLE), true);

  const fields = [
    'level',
    'xp',
    'maxHp',
    'atk',
    'acc',
    'def',
    'eva',
    'int',
    'mdef',
    'con',
    'wis',
    'hit',
  ];
  const levels = new Set();
  for (let index = 0; index < HERO_LEVEL_TABLE.length; index += 1) {
    const entry = HERO_LEVEL_TABLE[index];
    assert.equal(Object.isFrozen(entry), true, `nível ${index + 1} congelado`);
    assert.equal(entry.level, index + 1);
    for (const field of fields) {
      assert.ok(
        Number.isInteger(entry[field]) && entry[field] >= 0,
        `nível ${entry.level}.${field} inteiro não negativo`,
      );
    }
    assert.equal(levels.has(entry.level), false);
    levels.add(entry.level);
    if (index > 0) {
      const previous = HERO_LEVEL_TABLE[index - 1];
      assert.ok(entry.xp > previous.xp, `XP crescente no nível ${entry.level}`);
      for (const field of ['maxHp', 'atk', 'acc', 'def', 'int', 'mdef', 'con', 'wis', 'hit']) {
        assert.ok(entry[field] >= previous[field], `${field} não regride no nível ${entry.level}`);
      }
      assert.ok(entry.eva >= previous.eva, `eva não regride no nível ${entry.level}`);
    }
  }
  assert.equal(HERO_LEVEL_TABLE[0].xp, MIN_XP);
  assert.equal(HERO_LEVEL_TABLE[0].level, 1);
  assert.equal(HERO_LEVEL_TABLE[98].level, 99);

  // Sem registro para o nível 100: a consulta direta precisa falhar.
  assert.throws(() => getLevelEntry(0), RangeError);
  assert.throws(() => getLevelEntry(100), RangeError);
  assert.throws(() => getLevelEntry(1.5), RangeError);
  assert.equal(getXpToNextLevel(99), null);
});

test('valores exatos da tabela conferem nos níveis-chave e nas colunas originais', () => {
  // Ordem das colunas: xp, maxHp, atk, acc, con, int, wis, hit, def, eva, mdef.
  const expected = {
    1: [0, 50, 15, 15, 13, 5, 5, 78, 13, 3, 5],
    10: [2049, 137, 22, 22, 22, 10, 12, 80, 22, 5, 12],
    20: [25115, 234, 31, 31, 31, 14, 19, 82, 31, 7, 19],
    50: [763494, 524, 56, 56, 56, 28, 40, 89, 56, 14, 40],
    99: [9999682, 999, 99, 99, 99, 50, 75, 99, 99, 24, 75],
  };
  for (const [levelKey, values] of Object.entries(expected)) {
    const level = Number(levelKey);
    const entry = getLevelEntry(level);
    assert.equal(getXpThreshold(level), values[0], `xp nível ${level}`);
    assert.equal(entry.maxHp, values[1], `HP nível ${level}`);
    assert.equal(entry.atk, values[2], `ATK nível ${level}`);
    assert.equal(entry.acc, values[3], `ACC nível ${level}`);
    assert.equal(entry.con, values[4], `CON nível ${level}`);
    assert.equal(entry.int, values[5], `INT nível ${level}`);
    assert.equal(entry.wis, values[6], `WIS nível ${level}`);
    assert.equal(entry.hit, values[7], `HIT nível ${level}`);
    assert.equal(entry.def, values[8], `DEF nível ${level}`);
    assert.equal(entry.eva, values[9], `EVA nível ${level}`);
    assert.equal(entry.mdef, values[10], `MDEF nível ${level}`);
  }

  // Somas da tabela original (checksum) para garantir transcrição integral.
  const sums = [
    4950, 212611177, 51911, 5590, 5590, 5578, 2745, 3994, 8785, 5578, 1360, 3994,
  ];
  const columns = [
    'level',
    'xp',
    'maxHp',
    'atk',
    'acc',
    'con',
    'int',
    'wis',
    'hit',
    'def',
    'eva',
    'mdef',
  ];
  columns.forEach((column, index) => {
    const total = HERO_LEVEL_TABLE.reduce((sum, entry) => sum + entry[column], 0);
    assert.equal(total, sums[index], `soma da coluna ${column}`);
  });
});

test('HERO_COMBAT_STATS deriva do nível 1 e mantém CRIT independente', () => {
  const levelOne = getLevelEntry(1);
  assert.deepEqual(HERO_COMBAT_STATS, {
    maxHp: levelOne.maxHp,
    atk: levelOne.atk,
    def: levelOne.def,
    eva: levelOne.eva,
    acc: levelOne.acc,
    crit: 5,
    int: levelOne.int,
    mdef: levelOne.mdef,
  });
  assert.equal(HERO_COMBAT_STATS.maxHp, 50);
  assert.equal(HERO_COMBAT_STATS.def, 13);
  assert.equal(HERO_COMBAT_STATS.int, 5);
  assert.equal(HERO_COMBAT_STATS.mdef, 5);
  assert.equal(HERO_BASE_CRIT, 5);

  // CRIT não muda com o nível: só o bônus de equipamentos o altera.
  for (const level of [1, 10, 20, 50, 99]) {
    const base = baseStatsForLevel(level);
    assert.equal(base.crit, 5, `CRIT base no nível ${level}`);
    assert.equal(base.int, getLevelEntry(level).int, `INT no nível ${level}`);
    assert.equal(base.mdef, getLevelEntry(level).mdef, `MDEF no nível ${level}`);
    const withCrit = withStatBonuses(base, { crit: 7 });
    assert.equal(withCrit.crit, 12);
  }

  // A tabela não possui campo de CRIT.
  for (const entry of HERO_LEVEL_TABLE) {
    assert.equal('crit' in entry, false);
    assert.equal('CRIT' in entry, false);
  }
});

test('progressão começa em nível 1 com 0 XP e mapeia níveis e limiares', () => {
  const initial = createProgression();
  assert.deepEqual(initial, { level: 1, xp: 0 });
  assert.equal(Object.isFrozen(initial), true);

  assert.equal(getLevelForXp(0), 1);
  assert.equal(getLevelForXp(getXpThreshold(2) - 1), 1);
  assert.equal(getLevelForXp(getXpThreshold(2)), 2);
  assert.equal(getLevelForXp(getXpThreshold(10)), 10);
  assert.equal(getLevelForXp(getXpThreshold(20)), 20);
  assert.equal(getLevelForXp(getXpThreshold(50)), 50);
  assert.equal(getLevelForXp(getXpThreshold(99)), 99);
  assert.equal(getLevelForXp(getXpThreshold(99) + 5000000), 99);

  const progress = getXpProgress(initial);
  assert.equal(progress.level, 1);
  assert.equal(progress.xp, 0);
  assert.equal(progress.xpForNext, getXpThreshold(2));
  assert.equal(progress.xpInLevel, 0);
  assert.equal(progress.xpRemaining, getXpThreshold(2));
  assert.equal(progress.fraction, 0);
  assert.equal(progress.isMaxLevel, false);

  assert.equal(getXpToNextLevel(1), getXpThreshold(2));
  assert.equal(getXpToNextLevel(98), getXpThreshold(99));
  assert.equal(getXpToNextLevel(99), null);
});

test('XP insuficiente não evolui e XP excedente é preservado', () => {
  const initial = createProgression();
  const threshold = getXpThreshold(2);
  const insufficient = grantExperience(initial, threshold - 1);
  assert.equal(insufficient.level, 1);
  assert.equal(insufficient.levelsGained, 0);
  assert.equal(insufficient.xpAfter, threshold - 1);
  assert.deepEqual(insufficient.progression, { level: 1, xp: threshold - 1 });

  const exact = grantExperience(insufficient.progression, 1);
  assert.equal(exact.level, 2);
  assert.equal(exact.levelsGained, 1);
  assert.equal(exact.xpAfter, threshold);
  assert.deepEqual(exact.progression, { level: 2, xp: threshold });

  const nextThreshold = getXpThreshold(3);
  const overflow = threshold + 3;
  const partial = grantExperience(initial, overflow);
  assert.equal(partial.level, 2);
  assert.equal(partial.levelsGained, 1);
  assert.equal(partial.xpAfter, overflow, 'excedente preservado');
  assert.ok(partial.xpAfter < nextThreshold);
  assert.equal(getXpProgress(partial.progression).xpInLevel, 3);

  // Zero XP não altera o estado.
  const zero = grantExperience(partial.progression, 0);
  assert.deepEqual(zero.progression, partial.progression);
  assert.equal(zero.levelsGained, 0);

  // XP acumulada nunca diminui nem perde excedente em múltiplas chamadas.
  const total = threshold + 37;
  let state = createProgression();
  for (let i = 0; i < 37; i += 1) state = grantExperience(state, 1).progression;
  state = grantExperience(state, threshold).progression;
  const final = grantExperience(createProgression(), total);
  assert.deepEqual(state, final.progression);
});

test('uma concessão grande sobe vários níveis e preserva o excedente', () => {
  const initial = createProgression();
  const amount = getXpThreshold(10) + 5;
  const result = grantExperience(initial, amount);
  assert.equal(result.previousLevel, 1);
  assert.equal(result.level, 10);
  assert.equal(result.levelsGained, 9);
  assert.equal(result.xpBefore, 0);
  assert.equal(result.xpAfter, amount);
  assert.equal(result.xpGained, amount);
  assert.equal(getLevelForXp(amount), 10);
  assert.equal(getXpProgress(result.progression).xpInLevel, 5);

  // Salto direto do 1 ao 99 em uma única recompensa.
  const maxed = grantExperience(initial, getXpThreshold(99));
  assert.equal(maxed.level, 99);
  assert.equal(maxed.levelsGained, 98);
  assert.equal(getXpProgress(maxed.progression).isMaxLevel, true);
  const maxProgress = getXpProgress(maxed.progression);
  assert.equal(maxProgress.xpForNext, null);
  assert.equal(maxProgress.fraction, 1);
  assert.equal(maxProgress.xpRemaining, 0);

  // Continuar ganhando XP no nível 99 não cria nível 100 nem reduz a XP.
  const beyond = grantExperience(maxed.progression, 123456);
  assert.equal(beyond.level, 99);
  assert.equal(beyond.levelsGained, 0);
  assert.equal(beyond.xpAfter, getXpThreshold(99) + 123456);
  assert.equal(getLevelForXp(beyond.xpAfter), 99);
});

test('grantExperience valida estado e quantidade de XP', () => {
  const state = createProgression();
  assert.throws(() => grantExperience(state, -1), RangeError);
  assert.throws(() => grantExperience(state, Number.NaN), TypeError);
  assert.throws(() => grantExperience(state, Infinity), TypeError);
  assert.throws(() => grantExperience(state, '10'), TypeError);
  assert.throws(() => grantExperience(null, 10), TypeError);
  assert.throws(() => grantExperience({ level: 0, xp: 0 }, 1), RangeError);
  assert.throws(() => grantExperience({ level: 100, xp: 0 }, 1), RangeError);
  assert.throws(() => grantExperience({ level: 1, xp: -1 }, 1), RangeError);
  assert.throws(() => getLevelForXp(-1), RangeError);
});

test('evolução recalcula atributos-base e reaplica equipamentos sem duplicar bônus', () => {
  // Equipamento de teste: +5 ATK, +5 DEF, +1 EVA, -2 ACC, +2 CRIT, +2 MDEF.
  let inventory = createInventory();
  inventory = setEquipmentItem(inventory, 'armor', ITEMS_BY_ID.leather_jacket);
  inventory = setEquipmentItem(inventory, 'boots', ITEMS_BY_ID.cloth_shoes);
  inventory = setEquipmentItem(inventory, 'accessory1', ITEMS_BY_ID.copper_ring);
  inventory = setEquipmentItem(inventory, 'sword', ITEMS_BY_ID.wooden_club);
  const starterBonuses = computeEquipmentBonuses(inventory);
  assert.deepEqual(starterBonuses, {
    maxHp: 0,
    atk: 5,
    def: 5,
    eva: 1,
    acc: -2,
    crit: 2,
    int: 0,
    mdef: 2,
  });

  const levelOne = withStatBonuses(baseStatsForLevel(1), starterBonuses);
  assert.equal(levelOne.maxHp, 50);
  assert.equal(levelOne.atk, 20);
  assert.equal(levelOne.def, 18);
  assert.equal(levelOne.eva, 4);
  assert.equal(levelOne.acc, 13);
  assert.equal(levelOne.crit, 7);
  assert.equal(levelOne.int, 5);
  assert.equal(levelOne.mdef, 7);

  // Sobe ao nível 10 com o mesmo equipamento.
  const levelTenBase = baseStatsForLevel(10);
  const levelTen = withStatBonuses(levelTenBase, starterBonuses);
  const entryTen = getLevelEntry(10);
  assert.equal(levelTen.maxHp, entryTen.maxHp);
  assert.equal(levelTen.atk, entryTen.atk + 5);
  assert.equal(levelTen.def, entryTen.def + 5);
  assert.equal(levelTen.eva, entryTen.eva + 1);
  assert.equal(levelTen.acc, entryTen.acc - 2);
  assert.equal(levelTen.int, entryTen.int);
  assert.equal(levelTen.mdef, entryTen.mdef + 2);
  assert.equal(levelTen.crit, 7);

  // Recalcular de novo a partir da base do nível não acumula bônus.
  const recomputed = withStatBonuses(baseStatsForLevel(10), starterBonuses);
  assert.deepEqual(recomputed, levelTen);

  // Equipamentos nunca são removidos nem duplicados pela evolução.
  const starterSlots = {
    armor: 'leather_jacket',
    boots: 'cloth_shoes',
    accessory1: 'copper_ring',
    sword: 'wooden_club',
  };
  for (const slotId of EQUIPMENT_SLOT_IDS) {
    assert.equal(
      inventory.equipment[slotId]?.id ?? null,
      starterSlots[slotId] ?? null,
    );
  }
  const swapped = setEquipmentItem(inventory, 'armor', ITEMS_BY_ID.platemail);
  const swappedBonuses = computeEquipmentBonuses(swapped);
  const leveledWithNewArmor = withStatBonuses(baseStatsForLevel(10), swappedBonuses);
  assert.equal(
    leveledWithNewArmor.def,
    getLevelEntry(10).def + swappedBonuses.def,
    'novo item entra no lugar sem duplicar o antigo',
  );
});

test('HP parcial ao subir de nível recebe apenas o aumento positivo do máximo', () => {
  // Exemplo obrigatório: 30/50 → 39/59.
  const before50 = createStats({ maxHp: 50, hp: 30, atk: 15, def: 13, eva: 3 });
  const after59 = createStats({ maxHp: 59, hp: 59, atk: 16, def: 14, eva: 4 });
  assert.equal(carryHpOnMaxHpIncrease(before50, after59).hp, 39);
  assert.equal(carryHpOnMaxHpIncrease(before50, after59).maxHp, 59);

  // Com equipamento, o máximo inclui o bônus e o aumento considera o total.
  const beforeWithArmor = withStatBonuses(
    createStats({ maxHp: 50, hp: 20, atk: 15, def: 13, eva: 3 }),
    { maxHp: 10 },
  );
  const afterWithArmor = withStatBonuses(
    createStats({ maxHp: 59, hp: 59, atk: 16, def: 14, eva: 4 }),
    { maxHp: 10 },
  );
  const carried = carryHpOnMaxHpIncrease(beforeWithArmor, afterWithArmor);
  assert.equal(carried.maxHp, 69);
  assert.equal(carried.hp, 29, '20 + (69 - 60)');
  assert.equal(carried.atk, 16);
  assert.notEqual(carried.hp, carried.maxHp, 'não há cura total');

  // Herói cheio continua cheio.
  const fullBefore = createStats({ maxHp: 50, hp: 50, atk: 15, def: 13, eva: 3 });
  assert.equal(carryHpOnMaxHpIncrease(fullBefore, after59).hp, 59);
});

test('bônus de INT/MDEF/HP máximo de equipamentos funcionam junto da tabela', () => {
  let inventory = createInventory();
  inventory = setEquipmentItem(inventory, 'helmet', {
    id: 'future_helm',
    category: 'helmet',
    bonuses: { maxHp: 10, int: 4, mdef: 6, crit: 2 },
  });
  const bonuses = computeEquipmentBonuses(inventory);
  const base = baseStatsForLevel(20);
  const equipped = withStatBonuses(base, bonuses);
  assert.equal(equipped.maxHp, getLevelEntry(20).maxHp + 10);
  assert.equal(equipped.int, getLevelEntry(20).int + 4);
  assert.equal(equipped.mdef, getLevelEntry(20).mdef + 6);
  assert.equal(equipped.crit, HERO_BASE_CRIT + 2);
  assert.equal(
    equipped.acc,
    getLevelEntry(20).acc,
    'ACC vem apenas da tabela neste item',
  );
});

test('deltas de nível ignoram CRIT e refletem o crescimento da tabela', () => {
  for (const level of [1, 10, 50, 98]) {
    const deltas = getLevelStatDeltas(level, level + 1);
    assert.deepEqual(Object.keys(deltas).sort(), [...LEVEL_STAT_FIELDS].sort());
    assert.equal('crit' in deltas, false);
    for (const field of LEVEL_STAT_FIELDS) {
      assert.equal(
        deltas[field],
        getLevelEntry(level + 1)[field] - getLevelEntry(level)[field],
        `${field} do nível ${level} ao ${level + 1}`,
      );
    }
  }
  // Salto múltiplo soma o crescimento total entre os dois níveis.
  const jump = getLevelStatDeltas(1, 10);
  assert.equal(jump.maxHp, getLevelEntry(10).maxHp - getLevelEntry(1).maxHp);
  assert.equal(jump.int, getLevelEntry(10).int - getLevelEntry(1).int);
  const same = getLevelStatDeltas(10, 10);
  for (const field of LEVEL_STAT_FIELDS) assert.equal(same[field], 0);
  assert.equal(Object.isFrozen(jump), true);
});

test('inimigos têm xpReward configurável e só pagam XP uma vez na derrota', () => {
  const expectedRewards = {
    skeleton: 4,
    goblin_scout: 12,
    skeleton_guard: 24,
    wandering_zombie: 26,
    corrupted_forest_wolf: 16,
    stonehide_ogre: 40,
  };
  for (const [id, reward] of Object.entries(expectedRewards)) {
    const definition = ENEMY_TYPES[id];
    assert.equal(definition.xpReward, reward, `${id}.xpReward`);
    assert.ok(Number.isInteger(definition.xpReward) && definition.xpReward > 0);
    // A recompensa de XP não altera os atributos de combate do monstro.
    assert.equal('xpReward' in definition.stats, false);
    // O Esqueleto Comum declara INT/MDEF 0; os demais tipos ainda não os usam.
    if (id === 'skeleton') {
      assert.equal(definition.stats.int, 0);
      assert.equal(definition.stats.mdef, 0);
    } else {
      assert.equal('int' in definition.stats, false);
      assert.equal('mdef' in definition.stats, false);
    }
  }

  const initial = createProgression();
  const skeleton = ENEMY_TYPES.skeleton;

  // Inimigo vivo: nenhuma XP.
  const alive = awardDefeatExperience(initial, skeleton, { defeated: false });
  assert.equal(alive.awarded, false);
  assert.equal(alive.xpGained, 0);
  assert.deepEqual(alive.progression, initial);

  // Derrota confirmada: paga exatamente o xpReward uma vez (4 XP).
  const defeated = awardDefeatExperience(initial, skeleton, {
    defeated: true,
    alreadyAwarded: false,
  });
  assert.equal(defeated.awarded, true);
  assert.equal(defeated.xpGained, 4);
  assert.deepEqual(defeated.progression, { level: 1, xp: 4 });
  assert.equal(defeated.outcome.level, 1, '4 XP ainda não alcança o nível 2');
  assert.equal(defeated.outcome.xpAfter, 4);
  assert.equal(defeated.outcome.levelsGained, 0);
  assert.equal(getXpThreshold(2), 16);

  // Quatro esqueletos derrotados (4 XP cada) alcançam o nível 2.
  let farm = defeated.progression;
  for (let i = 0; i < 3; i += 1) {
    const next = awardDefeatExperience(farm, skeleton, { defeated: true });
    assert.equal(next.awarded, true);
    assert.equal(next.xpGained, 4);
    farm = next.progression;
  }
  assert.deepEqual(farm, { level: 2, xp: 16 });
  assert.equal(getXpThreshold(2), 16);
  assert.equal(getXpThreshold(3) > 16, true);

  // Já premiado (ou defensor novamente derrotado): não concede de novo.
  const duplicate = awardDefeatExperience(defeated.progression, skeleton, {
    defeated: true,
    alreadyAwarded: true,
  });
  assert.equal(duplicate.awarded, false);
  assert.equal(duplicate.xpGained, 0);
  assert.deepEqual(duplicate.progression, defeated.progression);

  const noDefeat = awardDefeatExperience(defeated.progression, skeleton, {
    defeated: false,
    alreadyAwarded: false,
  });
  assert.equal(noDefeat.awarded, false);
  assert.deepEqual(noDefeat.progression, defeated.progression);

  // Matar o mesmo tipo várias vezes acumula; tipos diferentes usam seu valor.
  let state = createProgression();
  let total = 0;
  for (const definition of Object.values(ENEMY_TYPES)) {
    // Vigia do Abismo não concede XP (xpReward: 0)
    if (definition.id === 'abyssal_watcher') continue;
    const outcome = awardDefeatExperience(state, definition, { defeated: true });
    assert.equal(outcome.awarded, true);
    state = outcome.progression;
    total += definition.xpReward;
  }
  assert.equal(state.xp, total);
  assert.equal(state.level, getLevelForXp(total));

  // Definição sem xpReward válido falha ao tentar premiar uma derrota.
  assert.throws(
    () => awardDefeatExperience(initial, { id: 'x' }, { defeated: true }),
    TypeError,
  );
  // xpReward negativo ainda é inválido.
  assert.throws(
    () => awardDefeatExperience(initial, { xpReward: -1 }, { defeated: true }),
    RangeError,
  );
});
