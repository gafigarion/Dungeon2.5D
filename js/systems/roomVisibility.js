/**
 * Visão do herói restrita à sala atual, com memória do mapa (estilo
 * Stoneshard), em lógica pura.
 *
 * Regras:
 * - a sala atual é a sala (`map.getRoomId`) da célula arredondada do herói;
 * - só os pisos da sala atual com linha de visão livre a partir do herói
 *   ficam visíveis; paredes e objetos bloqueiam a linha de visão (a água e
 *   outros pisos decorativos não bloqueiam);
 * - as células imediatamente vizinhas ao herói (inclusive além de uma
 *   passagem entre salas) também são visíveis quando há linha de visão, para
 *   que um inimigo adjacente nunca ataque escondido no escuro;
 * - paredes vizinhas (8 direções) de qualquer piso visível também ficam
 *   visíveis, formando o contorno da sala;
 * - tudo que já esteve visível permanece em memória (`explored`) e pode ser
 *   exibido escurecido; o resto é `unseen` (escuridão total).
 *
 * O módulo não conhece Phaser, DOM, sprites nem câmera. Inimigos, objetos e
 * apresentação são decididos pela cena a partir do estado calculado aqui.
 */

import { cellKey } from './dungeonMap.js';
import { DIRECTION_DELTAS } from './directions.js';
import { hasLineOfSight } from './vision.js';

/** Estados possíveis de uma célula para a visão do herói. */
export const CELL_VISIBILITY = Object.freeze({
  UNSEEN: 'unseen',
  EXPLORED: 'explored',
  VISIBLE: 'visible',
});

/** Rótulo neutro mostrado no cursor/HUD para células ainda não reveladas. */
export const UNSEEN_LABEL = 'Escuridão';

/** Oito vizinhos (ortogonais e diagonais) usados para contorno e proximidade. */
const NEIGHBOR_OFFSETS = Object.freeze([
  Object.freeze({ x: 1, y: 0 }),
  Object.freeze({ x: -1, y: 0 }),
  Object.freeze({ x: 0, y: 1 }),
  Object.freeze({ x: 0, y: -1 }),
  Object.freeze({ x: 1, y: 1 }),
  Object.freeze({ x: 1, y: -1 }),
  Object.freeze({ x: -1, y: 1 }),
  Object.freeze({ x: -1, y: -1 }),
]);

/** Direções ortogonais (SE, SW, NE, NW) para a visão imediata adjacente. */
const ORTHOGONAL_OFFSETS = Object.freeze(
  Object.values(DIRECTION_DELTAS).map((delta) => Object.freeze({ x: delta.x, y: delta.y })),
);

/**
 * A célula bloqueia a linha de visão do herói?
 *
 * Paredes e células ocupadas por objetos (móveis, pilares, caixotes, água
 * decorativa não conta porque não tem `blockedBy`) bloqueiam; a água é piso
 * livre para a visão e não bloqueia.
 *
 * @param {object | null} tile Tile do mapa.
 * @returns {boolean}
 */
export function blocksSight(tile) {
  if (!tile) return true;
  return tile.type === 'wall' || Boolean(tile.blockedBy);
}

/**
 * Linha de visão do herói entre duas células: paredes e objetos bloqueiam o
 * caminho; a água e outros pisos não bloqueiam.
 *
 * @param {import('./dungeonMap.js').DungeonMap} map
 * @param {{x: number, y: number}} from
 * @param {{x: number, y: number}} to
 * @returns {boolean}
 */
export function hasSightLine(map, from, to) {
  if (!map || typeof map.getTile !== 'function') {
    throw new TypeError('hasSightLine: mapa precisa implementar getTile(x, y).');
  }
  if (!from || !to) return false;
  if (!Number.isInteger(from.x) || !Number.isInteger(from.y)) return false;
  if (!Number.isInteger(to.x) || !Number.isInteger(to.y)) return false;
  const transparentGrid = {
    isWalkable(x, y) {
      const tile = map.getTile(x, y);
      return Boolean(tile) && !blocksSight(tile);
    },
  };
  return hasLineOfSight(transparentGrid, from, to);
}

/**
 * Conjunto de células visíveis a partir de uma origem, restrito à sala atual.
 *
 * @param {import('./dungeonMap.js').DungeonMap} map
 * @param {{x: number, y: number}} origin Célula do herói (já arredondada).
 * @returns {{
 *   roomId: string | null,
 *   visible: ReadonlySet<string>,
 *   visibleFloors: ReadonlySet<string>,
 *   visibleWalls: ReadonlySet<string>,
 * }}
 */
export function computeRoomVisibility(map, origin) {
  if (!map || typeof map.getTile !== 'function' || !origin) {
    return {
      roomId: null,
      visible: new Set(),
      visibleFloors: new Set(),
      visibleWalls: new Set(),
    };
  }
  const ox = Math.round(origin.x);
  const oy = Math.round(origin.y);
  const originTile = map.getTile(ox, oy);
  if (!originTile || originTile.type !== 'floor') {
    return {
      roomId: null,
      visible: new Set(),
      visibleFloors: new Set(),
      visibleWalls: new Set(),
    };
  }

  const roomId = typeof map.getRoomId === 'function' ? map.getRoomId(ox, oy) : null;
  const roomTiles =
    roomId !== null && typeof map.getRoomTiles === 'function'
      ? map.getRoomTiles(roomId)
      : null;
  const candidates = roomTiles ?? map.tiles.filter((tile) => tile.type === 'floor');

  const visibleFloors = new Set();
  const visibleWalls = new Set();
  const originCell = { x: ox, y: oy };

  // Pisos da sala atual com linha de visão livre.
  for (const tile of candidates) {
    if (tile.type !== 'floor') continue;
    if (tile.x === ox && tile.y === oy) {
      visibleFloors.add(cellKey(tile.x, tile.y));
      continue;
    }
    if (hasSightLine(map, originCell, { x: tile.x, y: tile.y })) {
      visibleFloors.add(cellKey(tile.x, tile.y));
    }
  }

  // Visão imediata: células ortogonais adjacentes fora da sala atual (passagens
  // abertas) aparecem se houver linha de visão. Evita ataques de inimigos
  // adjacentes invisíveis sem revelar o restante da sala vizinha.
  for (const offset of ORTHOGONAL_OFFSETS) {
    const nx = ox + offset.x;
    const ny = oy + offset.y;
    const key = cellKey(nx, ny);
    if (visibleFloors.has(key)) continue;
    const tile = map.getTile(nx, ny);
    if (!tile || tile.type !== 'floor') continue;
    if (tile.x === ox && tile.y === oy) continue;
    if (hasSightLine(map, originCell, { x: nx, y: ny })) {
      visibleFloors.add(key);
    }
  }

  // Paredes que formam o contorno (8 vizinhas) de qualquer piso visível.
  for (const key of visibleFloors) {
    const [fx, fy] = key.split(',').map(Number);
    for (const offset of NEIGHBOR_OFFSETS) {
      const wx = fx + offset.x;
      const wy = fy + offset.y;
      if (wx === ox && wy === oy) continue;
      const tile = map.getTile(wx, wy);
      if (tile && tile.type === 'wall') visibleWalls.add(cellKey(wx, wy));
    }
  }

  const visible = new Set([...visibleFloors, ...visibleWalls]);
  return { roomId, visible, visibleFloors, visibleWalls };
}

/**
 * Estado mutável e leve de visão do herói: guarda as células visíveis no
 * momento e a memória (`explored`) das células já reveladas. A cena chama
 * `update(origin)` quando o herói muda de célula e consulta `stateAt` para
 * decidir o que desenhar e o que esconder.
 */
export class RoomVision {
  /**
   * @param {import('./dungeonMap.js').DungeonMap} map
   */
  constructor(map) {
    if (!map || typeof map.getTile !== 'function') {
      throw new TypeError('RoomVision: mapa inválido.');
    }
    this.map = map;
    /** Células já reveladas (pisos e paredes) — memória do mapa. */
    this.explored = new Set();
    /** Células visíveis no momento. */
    this.visible = new Set();
    /** Pisos visíveis no momento. */
    this.visibleFloors = new Set();
    /** Paredes visíveis no momento. */
    this.visibleWalls = new Set();
    /** Sala atual (id) ou null. */
    this.roomId = null;
    /** Origem arredondada da última atualização. */
    this.origin = null;
    /** Incrementa a cada mudança de origem; a cena usa para redesenhar. */
    this.revision = 0;
    this._originKey = null;
  }

  /**
   * Recalcula a visão para a célula do herói. Só faz trabalho quando a célula
   * arredondada muda; nesse caso adiciona as células visíveis à memória.
   *
   * @param {{x: number, y: number}} origin Posição lógica (pode ser fracionária).
   * @returns {boolean} true se a origem mudou e a visão foi recalculada.
   */
  update(origin) {
    if (
      !origin ||
      !Number.isFinite(origin.x) ||
      !Number.isFinite(origin.y)
    ) {
      return false;
    }
    const x = Math.round(origin.x);
    const y = Math.round(origin.y);
    const key = cellKey(x, y);
    if (key === this._originKey) return false;

    const result = computeRoomVisibility(this.map, { x, y });
    this.origin = Object.freeze({ x, y });
    this.roomId = result.roomId;
    this.visible = new Set(result.visible);
    this.visibleFloors = new Set(result.visibleFloors);
    this.visibleWalls = new Set(result.visibleWalls);
    for (const cell of this.visible) this.explored.add(cell);
    this._originKey = key;
    this.revision += 1;
    return true;
  }

  /**
   * @param {number} x
   * @param {number} y
   * @returns {boolean}
   */
  isVisible(x, y) {
    return this.visible.has(cellKey(x, y));
  }

  /**
   * @param {number} x
   * @param {number} y
   * @returns {boolean}
   */
  isExplored(x, y) {
    return this.explored.has(cellKey(x, y));
  }

  /**
   * @param {number} x
   * @param {number} y
   * @returns {'visible' | 'explored' | 'unseen'}
   */
  stateAt(x, y) {
    const key = cellKey(x, y);
    if (this.visible.has(key)) return CELL_VISIBILITY.VISIBLE;
    if (this.explored.has(key)) return CELL_VISIBILITY.EXPLORED;
    return CELL_VISIBILITY.UNSEEN;
  }

  /** Limpa a visão e a memória (reinício de cena). */
  reset() {
    this.explored = new Set();
    this.visible = new Set();
    this.visibleFloors = new Set();
    this.visibleWalls = new Set();
    this.roomId = null;
    this.origin = null;
    this._originKey = null;
    this.revision += 1;
  }
}

/**
 * Ajusta um alvo já resolvido por `resolvePointerTarget` à visão do herói:
 * células nunca reveladas escondem nome, tipo e inimigo, mostrando apenas o
 * rótulo neutro de escuridão. Células visíveis ou já exploradas mantêm o
 * rótulo conhecido (o jogador já as viu antes).
 *
 * @param {object} target Alvo de `resolvePointerTarget`.
 * @param {RoomVision} vision
 * @returns {object} Alvo com `visibility` (`visible`/`explored`/`unseen`) e
 *   `hidden` (true apenas para células nunca reveladas).
 */
export function applyVisibilityToTarget(target, vision) {
  if (!target || !vision) return target;
  const cell = target.cell;
  if (!cell) return target;
  const state = vision.stateAt(cell.x, cell.y);
  if (state !== CELL_VISIBILITY.UNSEEN && target.kind !== 'enemy') {
    return { ...target, visibility: state, hidden: false };
  }
  if (state === CELL_VISIBILITY.VISIBLE && target.kind === 'enemy') {
    return { ...target, visibility: state, hidden: false };
  }
  return {
    ...target,
    visibility: CELL_VISIBILITY.UNSEEN,
    hidden: true,
    label: UNSEEN_LABEL,
  };
}
