import test from 'node:test';
import assert from 'node:assert/strict';

import { ENEMY_TYPES } from '../js/config/enemyConfig.js';
import { computeScaledEnemyStats } from '../js/systems/enemyScaling.js';
import {
  awardDefeatExperience,
  createProgression,
  getLevelForXp,
} from '../js/systems/progression.js';
import {
  ABYSSAL_WATCHER_CONFIG,
  ABYSSAL_WATCHER_TYPE,
  WARNING_KEYS,
  advanceTurn,
  createAbyssalWatcherState,
  getTurnCount,
  getWatcherId,
  isEnabled,
  isWatcherActive,
  removeWatcher,
  resetForNewFloor,
  setTurnCountForDebug,
  trySpawnWatcher,
  wasWarningShown,
} from '../js/systems/abyssalWatcher.js';

/**
 * Cria um mapa de teste simples com paredes e selo de saída opcionais.
 * @param {number} cols
 * @param {number} rows
 * @param {{walls?: Array<[number, number]>, exit?: {x: number, y: number} | null}} [options]
 */
function createTestMap(cols, rows, { walls = [], exit = null } = {}) {
  const wallSet = new Set(walls.map(([x, y]) => `${x},${y}`));
  return Object.freeze({
    cols,
    rows,
    exit,
    isWalkable(x, y) {
      if (!Number.isInteger(x) || !Number.isInteger(y)) return false;
      if (x < 0 || y < 0 || x >= cols || y >= rows) return false;
      return !wallSet.has(`${x},${y}`);
    },
  });
}

/** Avança `turns` turnos e devolve os eventos coletados. */
function advanceMany(state, turns) {
  let current = state;
  const events = [];
  for (let i = 0; i < turns; i += 1) {
    const result = advanceTurn(current, {});
    current = result.newState;
    events.push(...result.events.map((event) => ({ ...event, turn: current.turnCount })));
  }
  return { state: current, events };
}

/** Estado com contador em 155, surgimento pendente e avisos já marcados. */
function pendingSpawnStateAt155() {
  const base = createAbyssalWatcherState();
  const prepared = setTurnCountForDebug(base, 154);
  return advanceTurn(prepared, {}).newState;
}

test('Vigia do Abismo tem atributos, recompensas e configuração centralizados', () => {
  assert.equal(ABYSSAL_WATCHER_TYPE, 'abyssal_watcher');
  const definition = ENEMY_TYPES.abyssal_watcher;
  assert.ok(definition, 'abyssal_watcher deve existir em ENEMY_TYPES');
  assert.equal(definition.id, 'abyssal_watcher');
  assert.equal(definition.name, 'Vigia do Abismo');

  // Atributos exatos definidos no pedido.
  assert.deepEqual(definition.stats, {
    maxHp: 500,
    atk: 60,
    def: 30,
    eva: 10,
    acc: 35,
    crit: 10,
    int: 0,
    mdef: 30,
  });

  // Sem XP, sem GP, sem drops e sem escalonamento.
  assert.equal(definition.xpReward, 0);
  assert.equal(definition.gpReward, 0);
  assert.equal(definition.baseLevel, definition.maxScalingLevel);
  assert.deepEqual(definition.growth, {});
  for (const heroLevel of [1, 5, 10, 50, 99]) {
    const scaled = computeScaledEnemyStats(definition, heroLevel);
    assert.equal(scaled.maxHp, 500, `PV no nível do herói ${heroLevel}`);
    assert.equal(scaled.hp, 500);
    assert.equal(scaled.atk, 60);
    assert.equal(scaled.def, 30);
    assert.equal(scaled.eva, 10);
    assert.equal(scaled.acc, 35);
    assert.equal(scaled.crit, 10);
    assert.equal(scaled.int, 0);
    assert.equal(scaled.mdef, 30);
  }

  // Sprites e animações do pacote do Vigia (6/6/8/6 quadros, 256×256).
  assert.equal(definition.frameWidth, 256);
  assert.equal(definition.frameHeight, 256);
  assert.deepEqual(definition.frames, { idle: 6, walk: 6, attack: 8, death: 6 });
  assert.equal(definition.originY, 1.0);

  // Limiares e mensagens dos avisos centralizados na configuração.
  assert.deepEqual(ABYSSAL_WATCHER_CONFIG.warningTurns, {
    first: 100,
    second: 125,
    final: 140,
    awakening: 150,
    spawn: 155,
  });
  assert.deepEqual(ABYSSAL_WATCHER_CONFIG.messages, [
    'Você escuta correntes sendo arrastadas nas profundezas...',
    'O ar fica pesado. Algo parece observar seus movimentos...',
    'Uma presença terrível se aproxima. É melhor encontrar a saída!',
    'O VIGIA DO ABISMO DESPERTOU!',
    'ELE SABE QUE VOCÊ ESTÁ AQUI!',
  ]);
  assert.deepEqual(WARNING_KEYS, ['first', 'second', 'final', 'awakening', 'spawn']);
});

test('derrota do Vigia não concede XP ao herói', () => {
  const progression = createProgression();
  const outcome = awardDefeatExperience(progression, ENEMY_TYPES.abyssal_watcher, {
    defeated: true,
  });
  assert.equal(outcome.awarded, false);
  assert.equal(outcome.xpGained, 0);
  assert.equal(outcome.progression, progression);
  assert.equal(outcome.progression.xp, 0);
  assert.equal(outcome.progression.level, 1);
  assert.equal(getLevelForXp(0), 1);
});

test('contador aumenta exatamente 1 por turno consumido e não conta quando desabilitado', () => {
  let state = createAbyssalWatcherState();
  assert.equal(getTurnCount(state), 0);
  assert.equal(isEnabled(state), true);

  for (let expected = 1; expected <= 25; expected += 1) {
    const result = advanceTurn(state, {});
    state = result.newState;
    assert.equal(getTurnCount(state), expected);
    assert.deepEqual(result.events, []);
    assert.equal(isWatcherActive(state), false);
    assert.equal(getWatcherId(state), null);
  }

  // Estado desabilitado não incrementa nem emite eventos.
  const disabled = createAbyssalWatcherState({
    ...ABYSSAL_WATCHER_CONFIG,
    enabled: false,
  });
  assert.equal(isEnabled(disabled), false);
  const result = advanceTurn(disabled, {});
  assert.equal(result.newState, disabled);
  assert.equal(getTurnCount(result.newState), 0);
  assert.deepEqual(result.events, []);
});

test('avisos progressivos acontecem uma única vez em 100/125/140/150/155 sem zerar o contador', () => {
  const { state, events } = advanceMany(createAbyssalWatcherState(), 160);

  // Cinco eventos, nos turnos exatos, com as mensagens corretas.
  assert.equal(events.length, 5);
  assert.deepEqual(
    events.map((event) => ({ turn: event.turn, type: event.type, key: event.key })),
    [
      { turn: 100, type: 'warning', key: 'first' },
      { turn: 125, type: 'warning', key: 'second' },
      { turn: 140, type: 'warning', key: 'final' },
      { turn: 150, type: 'warning', key: 'awakening' },
      { turn: 155, type: 'watcher_spawn', key: 'spawn' },
    ],
  );
  assert.deepEqual(
    events.map((event) => event.message),
    ABYSSAL_WATCHER_CONFIG.messages,
  );

  // Cada aviso foi marcado como exibido e o contador chegou além dos limiares.
  assert.equal(getTurnCount(state), 160);
  for (const key of WARNING_KEYS) {
    assert.equal(wasWarningShown(state, key), true, `${key} deveria estar marcado`);
  }

  // Depois de 155, mais turnos não repetem avisos nem surgem novamente.
  const later = advanceMany(state, 60);
  assert.deepEqual(later.events, []);
  assert.equal(getTurnCount(later.state), 220);

  // O aviso de despertar (150) e o surgimento (155) marcam o estado.
  const at150 = advanceMany(createAbyssalWatcherState(), 150).state;
  assert.equal(at150.awakened, true);
  assert.equal(at150.pendingSpawn, false);
  assert.equal(at150.spawned, false);
  assert.equal(wasWarningShown(at150, 'awakening'), true);
  assert.equal(wasWarningShown(at150, 'spawn'), false);

  const at155 = advanceMany(createAbyssalWatcherState(), 155).state;
  assert.equal(at155.awakened, true);
  assert.equal(at155.pendingSpawn, true);
  assert.equal(at155.spawned, false);
  assert.equal(getWatcherId(at155), null);
});

test('surgimento escolhe célula válida, alcançável e prioriza fora da visão e mais distante', () => {
  // Mapa 8x8 aberto; herói em (1,1), inimigo em (2,1), saída em (7,7).
  const map = createTestMap(8, 8, { exit: { x: 7, y: 7 } });
  const state = pendingSpawnStateAt155();
  assert.equal(state.pendingSpawn, true);

  // Visão do herói: tudo até distância Manhattan 4 é visível.
  const visible = (x, y) => Math.abs(x - 1) + Math.abs(y - 1) <= 4;
  const enemies = [{ ai: { alive: true, cell: { x: 2, y: 1 } } }];

  const result = trySpawnWatcher(state, {
    heroCell: { x: 1, y: 1 },
    map,
    enemies,
    isVisibleToHero: visible,
  });

  assert.ok(result.spawnCell, 'deveria encontrar uma célula de surgimento');
  const cell = result.spawnCell;

  // Célula escolhida é válida: transitável, fora do herói/inimigo/saída e oculta.
  assert.equal(map.isWalkable(cell.x, cell.y), true);
  assert.notDeepEqual(cell, { x: 1, y: 1 });
  assert.notDeepEqual(cell, { x: 2, y: 1 });
  assert.notDeepEqual(cell, { x: 7, y: 7 });
  assert.equal(visible(cell.x, cell.y), false, 'deveria preferir célula fora da visão');
  // Entre as ocultas, a mais distante possível fora da saída: (7,6) e (6,7)
  // empatam em distância 11; a varredura determinística escolhe (7,6).
  assert.deepEqual(cell, { x: 7, y: 6 });

  // Estado resultante marca o Vigia como ativo e o surgimento como concluído.
  const newState = result.newState;
  assert.equal(newState.spawned, true);
  assert.equal(newState.pendingSpawn, false);
  assert.equal(newState.turnCount, 155);
  assert.ok(typeof newState.watcherId === 'string' && newState.watcherId.length > 0);
  assert.equal(getWatcherId(newState), newState.watcherId);
  assert.equal(isWatcherActive(newState), true);

  // Mesmo estado/contexto produz a mesma célula (determinístico).
  const repeat = trySpawnWatcher(state, {
    heroCell: { x: 1, y: 1 },
    map,
    enemies,
    isVisibleToHero: visible,
  });
  assert.deepEqual(repeat.spawnCell, cell);

  // Já surgido ou não pendente não surge de novo.
  assert.equal(
    trySpawnWatcher(newState, { heroCell: { x: 1, y: 1 }, map, enemies }).spawnCell,
    null,
  );
  assert.equal(
    trySpawnWatcher(createAbyssalWatcherState(), { heroCell: { x: 1, y: 1 }, map, enemies }).spawnCell,
    null,
  );
});

test('surgimento nunca escolhe células desconectadas do herói', () => {
  // Parede na coluna x=4 separa o mapa em duas componentes; à direita é maior
  // e mais distante, mas inalcançável. A escolha precisa ficar à esquerda.
  const walls = [];
  for (let y = 0; y < 8; y += 1) walls.push([4, y]);
  const map = createTestMap(8, 8, { walls, exit: { x: 2, y: 2 } });
  const state = pendingSpawnStateAt155();

  const result = trySpawnWatcher(state, {
    heroCell: { x: 1, y: 1 },
    map,
    enemies: [],
    // Todas as células ocultas para isolar o critério de distância.
    isVisibleToHero: () => false,
  });

  assert.ok(result.spawnCell);
  assert.ok(result.spawnCell.x < 4, 'não pode escolher a componente inalcançável');
  assert.equal(map.isWalkable(result.spawnCell.x, result.spawnCell.y), true);
  assert.notDeepEqual(result.spawnCell, { x: 2, y: 2 });
  assert.notDeepEqual(result.spawnCell, { x: 1, y: 1 });
  // Mais distante alcançável à esquerda: (3,7).
  assert.deepEqual(result.spawnCell, { x: 3, y: 7 });
});

test('fora da visão tem prioridade sobre a distância', () => {
  const map = createTestMap(6, 6);
  const state = pendingSpawnStateAt155();

  // Células distantes (x >= 3) são visíveis; as próximas (x < 3) são ocultas.
  const result = trySpawnWatcher(state, {
    heroCell: { x: 0, y: 0 },
    map,
    enemies: [],
    isVisibleToHero: (x) => x >= 3,
  });

  assert.ok(result.spawnCell);
  assert.ok(result.spawnCell.x < 3, 'célula oculta deve vencer mesmo sendo mais perto');
  // Entre as ocultas, a mais distante é (2,5).
  assert.deepEqual(result.spawnCell, { x: 2, y: 5 });
});

test('falha no surgimento mantém pendente e tenta de novo sem repetir aviso', () => {
  // 3x1: herói em (0,0), inimigo em (1,0), saída em (2,0) — nenhuma célula livre.
  const map = createTestMap(3, 1, { exit: { x: 2, y: 0 } });
  const state = pendingSpawnStateAt155();
  const blockedEnemies = [{ ai: { alive: true, cell: { x: 1, y: 0 } } }];

  const failed = trySpawnWatcher(state, {
    heroCell: { x: 0, y: 0 },
    map,
    enemies: blockedEnemies,
  });
  assert.equal(failed.spawnCell, null);
  assert.equal(failed.newState, state, 'estado deve permanecer inalterado');
  assert.equal(failed.newState.pendingSpawn, true);
  assert.equal(failed.newState.spawned, false);

  // Próximo turno não repete o aviso de surgimento, mas mantém a pendência.
  const next = advanceTurn(state, {});
  assert.deepEqual(next.events, []);
  assert.equal(next.newState.turnCount, 156);
  assert.equal(next.newState.pendingSpawn, true);
  assert.equal(next.newState.spawned, false);

  // Enquanto não houver célula válida, continua falhando sem surgir.
  const stillBlocked = trySpawnWatcher(next.newState, {
    heroCell: { x: 0, y: 0 },
    map,
    enemies: blockedEnemies,
  });
  assert.equal(stillBlocked.spawnCell, null);
  assert.equal(stillBlocked.newState.pendingSpawn, true);

  // Liberando a célula (inimigo se moveu), o surgimento acontece no turno seguinte.
  const freed = trySpawnWatcher(next.newState, {
    heroCell: { x: 0, y: 0 },
    map,
    enemies: [],
  });
  assert.deepEqual(freed.spawnCell, { x: 1, y: 0 });
  assert.equal(freed.newState.spawned, true);
  assert.equal(freed.newState.pendingSpawn, false);
  assert.equal(isWatcherActive(freed.newState), true);
});

test('remoção e troca de andar limpam Vigia, contador e avisos', () => {
  // Estado avançado com Vigia ativo.
  const map = createTestMap(6, 6, { exit: { x: 5, y: 5 } });
  let state = pendingSpawnStateAt155();
  const spawned = trySpawnWatcher(state, {
    heroCell: { x: 0, y: 0 },
    map,
    enemies: [],
  });
  state = spawned.newState;
  assert.equal(isWatcherActive(state), true);

  // Remover o Vigia limpa o id, mas não permite novo surgimento no mesmo andar.
  const removed = removeWatcher(state);
  assert.equal(getWatcherId(removed), null);
  assert.equal(isWatcherActive(removed), false);
  assert.equal(removed.spawned, true);
  // Sem Vigia ativo, remover devolve o mesmo estado (imutável, sem alteração).
  const freshState = createAbyssalWatcherState();
  assert.equal(removeWatcher(freshState), freshState);
  const afterRemovalTurns = advanceMany(removed, 30);
  assert.deepEqual(afterRemovalTurns.events, []);
  assert.equal(afterRemovalTurns.state.pendingSpawn, false);
  assert.equal(
    trySpawnWatcher(afterRemovalTurns.state, { heroCell: { x: 0, y: 0 }, map, enemies: [] })
      .spawnCell,
    null,
  );

  // Troca de andar: contador e avisos zerados, Vigia removido.
  const nextFloor = resetForNewFloor(removed, 2);
  assert.equal(nextFloor.currentFloor, 2);
  assert.equal(getTurnCount(nextFloor), 0);
  assert.equal(nextFloor.warningsShown && Object.keys(nextFloor.warningsShown).length, 0);
  assert.equal(nextFloor.awakened, false);
  assert.equal(nextFloor.spawned, false);
  assert.equal(nextFloor.pendingSpawn, false);
  assert.equal(getWatcherId(nextFloor), null);
  assert.equal(isWatcherActive(nextFloor), false);
  for (const key of WARNING_KEYS) {
    assert.equal(wasWarningShown(nextFloor, key), false);
  }

  // No novo andar os avisos voltam a acontecer uma vez cada.
  const replay = advanceMany(nextFloor, 160);
  assert.equal(replay.events.length, 5);
  assert.deepEqual(
    replay.events.map((event) => event.turn),
    [100, 125, 140, 150, 155],
  );
});

test('setTurnCountForDebug prepara os turnos 99/124/139/149/154 sem pular avisos', () => {
  const keys = [99, 124, 139, 149, 154];
  const expectedEvents = [
    { turn: 100, key: 'first' },
    { turn: 125, key: 'second' },
    { turn: 140, key: 'final' },
    { turn: 150, key: 'awakening' },
    { turn: 155, key: 'spawn' },
  ];

  let state = createAbyssalWatcherState();
  for (let index = 0; index < keys.length; index += 1) {
    state = setTurnCountForDebug(state, keys[index]);
    assert.equal(getTurnCount(state), keys[index]);

    const result = advanceTurn(state, {});
    state = result.newState;
    assert.equal(getTurnCount(state), expectedEvents[index].turn);
    assert.equal(result.events.length, 1);
    assert.equal(result.events[0].key, expectedEvents[index].key);
  }

  // Negativo é limitado a zero e o estado permanece imutável.
  const clamped = setTurnCountForDebug(createAbyssalWatcherState(), -10);
  assert.equal(getTurnCount(clamped), 0);
  assert.equal(getTurnCount(state), 155);
  assert.equal(state.pendingSpawn, true);
});
