/**
 * Modelo puro da dungeon: valida e interpreta os dados do mapa, responde a
 * consultas de colisão e fornece a grade para o A*. Não depende do Phaser.
 */

import {
  FLOOR_VARIANT_COUNT,
  MAP_LEGEND,
  WALL_VARIANT_COUNT,
} from '../config/mapConfig.js';
import { PROP_TYPES } from '../config/props.js';
import { ENEMY_TYPES } from '../config/enemyConfig.js';
import { DIRECTION_DELTAS } from './directions.js';

/**
 * Gera um inteiro determinístico (0..2^32-1) a partir de coordenadas.
 * Usado para escolher variações visuais de piso/parede sem guardar dados extras.
 *
 * @param {number} x Coluna.
 * @param {number} y Linha.
 * @param {number} salt Sal opcional para variações diferentes.
 * @returns {number} Hash sem sinal.
 */
export function hashCell(x, y, salt = 0) {
  let h = Math.imul(x + 1, 0x9e3779b1) ^ Math.imul(y + 1, 0x85ebca6b) ^ (salt + 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}

/** Chave textual de uma célula, para uso em Sets e Maps. */
export function cellKey(x, y) {
  return `${x},${y}`;
}

export class DungeonMap {
  /**
   * @param {object} data Dados do mapa (id, name, cols, rows, layout[], heroStart, objects[], torches[], enemies[]).
   * @param {{legend?: object, propTypes?: object, enemyTypes?: object}} [options] Sobrescritas para testes.
   */
  constructor(data, { legend = MAP_LEGEND, propTypes = PROP_TYPES, enemyTypes = ENEMY_TYPES } = {}) {
    if (!data || typeof data !== 'object') {
      throw new Error('DungeonMap: dados do mapa ausentes.');
    }
    if (!Number.isInteger(data.cols) || !Number.isInteger(data.rows) || data.cols <= 0 || data.rows <= 0) {
      throw new Error('DungeonMap: cols e rows devem ser inteiros positivos.');
    }
    if (!Array.isArray(data.layout) || data.layout.length !== data.rows) {
      throw new Error(`DungeonMap: esperadas ${data.rows} linhas, recebidas ${Array.isArray(data.layout) ? data.layout.length : 0}.`);
    }

    this.id = data.id ?? 'dungeon';
    this.name = data.name ?? 'Dungeon';
    this.cols = data.cols;
    this.rows = data.rows;
    this.legend = legend;
    this.propTypes = propTypes;
    this.enemyTypes = enemyTypes;
    this._blocked = new Set();
    this.tiles = [];
    this._grid = [];
    this.objects = [];
    this.torches = [];
    this.enemies = [];
    this.exit = null;

    this._parseTiles(data.layout);
    this._placeObjects(data.objects ?? []);
    this._resolveTorches(data.torches ?? []);
    this._resolveHeroStart(data.heroStart);
    this._resolveEnemies(data.enemies ?? []);
    this._freeze();
  }

  /**
   * Interpreta e valida cada caractere do mapa.
   * @param {string[]} rows Linhas do mapa.
   * @private
   */
  _parseTiles(rows) {
    for (let y = 0; y < this.rows; y += 1) {
      const row = rows[y];
      if (typeof row !== 'string' || row.length !== this.cols) {
        throw new Error(
          `DungeonMap: a linha ${y} deve ter ${this.cols} caracteres (tem ${typeof row === 'string' ? row.length : 'tipo inválido'}).`,
        );
      }
      const gridRow = [];
      for (let x = 0; x < this.cols; x += 1) {
        const symbol = row[x];
        const definition = this.legend[symbol];
        if (!definition) {
          throw new Error(`DungeonMap: símbolo desconhecido "${symbol}" em (${x}, ${y}).`);
        }
        const tile = {
          x,
          y,
          symbol,
          type: definition.type,
          walkable: definition.walkable === true,
          decal: definition.decal ?? null,
          wallFeature: definition.wallFeature ?? null,
          isExit: definition.isExit === true,
          floorVariant: hashCell(x, y, 11) % FLOOR_VARIANT_COUNT,
          wallVariant: hashCell(x, y, 29) % WALL_VARIANT_COUNT,
          blockedBy: null,
        };
        if (tile.isExit) {
          if (this.exit) {
            throw new Error(`DungeonMap: mais de um selo de saída (${this.exit.x}, ${this.exit.y}) e (${x}, ${y}).`);
          }
          this.exit = Object.freeze({ x, y });
        }
        gridRow.push(tile);
        this.tiles.push(tile);
      }
      this._grid.push(gridRow);
    }
  }

  /**
   * Posiciona objetos de cenário e marca as células bloqueadas por eles.
   * @param {Array<{type: string, x: number, y: number}>} placements
   * @private
   */
  _placeObjects(placements) {
    if (!Array.isArray(placements)) {
      throw new Error('DungeonMap: "objects" deve ser uma lista.');
    }
    placements.forEach((placement, index) => {
      const definition = this.propTypes[placement.type];
      if (!definition) {
        throw new Error(`DungeonMap: tipo de objeto desconhecido "${placement.type}" (índice ${index}).`);
      }
      if (!Number.isInteger(placement.x) || !Number.isInteger(placement.y)) {
        throw new Error(`DungeonMap: objeto "${placement.type}" com coordenadas inválidas.`);
      }

      const cells = definition.footprint.map((offset) => ({
        x: placement.x + offset.dx,
        y: placement.y + offset.dy,
      }));

      for (const cell of cells) {
        const tile = this.getTile(cell.x, cell.y);
        if (!tile) {
          throw new Error(`DungeonMap: objeto "${placement.type}" em (${placement.x}, ${placement.y}) sai do mapa.`);
        }
        if (tile.type !== 'floor') {
          throw new Error(`DungeonMap: objeto "${placement.type}" em (${placement.x}, ${placement.y}) precisa ficar sobre piso.`);
        }
        if (this._blocked.has(cellKey(cell.x, cell.y))) {
          throw new Error(`DungeonMap: objetos sobrepostos em (${cell.x}, ${cell.y}).`);
        }
        if (tile.isExit) {
          throw new Error(`DungeonMap: objeto "${placement.type}" não pode cobrir o selo de saída em (${cell.x}, ${cell.y}).`);
        }
      }

      cells.forEach((cell, cellIndex) => {
        this._blocked.add(cellKey(cell.x, cell.y));
        this.getTile(cell.x, cell.y).blockedBy = placement.type;
        cells[cellIndex] = Object.freeze(cell);
      });

      this.objects.push(
        Object.freeze({
          id: `${placement.type}-${index}`,
          type: placement.type,
          x: placement.x,
          y: placement.y,
          cells: Object.freeze(cells),
          definition,
          depthOffset: definition.depthOffset ?? 0,
        }),
      );
    });
  }

  /**
   * Valida as tochas e descobre em qual face da parede cada uma aparece.
   * @param {Array<{x: number, y: number, side?: string}>} torches
   * @private
   */
  _resolveTorches(torches) {
    if (!Array.isArray(torches)) {
      throw new Error('DungeonMap: "torches" deve ser uma lista.');
    }
    const used = new Set();
    for (const torch of torches) {
      const tile = this.getTile(torch.x, torch.y);
      if (!tile || tile.type !== 'wall') {
        throw new Error(`DungeonMap: tocha em (${torch.x}, ${torch.y}) precisa estar sobre uma parede.`);
      }
      const floorBelow = this.getTile(torch.x, torch.y + 1)?.type === 'floor';
      const floorRight = this.getTile(torch.x + 1, torch.y)?.type === 'floor';

      let side = torch.side ?? null;
      if (side && side !== 'left' && side !== 'right') {
        throw new Error(`DungeonMap: lado de tocha inválido "${side}" em (${torch.x}, ${torch.y}).`);
      }
      if (!side) {
        if (floorBelow) side = 'left';
        else if (floorRight) side = 'right';
      }
      const sideIsVisible = side === 'left' ? floorBelow : side === 'right' ? floorRight : false;
      if (!sideIsVisible) {
        throw new Error(`DungeonMap: tocha em (${torch.x}, ${torch.y}) não tem piso visível na face escolhida.`);
      }
      const key = `${torch.x},${torch.y},${side}`;
      if (used.has(key)) {
        throw new Error(`DungeonMap: tocha duplicada em (${torch.x}, ${torch.y}).`);
      }
      used.add(key);
      this.torches.push(Object.freeze({ x: torch.x, y: torch.y, side }));
    }
  }

  /**
   * Valida a posição inicial do herói.
   * @param {{x: number, y: number, facing?: string}} heroStart
   * @private
   */
  _resolveHeroStart(heroStart) {
    if (!heroStart || !Number.isInteger(heroStart.x) || !Number.isInteger(heroStart.y)) {
      throw new Error('DungeonMap: heroStart ausente ou inválido.');
    }
    if (!this.isWalkable(heroStart.x, heroStart.y)) {
      throw new Error(`DungeonMap: heroStart (${heroStart.x}, ${heroStart.y}) não é um piso livre.`);
    }
    const facing = heroStart.facing ?? 'se';
    if (!DIRECTION_DELTAS[facing]) {
      throw new Error(`DungeonMap: direção inicial inválida "${facing}".`);
    }
    this.heroStart = Object.freeze({ x: heroStart.x, y: heroStart.y, facing });
  }

  /**
   * Valida os inimigos iniciais e seus pontos de patrulha.
   *
   * Cada inimigo precisa começar sobre um piso livre (sem parede/objeto) e
   * fora da célula inicial do herói. Os pontos de patrulha também precisam
   * ficar sobre piso livre e dentro do mapa.
   *
   * @param {Array<{type: string, x: number, y: number, facing?: string, patrol?: Array<{x: number, y: number}>}>} enemies
   * @private
   */
  _resolveEnemies(enemies) {
    if (!Array.isArray(enemies)) {
      throw new Error('DungeonMap: "enemies" deve ser uma lista.');
    }
    const usedStarts = new Set();
    enemies.forEach((enemy, index) => {
      const definition = this.enemyTypes[enemy?.type];
      if (!definition) {
        throw new Error(`DungeonMap: tipo de inimigo desconhecido "${enemy?.type}" (índice ${index}).`);
      }
      if (!Number.isInteger(enemy.x) || !Number.isInteger(enemy.y)) {
        throw new Error(`DungeonMap: inimigo "${enemy.type}" com coordenadas inválidas.`);
      }
      if (!this.isWalkable(enemy.x, enemy.y)) {
        throw new Error(`DungeonMap: inimigo "${enemy.type}" em (${enemy.x}, ${enemy.y}) precisa ficar sobre um piso livre.`);
      }
      if (enemy.x === this.heroStart.x && enemy.y === this.heroStart.y) {
        throw new Error(`DungeonMap: inimigo "${enemy.type}" não pode começar sobre o herói em (${enemy.x}, ${enemy.y}).`);
      }
      const startKey = cellKey(enemy.x, enemy.y);
      if (usedStarts.has(startKey)) {
        throw new Error(`DungeonMap: inimigos sobrepostos em (${enemy.x}, ${enemy.y}).`);
      }
      usedStarts.add(startKey);

      const facing = enemy.facing ?? 'se';
      if (!DIRECTION_DELTAS[facing]) {
        throw new Error(`DungeonMap: direção inicial inválida "${facing}" para o inimigo em (${enemy.x}, ${enemy.y}).`);
      }

      const patrolInput = enemy.patrol ?? [];
      if (!Array.isArray(patrolInput)) {
        throw new Error(`DungeonMap: "patrol" do inimigo em (${enemy.x}, ${enemy.y}) deve ser uma lista.`);
      }
      const patrol = patrolInput.map((point, patrolIndex) => {
        if (!point || !Number.isInteger(point.x) || !Number.isInteger(point.y)) {
          throw new Error(`DungeonMap: ponto de patrulha inválido (${patrolIndex}) do inimigo em (${enemy.x}, ${enemy.y}).`);
        }
        if (!this.isWalkable(point.x, point.y)) {
          throw new Error(`DungeonMap: ponto de patrulha (${point.x}, ${point.y}) do inimigo em (${enemy.x}, ${enemy.y}) precisa ficar sobre piso livre.`);
        }
        return Object.freeze({ x: point.x, y: point.y });
      });

      this.enemies.push(Object.freeze({
        id: `${enemy.type}-${index}`,
        type: enemy.type,
        x: enemy.x,
        y: enemy.y,
        facing,
        patrol: Object.freeze(patrol),
        definition,
      }));
    });
  }

  /** Congela as estruturas públicas para evitar alterações acidentais. @private */
  _freeze() {
    this._grid.forEach((row) => Object.freeze(row));
    this.tiles.forEach((tile) => Object.freeze(tile));
    Object.freeze(this._grid);
    Object.freeze(this.tiles);
    Object.freeze(this.objects);
    Object.freeze(this.torches);
    Object.freeze(this.enemies);
  }

  /**
   * Verifica se as coordenadas estão dentro dos limites do mapa.
   * @param {number} x Coluna.
   * @param {number} y Linha.
   * @returns {boolean}
   */
  inBounds(x, y) {
    return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x < this.cols && y >= 0 && y < this.rows;
  }

  /**
   * Retorna os dados da célula ou null se estiver fora do mapa.
   * @param {number} x Coluna.
   * @param {number} y Linha.
   * @returns {object | null}
   */
  getTile(x, y) {
    if (!this.inBounds(x, y)) return null;
    return this._grid[y][x];
  }

  /**
   * A célula pode ser ocupada pelo herói? (piso, dentro do mapa e sem objeto)
   * @param {number} x Coluna.
   * @param {number} y Linha.
   * @returns {boolean}
   */
  isWalkable(x, y) {
    const tile = this.getTile(x, y);
    return Boolean(tile && tile.type === 'floor' && !this._blocked.has(cellKey(x, y)));
  }

  /**
   * A célula existe e está bloqueada? (parede, objeto ou fora do mapa)
   * @param {number} x Coluna.
   * @param {number} y Linha.
   * @returns {boolean}
   */
  isBlocked(x, y) {
    return !this.isWalkable(x, y);
  }

  /**
   * Vizinhos ortogonais livres de uma célula, na ordem SE, SW, NE, NW.
   * @param {number} x Coluna.
   * @param {number} y Linha.
   * @returns {Array<{x: number, y: number}>}
   */
  getWalkableNeighbors(x, y) {
    const neighbors = [];
    for (const delta of Object.values(DIRECTION_DELTAS)) {
      const nx = x + delta.x;
      const ny = y + delta.y;
      if (this.isWalkable(nx, ny)) neighbors.push({ x: nx, y: ny });
    }
    return neighbors;
  }
}
