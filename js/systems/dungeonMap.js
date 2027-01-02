/**
 * Modelo puro da dungeon: valida e interpreta os dados do mapa, responde a
 * consultas de colisão e fornece a grade para o A*. Não depende do Phaser.
 */

import {
  FLOOR_VARIANT_COUNT,
  MAP_LEGEND,
  WALL_VARIANT_COUNT,
} from '../config/mapConfig.js';
import { PROP_TYPES, RAIL_JOIN_BITS } from '../config/props.js';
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
    this.rails = [];
    this.torches = [];
    this.lanterns = [];
    this.enemies = [];
    this.doors = [];
    this._doorById = new Map();
    this._doorByCell = new Map();
    this.exit = null;
    this.rooms = [];
    this._roomByCell = new Map();
    this._roomTiles = new Map();
    this._roomById = new Map();

    this._parseTiles(data.layout);
    this._resolveRooms(data.rooms ?? null);
    this._resolveRails(data.rails ?? []);
    this._placeObjects(data.objects ?? []);
    this._resolveTorches(data.torches ?? []);
    this._resolveLanterns(data.lanterns ?? []);
    this._resolveDoors(data.doors ?? []);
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
   * Valida a partição opcional de salas/corredores usada pela visão do herói.
   *
   * Cada célula de piso deve pertencer a exatamente uma sala; retângulos de
   * salas não podem cobrir paredes, sair do mapa ou se sobrepor. Quando o mapa
   * não declara `rooms`, a visão do herói usa um único ambiente derivado de
   * todos os pisos (ver `roomVisibility.js`).
   *
   * @param {Array<{id: string, name?: string, rects: Array<{x: number, y: number, w: number, h: number}>}> | null} rooms
   * @private
   */
  _resolveRooms(rooms) {
    if (rooms === null || rooms === undefined) return;
    if (!Array.isArray(rooms)) {
      throw new Error('DungeonMap: "rooms" deve ser uma lista.');
    }
    rooms.forEach((room, index) => {
      if (!room || typeof room.id !== 'string' || room.id.trim().length === 0) {
        throw new Error(`DungeonMap: sala sem id válido (índice ${index}).`);
      }
      if (this._roomById.has(room.id)) {
        throw new Error(`DungeonMap: sala duplicada "${room.id}".`);
      }
      if (!Array.isArray(room.rects) || room.rects.length === 0) {
        throw new Error(`DungeonMap: a sala "${room.id}" precisa declarar ao menos um retângulo.`);
      }
      const tiles = [];
      const rects = room.rects.map((rect, rectIndex) => {
        const valid =
          rect &&
          Number.isInteger(rect.x) &&
          Number.isInteger(rect.y) &&
          Number.isInteger(rect.w) &&
          Number.isInteger(rect.h) &&
          rect.w > 0 &&
          rect.h > 0;
        if (!valid) {
          throw new Error(`DungeonMap: retângulo inválido (${rectIndex}) na sala "${room.id}".`);
        }
        for (let y = rect.y; y < rect.y + rect.h; y += 1) {
          for (let x = rect.x; x < rect.x + rect.w; x += 1) {
            const tile = this.getTile(x, y);
            if (!tile) {
              throw new Error(`DungeonMap: a sala "${room.id}" sai do mapa em (${x}, ${y}).`);
            }
            if (tile.type !== 'floor') {
              throw new Error(`DungeonMap: a sala "${room.id}" cobre uma parede em (${x}, ${y}).`);
            }
            const key = cellKey(x, y);
            if (this._roomByCell.has(key)) {
              throw new Error(
                `DungeonMap: salas sobrepostas em (${x}, ${y}) ("${this._roomByCell.get(key)}" e "${room.id}").`,
              );
            }
            this._roomByCell.set(key, room.id);
            tiles.push(tile);
          }
        }
        return Object.freeze({ x: rect.x, y: rect.y, w: rect.w, h: rect.h });
      });
      const resolved = Object.freeze({
        id: room.id,
        name: typeof room.name === 'string' && room.name.trim().length > 0 ? room.name : room.id,
        rects: Object.freeze(rects),
      });
      this.rooms.push(resolved);
      this._roomById.set(room.id, resolved);
      this._roomTiles.set(room.id, Object.freeze(tiles));
    });

    for (const tile of this.tiles) {
      if (tile.type === 'floor' && !this._roomByCell.has(cellKey(tile.x, tile.y))) {
        throw new Error(`DungeonMap: piso em (${tile.x}, ${tile.y}) fora de qualquer sala.`);
      }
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
   * Valida os trilhos (puramente visuais) e calcula as conexões NE/SE/SW/NW
   * de cada peça a partir dos vizinhos presentes em `rails`.
   * @param {Array<{x: number, y: number}>} rails
   * @private
   */
  _resolveRails(rails) {
    if (!Array.isArray(rails)) {
      throw new Error('DungeonMap: "rails" deve ser uma lista.');
    }
    const used = new Set();
    const cells = [];
    for (const rail of rails) {
      if (!rail || !Number.isInteger(rail.x) || !Number.isInteger(rail.y)) {
        throw new Error('DungeonMap: trilho com coordenadas inválidas.');
      }
      const key = cellKey(rail.x, rail.y);
      if (used.has(key)) {
        throw new Error(`DungeonMap: trilhos sobrepostos em (${rail.x}, ${rail.y}).`);
      }
      const tile = this.getTile(rail.x, rail.y);
      if (!tile) {
        throw new Error(`DungeonMap: trilho em (${rail.x}, ${rail.y}) sai do mapa.`);
      }
      if (tile.type !== 'floor') {
        throw new Error(`DungeonMap: trilho em (${rail.x}, ${rail.y}) precisa ficar sobre piso.`);
      }
      if (tile.isExit) {
        throw new Error(`DungeonMap: trilho não pode cobrir o selo de saída em (${rail.x}, ${rail.y}).`);
      }
      used.add(key);
      cells.push({ x: rail.x, y: rail.y });
    }

    this.rails = cells.map(({ x, y }) => {
      let joins = 0;
      for (const [direction, delta] of Object.entries(DIRECTION_DELTAS)) {
        if (used.has(cellKey(x + delta.x, y + delta.y))) {
          joins |= RAIL_JOIN_BITS[direction];
        }
      }
      if (joins === 0) {
        throw new Error(`DungeonMap: trilho em (${x}, ${y}) precisa conectar a pelo menos um vizinho.`);
      }
      return Object.freeze({ x, y, joins });
    });
  }

  /**
   * Valida as tochas e descobre em qual face da parede cada uma aparece.
   * @param {Array<{x: number, y: number, side?: string}>} torches
   * @private
   */
  _resolveTorches(torches) {
    this.torches = this._resolveWallAttachments(torches, {
      field: 'torches',
      label: 'tocha',
    });
  }

  /**
   * Valida as lanternas de parede (mesma regra de face visível das tochas).
   * @param {Array<{x: number, y: number, side?: string}>} lanterns
   * @private
   */
  _resolveLanterns(lanterns) {
    this.lanterns = this._resolveWallAttachments(lanterns, {
      field: 'lanterns',
      label: 'lanterna',
    });
  }

  /**
   * Resolve itens presos a paredes (tochas/lanternas): valida parede simples,
   * face com piso visível e duplicidade, escolhendo o lado automaticamente.
   * @param {Array<{x: number, y: number, side?: string}>} items
   * @param {{field: string, label: string}} options
   * @returns {Array<{x: number, y: number, side: 'left' | 'right'}>}
   * @private
   */
  _resolveWallAttachments(items, { field, label }) {
    if (!Array.isArray(items)) {
      throw new Error(`DungeonMap: "${field}" deve ser uma lista.`);
    }
    const used = new Set();
    const resolved = [];
    for (const item of items) {
      if (!item || !Number.isInteger(item.x) || !Number.isInteger(item.y)) {
        throw new Error(`DungeonMap: ${label} com coordenadas inválidas.`);
      }
      const tile = this.getTile(item.x, item.y);
      if (!tile || tile.type !== 'wall') {
        throw new Error(`DungeonMap: ${label} em (${item.x}, ${item.y}) precisa estar sobre uma parede.`);
      }
      const floorBelow = this.getTile(item.x, item.y + 1)?.type === 'floor';
      const floorRight = this.getTile(item.x + 1, item.y)?.type === 'floor';

      let side = item.side ?? null;
      if (side && side !== 'left' && side !== 'right') {
        throw new Error(`DungeonMap: lado de ${label} inválido "${side}" em (${item.x}, ${item.y}).`);
      }
      if (!side) {
        if (floorBelow) side = 'left';
        else if (floorRight) side = 'right';
      }
      const sideIsVisible = side === 'left' ? floorBelow : side === 'right' ? floorRight : false;
      if (!sideIsVisible) {
        throw new Error(`DungeonMap: ${label} em (${item.x}, ${item.y}) não tem piso visível na face escolhida.`);
      }
      const key = `${item.x},${item.y},${side}`;
      if (used.has(key)) {
        throw new Error(`DungeonMap: ${label} duplicada em (${item.x}, ${item.y}).`);
      }
      used.add(key);
      resolved.push(Object.freeze({ x: item.x, y: item.y, side }));
    }
    return resolved;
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
    Object.freeze(this.rails);
    Object.freeze(this.torches);
    Object.freeze(this.lanterns);
    Object.freeze(this.enemies);
    Object.freeze(this.doors);
    Object.freeze(this.rooms);
  }

  /**
   * Identificador da sala que contém a célula (ou null para paredes, células
   * fora do mapa ou mapas sem partição explícita).
   *
   * @param {number} x Coluna.
   * @param {number} y Linha.
   * @returns {string | null}
   */
  getRoomId(x, y) {
    if (!this.inBounds(x, y)) return null;
    return this._roomByCell.get(cellKey(x, y)) ?? null;
  }

  /**
   * Retângulos e metadados de uma sala pelo id.
   *
   * @param {string} roomId
   * @returns {{id: string, name: string, rects: Array<{x: number, y: number, w: number, h: number}>} | null}
   */
  getRoom(roomId) {
    return this._roomById.get(roomId) ?? null;
  }

  /**
   * Tiles de piso pertencentes a uma sala (lista congelada) ou null.
   *
   * @param {string} roomId
   * @returns {ReadonlyArray<object> | null}
   */
  getRoomTiles(roomId) {
    return this._roomTiles.get(roomId) ?? null;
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
   * Valida e armazena as portas interativas. Cada porta é uma parede simples `#`
   * com um sprite especial. Células adjacentes (deInteraction) são pisos
   * transitáveis pertencentes a salas e são validadas como parte da porta.
   *
   * @param {Array<{id:string,x:number,y:number,side:'left'|'right',sprite?:string,enabled?:boolean,allowReturn?:boolean,label?:string}>} doors
   * @private
   */
  _resolveDoors(doors) {
    if (!Array.isArray(doors)) return;
    const seenIds = new Set();
    const seenCells = new Set();

    for (const door of doors) {
      // Id único
      if (!door.id || typeof door.id !== 'string' || door.id.trim().length === 0) {
        throw new Error(`DungeonMap: porta sem id válido.`);
      }
      if (seenIds.has(door.id)) {
        throw new Error(`DungeonMap: porta duplicada "${door.id}".`);
      }
      seenIds.add(door.id);

      // Posição e tipo de parede
      if (!Number.isInteger(door.x) || !Number.isInteger(door.y)) {
        throw new Error(`DungeonMap: porta "${door.id}" com coordenadas inválidas.`);
      }
      const wallTile = this.getTile(door.x, door.y);
      if (!wallTile || wallTile.type !== 'wall') {
        throw new Error(`DungeonMap: porta "${door.id}" em (${door.x},${door.y}) precisa estar sobre uma parede.`);
      }
      if (wallTile.wallFeature != null) {
        throw new Error(`DungeonMap: porta "${door.id}" não pode estar sobre grade/portal (wallFeature já definido).`);
      }
      const cellKeyStr = `${door.x},${door.y}`;
      if (seenCells.has(cellKeyStr)) {
        throw new Error(`DungeonMap: porta sobreposta em (${door.x}, ${door.y}).`);
      }
      seenCells.add(cellKeyStr);

      // Lado
      const side = door.side === 'left' || door.side === 'right' ? door.side : null;
      if (!side) {
        throw new Error(`DungeonMap: porta "${door.id}" lado inválido "${door.side}".`);
      }

      // Sprite coerente com o lado
      const expectedSprite = 'wall_porta_0';
      const expectedSpriteR = 'wall_porta_1';
      const sprite = door.sprite || null;
      if (sprite && sprite !== (side === 'left' ? expectedSprite : expectedSpriteR)) {
        throw new Error(`DungeonMap: porta "${door.id}" sprite inconsistente com lado.`);
      }
      const resolvedSprite = sprite || (side === 'left' ? expectedSprite : expectedSpriteR);

      // Células de interação
      const { fromCell, toCell } = side === 'left'
        ? { fromCell: { x: door.x, y: door.y + 1 }, toCell: { x: door.x, y: door.y - 1 } }
        : { fromCell: { x: door.x + 1, y: door.y }, toCell: { x: door.x - 1, y: door.y } };

      for (const cell of [fromCell, toCell]) {
        const tile = this.getTile(cell.x, cell.y);
        if (!tile || tile.type !== 'floor') {
          throw new Error(`DungeonMap: porta "${door.id}" célula adjacente (${cell.x},${cell.y}) não é piso.`);
        }
        if (!tile.walkable) {
          throw new Error(`DungeonMap: porta "${door.id}" célula adjacente (${cell.x},${cell.y}) não é transitável.`);
        }
        if (!this.getRoomId(cell.x, cell.y)) {
          throw new Error(`DungeonMap: porta "${door.id}" célula adjacente (${cell.x},${cell.y}) não pertence a uma sala.`);
        }
      }

      // Configurações booleanas
      const enabled = door.enabled !== undefined ? Boolean(door.enabled) : true;
      const allowReturn = door.allowReturn !== undefined ? Boolean(door.allowReturn) : true;
      const label = door.label || 'Porta';

      const resolvedDoor = Object.freeze({
        id: door.id,
        x: door.x,
        y: door.y,
        side,
        sprite: resolvedSprite,
        enabled,
        allowReturn,
        label,
        fromCell: Object.freeze(fromCell),
        toCell: Object.freeze(toCell),
      });

      this.doors.push(resolvedDoor);
      this._doorById.set(door.id, resolvedDoor);
      this._doorByCell.set(`${door.x},${door.y}`, resolvedDoor);
    }
  }

  /**
   * Retorna a porta posicionada em uma célula de parede, ou null.
   *
   * @param {number} x Coluna.
   * @param {number} y Linha.
   * @returns {object | null}
   */
  getDoorAt(x, y) {
    return this._doorByCell.get(`${x},${y}`) ?? null;
  }

  /**
   * Retorna uma porta pelo seu id, ou null.
   *
   * @param {string} id
   * @returns {object | null}
   */
  getDoorById(id) {
    return this._doorById.get(id) ?? null;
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
   * A célula pode ser ocupada pelo herói? (piso transitável, dentro do mapa,
   * sem objeto e respeitando o `walkable` do símbolo — a água, por exemplo, é
   * piso decorativo não transitável)
   * @param {number} x Coluna.
   * @param {number} y Linha.
   * @returns {boolean}
   */
  isWalkable(x, y) {
    const tile = this.getTile(x, y);
    return Boolean(
      tile &&
        tile.type === 'floor' &&
        tile.walkable === true &&
        !this._blocked.has(cellKey(x, y)),
    );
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
