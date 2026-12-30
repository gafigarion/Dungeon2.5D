/**
 * Tabela oficial de progressão do herói (99 níveis), transcrita da
 * tabela de referência de Secret of Mana fornecida pelo projeto.
 *
 * Colunas originais: Level, Exp, HP, Str, Agl, Con, Int, Wis, Hit, Def,
 * Eva e MDef. Mapeamento para o jogo:
 * - Exp  -> xp (XP acumulado necessário para alcançar o nível);
 * - HP   -> maxHp;
 * - Str  -> atk;
 * - Agl  -> acc;
 * - Def  -> def;
 * - Eva  -> eva;
 * - Int  -> int;
 * - MDef -> mdef;
 * - Con, Wis e Hit ficam preservados como referência da tabela, sem
 *   efeito nas regras atuais do jogo.
 *
 * CRIT não existe na tabela: permanece independente (base 5% em
 * `combatConfig.js`, acrescido apenas por equipamentos).
 *
 * Os valores são exatos: não aplicar fórmulas, arredondamento ou
 * interpolação. `MAX_LEVEL` é 99 e não existe registro para o nível 100.
 */

/** Nível máximo permitido pela tabela. */
export const MAX_LEVEL = 99;

/** Menor XP acumulado do jogo (início no nível 1). */
export const MIN_XP = 0;

/** Tabela completa de níveis, congelada e ordenada do 1 ao 99. */
export const HERO_LEVEL_TABLE = Object.freeze([
  Object.freeze({ level: 1, xp: 0, maxHp: 50, atk: 15, acc: 15, def: 13, eva: 3, int: 5, mdef: 5, con: 13, wis: 5, hit: 78 }),
  Object.freeze({ level: 2, xp: 16, maxHp: 59, atk: 16, acc: 16, def: 14, eva: 4, int: 6, mdef: 6, con: 14, wis: 6, hit: 79 }),
  Object.freeze({ level: 3, xp: 47, maxHp: 69, atk: 17, acc: 17, def: 15, eva: 4, int: 6, mdef: 7, con: 15, wis: 7, hit: 79 }),
  Object.freeze({ level: 4, xp: 105, maxHp: 79, atk: 17, acc: 17, def: 16, eva: 4, int: 7, mdef: 8, con: 16, wis: 8, hit: 79 }),
  Object.freeze({ level: 5, xp: 204, maxHp: 88, atk: 18, acc: 18, def: 17, eva: 4, int: 7, mdef: 9, con: 17, wis: 9, hit: 79 }),
  Object.freeze({ level: 6, xp: 363, maxHp: 98, atk: 19, acc: 19, def: 18, eva: 4, int: 8, mdef: 9, con: 18, wis: 9, hit: 79 }),
  Object.freeze({ level: 7, xp: 602, maxHp: 108, atk: 20, acc: 20, def: 19, eva: 5, int: 8, mdef: 10, con: 19, wis: 10, hit: 80 }),
  Object.freeze({ level: 8, xp: 945, maxHp: 117, atk: 21, acc: 21, def: 20, eva: 5, int: 9, mdef: 11, con: 20, wis: 11, hit: 80 }),
  Object.freeze({ level: 9, xp: 1418, maxHp: 127, atk: 22, acc: 22, def: 21, eva: 5, int: 9, mdef: 11, con: 21, wis: 11, hit: 80 }),
  Object.freeze({ level: 10, xp: 2049, maxHp: 137, atk: 22, acc: 22, def: 22, eva: 5, int: 10, mdef: 12, con: 22, wis: 12, hit: 80 }),
  Object.freeze({ level: 11, xp: 2870, maxHp: 146, atk: 23, acc: 23, def: 23, eva: 5, int: 10, mdef: 13, con: 23, wis: 13, hit: 80 }),
  Object.freeze({ level: 12, xp: 3914, maxHp: 156, atk: 24, acc: 24, def: 24, eva: 6, int: 10, mdef: 13, con: 24, wis: 13, hit: 81 }),
  Object.freeze({ level: 13, xp: 5218, maxHp: 166, atk: 25, acc: 25, def: 25, eva: 6, int: 11, mdef: 14, con: 25, wis: 14, hit: 81 }),
  Object.freeze({ level: 14, xp: 6819, maxHp: 175, atk: 26, acc: 26, def: 26, eva: 6, int: 11, mdef: 15, con: 26, wis: 15, hit: 81 }),
  Object.freeze({ level: 15, xp: 8759, maxHp: 185, atk: 27, acc: 27, def: 27, eva: 6, int: 12, mdef: 16, con: 27, wis: 16, hit: 81 }),
  Object.freeze({ level: 16, xp: 11080, maxHp: 195, atk: 28, acc: 28, def: 28, eva: 7, int: 12, mdef: 16, con: 28, wis: 16, hit: 82 }),
  Object.freeze({ level: 17, xp: 13827, maxHp: 205, atk: 28, acc: 28, def: 28, eva: 7, int: 13, mdef: 17, con: 28, wis: 17, hit: 82 }),
  Object.freeze({ level: 18, xp: 17049, maxHp: 214, atk: 29, acc: 29, def: 29, eva: 7, int: 13, mdef: 18, con: 29, wis: 18, hit: 82 }),
  Object.freeze({ level: 19, xp: 20794, maxHp: 224, atk: 30, acc: 30, def: 30, eva: 7, int: 14, mdef: 18, con: 30, wis: 18, hit: 82 }),
  Object.freeze({ level: 20, xp: 25115, maxHp: 234, atk: 31, acc: 31, def: 31, eva: 7, int: 14, mdef: 19, con: 31, wis: 19, hit: 82 }),
  Object.freeze({ level: 21, xp: 30065, maxHp: 243, atk: 32, acc: 32, def: 32, eva: 8, int: 15, mdef: 20, con: 32, wis: 20, hit: 83 }),
  Object.freeze({ level: 22, xp: 35701, maxHp: 253, atk: 33, acc: 33, def: 33, eva: 8, int: 15, mdef: 21, con: 33, wis: 21, hit: 83 }),
  Object.freeze({ level: 23, xp: 42081, maxHp: 263, atk: 34, acc: 34, def: 34, eva: 8, int: 15, mdef: 21, con: 34, wis: 21, hit: 83 }),
  Object.freeze({ level: 24, xp: 49265, maxHp: 272, atk: 34, acc: 34, def: 34, eva: 8, int: 16, mdef: 22, con: 34, wis: 22, hit: 83 }),
  Object.freeze({ level: 25, xp: 57316, maxHp: 282, atk: 35, acc: 35, def: 35, eva: 8, int: 16, mdef: 23, con: 35, wis: 23, hit: 83 }),
  Object.freeze({ level: 26, xp: 66298, maxHp: 292, atk: 36, acc: 36, def: 36, eva: 9, int: 17, mdef: 23, con: 36, wis: 23, hit: 84 }),
  Object.freeze({ level: 27, xp: 76278, maxHp: 301, atk: 37, acc: 37, def: 37, eva: 9, int: 17, mdef: 24, con: 37, wis: 24, hit: 84 }),
  Object.freeze({ level: 28, xp: 87324, maxHp: 311, atk: 38, acc: 38, def: 38, eva: 9, int: 18, mdef: 25, con: 38, wis: 25, hit: 84 }),
  Object.freeze({ level: 29, xp: 99507, maxHp: 321, atk: 39, acc: 39, def: 39, eva: 9, int: 18, mdef: 26, con: 39, wis: 26, hit: 84 }),
  Object.freeze({ level: 30, xp: 112899, maxHp: 331, atk: 39, acc: 39, def: 39, eva: 9, int: 19, mdef: 26, con: 39, wis: 26, hit: 84 }),
  Object.freeze({ level: 31, xp: 127575, maxHp: 340, atk: 40, acc: 40, def: 40, eva: 10, int: 19, mdef: 27, con: 40, wis: 27, hit: 85 }),
  Object.freeze({ level: 32, xp: 143611, maxHp: 350, atk: 41, acc: 41, def: 41, eva: 10, int: 20, mdef: 28, con: 41, wis: 28, hit: 85 }),
  Object.freeze({ level: 33, xp: 161086, maxHp: 360, atk: 42, acc: 42, def: 42, eva: 10, int: 20, mdef: 28, con: 42, wis: 28, hit: 85 }),
  Object.freeze({ level: 34, xp: 180080, maxHp: 369, atk: 43, acc: 43, def: 43, eva: 10, int: 20, mdef: 29, con: 43, wis: 29, hit: 85 }),
  Object.freeze({ level: 35, xp: 200675, maxHp: 379, atk: 44, acc: 44, def: 44, eva: 11, int: 21, mdef: 30, con: 44, wis: 30, hit: 86 }),
  Object.freeze({ level: 36, xp: 222956, maxHp: 389, atk: 45, acc: 45, def: 45, eva: 11, int: 21, mdef: 30, con: 45, wis: 30, hit: 86 }),
  Object.freeze({ level: 37, xp: 247009, maxHp: 398, atk: 45, acc: 45, def: 45, eva: 11, int: 22, mdef: 31, con: 45, wis: 31, hit: 86 }),
  Object.freeze({ level: 38, xp: 272921, maxHp: 408, atk: 46, acc: 46, def: 46, eva: 11, int: 22, mdef: 32, con: 46, wis: 32, hit: 86 }),
  Object.freeze({ level: 39, xp: 300783, maxHp: 418, atk: 47, acc: 47, def: 47, eva: 11, int: 23, mdef: 33, con: 47, wis: 33, hit: 86 }),
  Object.freeze({ level: 40, xp: 330686, maxHp: 427, atk: 48, acc: 48, def: 48, eva: 12, int: 23, mdef: 33, con: 48, wis: 33, hit: 87 }),
  Object.freeze({ level: 41, xp: 362724, maxHp: 437, atk: 49, acc: 49, def: 49, eva: 12, int: 24, mdef: 34, con: 49, wis: 34, hit: 87 }),
  Object.freeze({ level: 42, xp: 396992, maxHp: 447, atk: 50, acc: 50, def: 50, eva: 12, int: 24, mdef: 35, con: 50, wis: 35, hit: 87 }),
  Object.freeze({ level: 43, xp: 433588, maxHp: 457, atk: 50, acc: 50, def: 50, eva: 12, int: 25, mdef: 35, con: 50, wis: 35, hit: 87 }),
  Object.freeze({ level: 44, xp: 472611, maxHp: 466, atk: 51, acc: 51, def: 51, eva: 12, int: 25, mdef: 36, con: 51, wis: 36, hit: 87 }),
  Object.freeze({ level: 45, xp: 514162, maxHp: 476, atk: 52, acc: 52, def: 52, eva: 13, int: 25, mdef: 37, con: 52, wis: 37, hit: 88 }),
  Object.freeze({ level: 46, xp: 558343, maxHp: 486, atk: 53, acc: 53, def: 53, eva: 13, int: 26, mdef: 38, con: 53, wis: 38, hit: 88 }),
  Object.freeze({ level: 47, xp: 605260, maxHp: 495, atk: 54, acc: 54, def: 54, eva: 13, int: 26, mdef: 38, con: 54, wis: 38, hit: 88 }),
  Object.freeze({ level: 48, xp: 655018, maxHp: 505, atk: 55, acc: 55, def: 55, eva: 13, int: 27, mdef: 39, con: 55, wis: 39, hit: 88 }),
  Object.freeze({ level: 49, xp: 707726, maxHp: 515, atk: 56, acc: 56, def: 56, eva: 14, int: 27, mdef: 40, con: 56, wis: 40, hit: 89 }),
  Object.freeze({ level: 50, xp: 763494, maxHp: 524, atk: 56, acc: 56, def: 56, eva: 14, int: 28, mdef: 40, con: 56, wis: 40, hit: 89 }),
  Object.freeze({ level: 51, xp: 822433, maxHp: 534, atk: 57, acc: 57, def: 57, eva: 14, int: 28, mdef: 41, con: 57, wis: 41, hit: 89 }),
  Object.freeze({ level: 52, xp: 884658, maxHp: 544, atk: 58, acc: 58, def: 58, eva: 14, int: 29, mdef: 42, con: 58, wis: 42, hit: 89 }),
  Object.freeze({ level: 53, xp: 950283, maxHp: 553, atk: 59, acc: 59, def: 59, eva: 14, int: 29, mdef: 42, con: 59, wis: 42, hit: 89 }),
  Object.freeze({ level: 54, xp: 1019425, maxHp: 563, atk: 60, acc: 60, def: 60, eva: 15, int: 30, mdef: 43, con: 60, wis: 43, hit: 90 }),
  Object.freeze({ level: 55, xp: 1092204, maxHp: 573, atk: 61, acc: 61, def: 61, eva: 15, int: 30, mdef: 44, con: 61, wis: 44, hit: 90 }),
  Object.freeze({ level: 56, xp: 1168739, maxHp: 582, atk: 62, acc: 62, def: 62, eva: 15, int: 30, mdef: 45, con: 62, wis: 45, hit: 90 }),
  Object.freeze({ level: 57, xp: 1249153, maxHp: 592, atk: 62, acc: 62, def: 62, eva: 15, int: 31, mdef: 45, con: 62, wis: 45, hit: 90 }),
  Object.freeze({ level: 58, xp: 1333570, maxHp: 602, atk: 63, acc: 63, def: 63, eva: 15, int: 31, mdef: 46, con: 63, wis: 46, hit: 90 }),
  Object.freeze({ level: 59, xp: 1422116, maxHp: 612, atk: 64, acc: 64, def: 64, eva: 16, int: 32, mdef: 47, con: 64, wis: 47, hit: 91 }),
  Object.freeze({ level: 60, xp: 1514918, maxHp: 621, atk: 65, acc: 65, def: 65, eva: 16, int: 32, mdef: 47, con: 65, wis: 47, hit: 91 }),
  Object.freeze({ level: 61, xp: 1612106, maxHp: 631, atk: 66, acc: 66, def: 66, eva: 16, int: 33, mdef: 48, con: 66, wis: 48, hit: 91 }),
  Object.freeze({ level: 62, xp: 1713810, maxHp: 641, atk: 67, acc: 67, def: 67, eva: 16, int: 33, mdef: 49, con: 67, wis: 49, hit: 91 }),
  Object.freeze({ level: 63, xp: 1820163, maxHp: 650, atk: 67, acc: 67, def: 67, eva: 16, int: 34, mdef: 50, con: 67, wis: 50, hit: 91 }),
  Object.freeze({ level: 64, xp: 1931299, maxHp: 660, atk: 68, acc: 68, def: 68, eva: 17, int: 34, mdef: 50, con: 68, wis: 50, hit: 92 }),
  Object.freeze({ level: 65, xp: 2047354, maxHp: 670, atk: 69, acc: 69, def: 69, eva: 17, int: 35, mdef: 51, con: 69, wis: 51, hit: 92 }),
  Object.freeze({ level: 66, xp: 2168465, maxHp: 679, atk: 70, acc: 70, def: 70, eva: 17, int: 35, mdef: 52, con: 70, wis: 52, hit: 92 }),
  Object.freeze({ level: 67, xp: 2294772, maxHp: 689, atk: 71, acc: 71, def: 71, eva: 17, int: 35, mdef: 52, con: 71, wis: 52, hit: 92 }),
  Object.freeze({ level: 68, xp: 2426416, maxHp: 699, atk: 72, acc: 72, def: 72, eva: 18, int: 36, mdef: 53, con: 72, wis: 53, hit: 93 }),
  Object.freeze({ level: 69, xp: 2563540, maxHp: 708, atk: 73, acc: 73, def: 73, eva: 18, int: 36, mdef: 54, con: 73, wis: 54, hit: 93 }),
  Object.freeze({ level: 70, xp: 2706287, maxHp: 718, atk: 73, acc: 73, def: 73, eva: 18, int: 37, mdef: 54, con: 73, wis: 54, hit: 93 }),
  Object.freeze({ level: 71, xp: 2854804, maxHp: 728, atk: 74, acc: 74, def: 74, eva: 18, int: 37, mdef: 55, con: 74, wis: 55, hit: 93 }),
  Object.freeze({ level: 72, xp: 3009239, maxHp: 738, atk: 75, acc: 75, def: 75, eva: 18, int: 38, mdef: 56, con: 75, wis: 56, hit: 93 }),
  Object.freeze({ level: 73, xp: 3169740, maxHp: 747, atk: 76, acc: 76, def: 76, eva: 19, int: 38, mdef: 57, con: 76, wis: 57, hit: 94 }),
  Object.freeze({ level: 74, xp: 3336459, maxHp: 757, atk: 77, acc: 77, def: 77, eva: 19, int: 39, mdef: 57, con: 77, wis: 57, hit: 94 }),
  Object.freeze({ level: 75, xp: 3509548, maxHp: 767, atk: 78, acc: 78, def: 78, eva: 19, int: 39, mdef: 58, con: 78, wis: 58, hit: 94 }),
  Object.freeze({ level: 76, xp: 3689162, maxHp: 776, atk: 78, acc: 78, def: 78, eva: 19, int: 40, mdef: 59, con: 78, wis: 59, hit: 94 }),
  Object.freeze({ level: 77, xp: 3875456, maxHp: 786, atk: 79, acc: 79, def: 79, eva: 19, int: 40, mdef: 59, con: 79, wis: 59, hit: 94 }),
  Object.freeze({ level: 78, xp: 4068587, maxHp: 796, atk: 80, acc: 80, def: 80, eva: 20, int: 40, mdef: 60, con: 80, wis: 60, hit: 95 }),
  Object.freeze({ level: 79, xp: 4268715, maxHp: 805, atk: 81, acc: 81, def: 81, eva: 20, int: 41, mdef: 61, con: 81, wis: 61, hit: 95 }),
  Object.freeze({ level: 80, xp: 4476000, maxHp: 815, atk: 82, acc: 82, def: 82, eva: 20, int: 41, mdef: 62, con: 82, wis: 62, hit: 95 }),
  Object.freeze({ level: 81, xp: 4690605, maxHp: 825, atk: 83, acc: 83, def: 83, eva: 20, int: 42, mdef: 62, con: 83, wis: 62, hit: 95 }),
  Object.freeze({ level: 82, xp: 4912693, maxHp: 834, atk: 84, acc: 84, def: 84, eva: 21, int: 42, mdef: 63, con: 84, wis: 63, hit: 96 }),
  Object.freeze({ level: 83, xp: 5142430, maxHp: 844, atk: 84, acc: 84, def: 84, eva: 21, int: 43, mdef: 64, con: 84, wis: 64, hit: 96 }),
  Object.freeze({ level: 84, xp: 5379983, maxHp: 854, atk: 85, acc: 85, def: 85, eva: 21, int: 43, mdef: 64, con: 85, wis: 64, hit: 96 }),
  Object.freeze({ level: 85, xp: 5625521, maxHp: 864, atk: 86, acc: 86, def: 86, eva: 21, int: 44, mdef: 65, con: 86, wis: 65, hit: 96 }),
  Object.freeze({ level: 86, xp: 5879214, maxHp: 873, atk: 87, acc: 87, def: 87, eva: 21, int: 44, mdef: 66, con: 87, wis: 66, hit: 96 }),
  Object.freeze({ level: 87, xp: 6141234, maxHp: 883, atk: 88, acc: 88, def: 88, eva: 22, int: 45, mdef: 67, con: 88, wis: 67, hit: 97 }),
  Object.freeze({ level: 88, xp: 6411754, maxHp: 893, atk: 89, acc: 89, def: 89, eva: 22, int: 45, mdef: 67, con: 89, wis: 67, hit: 97 }),
  Object.freeze({ level: 89, xp: 6690950, maxHp: 902, atk: 90, acc: 90, def: 90, eva: 22, int: 45, mdef: 68, con: 90, wis: 68, hit: 97 }),
  Object.freeze({ level: 90, xp: 6978998, maxHp: 912, atk: 90, acc: 90, def: 90, eva: 22, int: 46, mdef: 69, con: 90, wis: 69, hit: 97 }),
  Object.freeze({ level: 91, xp: 7276076, maxHp: 922, atk: 91, acc: 91, def: 91, eva: 22, int: 46, mdef: 69, con: 91, wis: 69, hit: 97 }),
  Object.freeze({ level: 92, xp: 7582364, maxHp: 931, atk: 92, acc: 92, def: 92, eva: 23, int: 47, mdef: 70, con: 92, wis: 70, hit: 98 }),
  Object.freeze({ level: 93, xp: 7898043, maxHp: 941, atk: 93, acc: 93, def: 93, eva: 23, int: 47, mdef: 71, con: 93, wis: 71, hit: 98 }),
  Object.freeze({ level: 94, xp: 8223296, maxHp: 951, atk: 94, acc: 94, def: 94, eva: 23, int: 48, mdef: 71, con: 94, wis: 71, hit: 98 }),
  Object.freeze({ level: 95, xp: 8558308, maxHp: 960, atk: 95, acc: 95, def: 95, eva: 23, int: 48, mdef: 72, con: 95, wis: 72, hit: 98 }),
  Object.freeze({ level: 96, xp: 8903264, maxHp: 970, atk: 96, acc: 96, def: 96, eva: 24, int: 49, mdef: 73, con: 96, wis: 73, hit: 99 }),
  Object.freeze({ level: 97, xp: 9258352, maxHp: 980, atk: 97, acc: 97, def: 97, eva: 24, int: 49, mdef: 74, con: 97, wis: 74, hit: 99 }),
  Object.freeze({ level: 98, xp: 9623761, maxHp: 990, atk: 98, acc: 98, def: 98, eva: 24, int: 50, mdef: 74, con: 98, wis: 74, hit: 99 }),
  Object.freeze({ level: 99, xp: 9999682, maxHp: 999, atk: 99, acc: 99, def: 99, eva: 24, int: 50, mdef: 75, con: 99, wis: 75, hit: 99 }),
]);
