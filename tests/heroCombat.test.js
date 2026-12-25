import test from 'node:test';
import assert from 'node:assert/strict';

import {
  HERO_COMBAT_EVENTS,
  HeroCombatController,
} from '../js/systems/heroCombat.js';
import { HeroMovement } from '../js/systems/movement.js';
import { manhattanDistance } from '../js/systems/pathfinder.js';
import { COMBAT_CONFIG } from '../js/config/combatConfig.js';

function gridFromLayout(layout) {
  const rows = layout.length;
  const cols = layout[0].length;
  return {
    cols,
    rows,
    layout,
    isWalkable(x, y) {
      if (x < 0 || y < 0 || x >= cols || y >= rows) return false;
      return layout[y][x] !== '#';
    },
  };
}

function openGrid(cols = 9, rows = 5) {
  return gridFromLayout(Array.from({ length: rows }, () => '.'.repeat(cols)));
}

const FAST_CONFIG = Object.freeze({
  ...COMBAT_CONFIG,
  heroAttackCooldownSeconds: 0.2,
  heroRepathSeconds: 0.05,
});

function createCombat(map, start = { x: 0, y: 0 }, tileDuration = 0.1) {
  const movement = new HeroMovement({ ...start, tileDuration });
  const controller = new HeroCombatController({
    map,
    movement,
    config: FAST_CONFIG,
  });
  return { movement, controller };
}

test('aproxima até uma célula adjacente e emite exatamente um ataque por ordem', () => {
  const map = openGrid(9, 3);
  const { movement, controller } = createCombat(map, { x: 0, y: 0 });
  const target = { cell: { x: 3, y: 0 }, alive: true };
  const getTarget = () => target;

  assert.equal(controller.requestAttack('skeleton-0'), true);
  assert.equal(controller.isTargeting, true);

  const events = [];
  for (let i = 0; i < 200; i += 1) {
    events.push(...controller.update(0.02, { getTarget }));
    movement.update(0.02);
    if (events.some((event) => event.type === HERO_COMBAT_EVENTS.ATTACK)) break;
  }

  const attacks = events.filter((event) => event.type === HERO_COMBAT_EVENTS.ATTACK);
  assert.equal(attacks.length, 1);
  assert.equal(controller.isTargeting, false, 'ordem termina após a tentativa');
  assert.equal(Object.isFrozen(attacks[0]), true);
  assert.equal(attacks[0].targetId, 'skeleton-0');
  assert.equal(attacks[0].direction, 'se');
  assert.deepEqual(attacks[0].targetCell, { x: 3, y: 0 });
  assert.deepEqual(movement.cell, { x: 2, y: 0 }, 'para adjacente ao alvo');
  assert.equal(movement.isMoving, false);
  assert.equal(movement.direction, 'se');
  assert.equal(events.some((event) => event.type === HERO_COMBAT_EVENTS.UNREACHABLE), false);

  // Continuar atualizando não gera novos ataques sem um novo pedido.
  for (let i = 0; i < 40; i += 1) {
    events.push(...controller.update(0.02, { getTarget }));
    movement.update(0.02);
  }
  const laterAttacks = events.filter((event) => event.type === HERO_COMBAT_EVENTS.ATTACK);
  assert.equal(laterAttacks.length, 1);
});

test('já adjacente ataca na hora e respeita a recarga entre ordens', () => {
  const map = openGrid(5, 3);
  const { movement, controller } = createCombat(map, { x: 1, y: 1 });
  const getTarget = () => ({ cell: { x: 2, y: 1 }, alive: true });

  controller.requestAttack('a');
  const first = controller.update(0, { getTarget });
  assert.equal(first.length, 1);
  assert.equal(first[0].type, HERO_COMBAT_EVENTS.ATTACK);
  assert.equal(first[0].direction, 'se');
  assert.equal(controller.isOnCooldown, true);
  assert.equal(movement.direction, 'se');

  // Novo clique durante a recarga: aguarda e tenta apenas uma vez.
  controller.requestAttack('a');
  const during = controller.update(0.1, { getTarget });
  assert.equal(during.length, 0);
  assert.equal(controller.isTargeting, true, 'ordem permanece pendente na recarga');
  const later = [
    ...controller.update(0.1001, { getTarget }),
    ...controller.update(1, { getTarget }),
  ];
  assert.equal(later.length, 1);
  assert.equal(later[0].type, HERO_COMBAT_EVENTS.ATTACK);
  assert.equal(controller.isTargeting, false);
});

test('tick avança a recarga sem planejar nem emitir ataques', () => {
  const map = openGrid(5, 3);
  const { controller } = createCombat(map, { x: 1, y: 1 });
  const getTarget = () => ({ cell: { x: 2, y: 1 }, alive: true });

  controller.requestAttack('a');
  controller.update(0, { getTarget });
  assert.equal(controller.isOnCooldown, true);

  controller.requestAttack('a');
  controller.tick(0.1);
  assert.equal(controller.isTargeting, true, 'tick não resolve a ordem pendente');
  assert.equal(controller.isOnCooldown, true);

  controller.tick(1);
  assert.equal(controller.isOnCooldown, false);
  const events = controller.update(0, { getTarget });
  assert.equal(events.length, 1);
  assert.equal(events[0].type, HERO_COMBAT_EVENTS.ATTACK);
});

test('alvo em movimento faz a rota ser recalculada para outro vizinho livre', () => {
  const map = openGrid(9, 5);
  const { movement, controller } = createCombat(map, { x: 0, y: 0 });
  let targetCell = { x: 4, y: 0 };
  const getTarget = () => ({ cell: targetCell, alive: true });

  controller.requestAttack('alvo');
  controller.update(0.01, { getTarget });
  assert.equal(movement.isMoving, true);
  assert.deepEqual(movement.cell, { x: 1, y: 0 });
  movement.update(0.02);
  const positionBefore = movement.position;

  targetCell = { x: 6, y: 2 };
  const events = controller.update(0.01, { getTarget });
  assert.equal(events.length, 0);
  assert.deepEqual(movement.position, positionBefore, 'troca de rota sem salto visual');
  const finalCell = movement.remainingCells.at(-1);
  assert.equal(manhattanDistance(finalCell, targetCell), 1, 'novo destino fica adjacente ao alvo');
  assert.deepEqual(finalCell, { x: 6, y: 1 });
  assert.notDeepEqual(finalCell, { x: 4, y: 0 });
});

test('alvo sem rota possível emite unreachable e cancela a ordem', () => {
  const map = gridFromLayout([
    '.....',
    '.###.',
    '.#.#.',
    '.###.',
    '.....',
  ]);
  const { movement, controller } = createCombat(map, { x: 0, y: 0 });
  const target = { cell: { x: 2, y: 2 }, alive: true };
  controller.requestAttack('cercado');
  const events = controller.update(0.01, { getTarget: () => target });
  assert.equal(events.length, 1);
  assert.equal(events[0].type, HERO_COMBAT_EVENTS.UNREACHABLE);
  assert.equal(events[0].targetId, 'cercado');
  assert.equal(controller.isTargeting, false);
  assert.equal(movement.isMoving, false);
});

test('cancelar e alvos inválidos/mortos encerram a ordem sem eventos', () => {
  const map = openGrid(7, 3);
  const { movement, controller } = createCombat(map, { x: 0, y: 0 });

  controller.requestAttack('a');
  assert.equal(controller.cancel(), true);
  assert.equal(controller.cancel(), false);
  assert.equal(controller.update(0.1, { getTarget: () => ({ cell: { x: 2, y: 0 }, alive: true }) }).length, 0);
  assert.equal(movement.isMoving, false);

  controller.requestAttack('a');
  assert.equal(controller.update(0.1, { getTarget: () => null }).length, 0);
  assert.equal(controller.isTargeting, false);

  controller.requestAttack('a');
  assert.equal(controller.update(0.1, { getTarget: () => ({ cell: { x: 2, y: 0 }, alive: false }) }).length, 0);
  assert.equal(controller.isTargeting, false);

  // Alvo sobreposto ao herói não é atacável.
  controller.requestAttack('a');
  assert.equal(controller.update(0.1, { getTarget: () => ({ cell: { x: 0, y: 0 }, alive: true }) }).length, 0);
  assert.equal(controller.isTargeting, false);

  assert.throws(() => controller.requestAttack(''), TypeError);
  assert.throws(() => controller.requestAttack(null), TypeError);
  assert.equal(controller.update(0.1).length, 0, 'sem getTarget não quebra');
  assert.equal(controller.update(-1, { getTarget: () => null }).length, 0);
});

test('rota de aproximação desvia de células ocupadas por outros inimigos', () => {
  const map = openGrid(7, 3);
  const movement = new HeroMovement({ x: 0, y: 1, tileDuration: 0.1 });
  const occupied = { x: 1, y: 1 };
  const controller = new HeroCombatController({
    map,
    movement,
    config: FAST_CONFIG,
    isCellOccupied: (x, y) => x === occupied.x && y === occupied.y,
  });
  const target = { cell: { x: 3, y: 1 }, alive: true };
  controller.requestAttack('alvo');

  const events = [];
  const visited = [];
  for (let i = 0; i < 300; i += 1) {
    events.push(...controller.update(0.02, { getTarget: () => target }));
    movement.update(0.02);
    visited.push({ x: movement.cell.x, y: movement.cell.y });
    if (events.some((event) => event.type === HERO_COMBAT_EVENTS.ATTACK)) break;
  }

  assert.equal(events.some((event) => event.type === HERO_COMBAT_EVENTS.ATTACK), true);
  assert.equal(events.some((event) => event.type === HERO_COMBAT_EVENTS.UNREACHABLE), false);
  assert.equal(
    visited.some((cell) => cell.x === occupied.x && cell.y === occupied.y),
    false,
    'o herói nunca planeja entrar na célula ocupada',
  );
  assert.equal(manhattanDistance(movement.cell, target.cell), 1);
});
