/**
 * Sistema puro de portas interativas — sem Phaser, DOM ou regras de cena.
 *
 * Regras da porta:
 * - A célula da porta é uma parede `#` — o herói não atravessa por movimento/rota.
 * - A travessia acontece apenas por interação confirmada (prompt de UI).
 * - Lado 'left' → porte LEFT da parede → sprite `wall_porta_0`
 *   (piso visível em (x, y+1), células de interação: (x, y-1) e (x, y+1))
 * - Lado 'right' → porte RIGHT da parede → sprite `wall_porta_1`
 *   (piso visível em (x+1, y), células de interação: (x-1, y) e (x+1, y))
 * - A porta usa WALL_PICK_POLYGON como área de clique (mesma silhueta da parede).
 */

/** Lados possíveis de uma porta. */
export const DOOR_SIDES = Object.freeze({
  LEFT: 'left',
  RIGHT: 'right',
});

/** Sprite de cada lado (verificado contra o catálogo de assets). */
export const DOOR_SPRITES = Object.freeze({
  left: 'wall_porta_0',
  right: 'wall_porta_1',
});

/**
 * Retorna o sprite Phaser de uma porta dado o seu lado.
 * @param {'left'|'right'} side
 * @returns {string} Chave do sprite.
 */
export function getDoorSideSprite(side) {
  return DOOR_SPRITES[side] ?? null;
}

/**
 * Calcula as células de interação de uma porta com base na sua posição e lado.
 *
 * `side === 'left'`: células (x, y-1) e (x, y+1) — a porta se abre no lado esquerdo.
 * `side === 'right'`: células (x-1, y) e (x+1, y) — a porta se abre no lado direito.
 *
 * @param {number} x Coluna da célula da porta (parede).
 * @param {number} y Linha da célula da porta.
 * @param {'left'|'right'} side
 * @returns {{ fromCell: {x:number,y:number}, toCell: {x:number,y:number} }}
 *   `fromCell` = célula onde o herói está para atravessar para o lado oposto.
 *   `toCell` = célula de destino após atravessar.
 */
export function doorSideCells(x, y, side) {
  if (side === DOOR_SIDES.LEFT) {
    return {
      fromCell: { x, y: y + 1 },
      toCell: { x, y: y - 1 },
    };
  }
  // side === 'right'
  return {
    fromCell: { x: x + 1, y },
    toCell: { x: x - 1, y },
  };
}

/**
 * Verifica se o herói está adjacente a uma porta.
 * Estar "adjacente" significa ocupar uma das duas células de interação da porta.
 *
 * @param {number} heroX Coluna atual do herói.
 * @param {number} heroY Linha atual do herói.
 * @param {{x:number,y:number,side:'left'|'right'}} door Porta validada.
 * @returns {boolean}
 */
export function isHeroAdjacentToDoor(heroX, heroY, door) {
  const { fromCell, toCell } = doorSideCells(door.x, door.y, door.side);
  return (
    (heroX === fromCell.x && heroY === fromCell.y) ||
    (heroX === toCell.x && heroY === toCell.y)
  );
}

/**
 * Determina em qual lado da porta (`fromCell` ou `toCell`) o herói está.
 *
 * @param {number} heroX Coluna atual do herói.
 * @param {number} heroY Linha atual do herói.
 * @param {{x:number,y:number,side:'left'|'right'}} door Porta validada.
 * @returns {'from'|'to'|'none'}
 */
export function getDoorHeroSide(heroX, heroY, door) {
  const { fromCell, toCell } = doorSideCells(door.x, door.y, door.side);
  if (heroX === fromCell.x && heroY === fromCell.y) return 'from';
  if (heroX === toCell.x && heroY === toCell.y) return 'to';
  return 'none';
}

/**
 * Avalia o resultado da interação do herói com uma porta.
 *
 * @param {number} heroX Coluna atual do herói.
 * @param {number} heroY Linha atual do herói.
 * @param {{x:number,y:number,side:'left'|'right',enabled:boolean,allowReturn:boolean,label:string}} door Porta.
 * @returns {{reachable: boolean, doorSide: 'from'|'to'|'none', label: string}}
 */
export function getDoorInteractionResult(heroX, heroY, door) {
  const doorSide = getDoorHeroSide(heroX, heroY, door);

  // Determina atividade do bloqueio de retorno
  let label = door.label ?? 'Porta';
  if (!door.allowReturn && doorSide === 'to') {
    label = `${label} (sem retorno)`;
  }
  if (!door.enabled) {
    label = `${label} (bloqueada)`;
  }

  return {
    reachable: doorSide !== 'none',
    doorSide,
    label,
  };
}

/**
 * Valida se uma travessia de porta pode ser executada no atual estado do mapa/herói.
 *
 * @param {{id:string,x:number,y:number,side:'left'|'right',enabled:boolean,allowReturn:boolean}} door Porta.
 * @param {number} heroX Coluna atual do herói.
 * @param {number} heroY Linha atual do herói.
 * @param {{isWalkable: Function, getTile: Function, inBounds: Function, getRoomId: Function}} map DungeonMap.
 * @param {{isOccupied: Function}|null} [extraBlockers] Opcional: cells adicionais a bloquear (ex.: inimigos).
 * @returns {{valid: boolean, reason: string|null, destination: {x:number,y:number}|null, fromSide: 'from'|'to'|null}}
 */
export function canTraverseDoor(door, heroX, heroY, map, extraBlockers = null) {
  // Porta desabilitada
  if (!door.enabled) {
    return { valid: false, reason: 'A porta está bloqueada.', destination: null, fromSide: null };
  }

  // Direção em que o herói atravessa
  const doorSide = getDoorHeroSide(heroX, heroY, door);
  if (doorSide === 'none') {
    return { valid: false, reason: 'O herói não está ao lado desta porta.', destination: null, fromSide: null };
  }

  // Verificar allowReturn para o lado 'to'
  if (doorSide === 'to' && !door.allowReturn) {
    return { valid: false, reason: 'A porta não permite o retorno.', destination: null, fromSide: 'to' };
  }

  // Obter célula de destino (travessia bidirecional: from -> to, to -> from)
  const { fromCell, toCell } = doorSideCells(door.x, door.y, door.side);
  const destination = doorSide === 'from' ? toCell : fromCell;

  // Validar que o destino está dentro do mapa
  if (!map.inBounds(destination.x, destination.y)) {
    return { valid: false, reason: 'O destino está fora do mapa.', destination: null, fromSide: doorSide };
  }

  // Validar piso transitável
  if (!map.isWalkable(destination.x, destination.y)) {
    const tile = map.getTile(destination.x, destination.y);
    if (tile?.type === 'wall') {
      return {
        valid: false,
        reason: 'Há uma parede bloqueando o destino.',
        destination: null,
        fromSide: doorSide,
      };
    }
    if (tile?.blockedBy) {
      return {
        valid: false,
        reason: `Algo está bloqueando a passagem (${tile.blockedBy}).`,
        destination: null,
        fromSide: doorSide,
      };
    }
    return {
      valid: false,
      reason: 'A célula de destino não pode ser ocupada.',
      destination: null,
      fromSide: doorSide,
    };
  }

  // Verificar bloqueadores extras (inimigos vivos, etc.)
  const isOccupied =
    typeof extraBlockers === 'function'
      ? extraBlockers
      : extraBlockers?.isOccupied ?? null;
  if (isOccupied && isOccupied(destination.x, destination.y)) {
    return {
      valid: false,
      reason: 'Um inimigo está ocupando a célula de destino.',
      destination: null,
      fromSide: doorSide,
    };
  }

  return {
    valid: true,
    reason: null,
    destination,
    fromSide: doorSide,
  };
}

/**
 * Retorna um rótulo descritivo para uma porta configurada.
 *
 * @param {{id:string,x:number,y:number,side:'left'|'right',enabled:boolean,allowReturn:boolean,label:string}} door
 * @param {number} [heroX]
 * @param {number} [heroY]
 * @returns {string}
 */
export function describeDoor(door, heroX, heroY) {
  let base = door.label ?? `Porta (${door.id})`;
  if (!door.enabled) return `${base} (bloqueada)`;
  if (heroX !== undefined && heroY !== undefined) {
    const side = getDoorHeroSide(heroX, heroY, door);
    if (side === 'to' && !door.allowReturn) {
      base += ' (sem retorno)';
    }
  }
  return base;
}
