/**
 * Monta o "modelo de cena" (lista de desenhos com posição, textura e
 * profundidade) e as áreas de clique a partir do DungeonMap.
 *
 * Tudo aqui é puro: não importa o Phaser e pode ser testado com Node.
 * A DungeonScene apenas percorre as listas e cria os GameObjects.
 */

import { DEPTH_LAYERS, DEPTH_STEP } from "../config/gridConfig.js";
import {
  depthKey,
  gridToWorld,
  isPointInPolygon,
  worldToGrid,
} from "./isoMath.js";
import { TILE_LABELS } from "../config/mapConfig.js";
import { railOriginY, railTextureKey } from "../config/props.js";
import {
  LANTERN_LAYOUT,
  PORTAL_LAYOUT,
  TORCH_LAYOUT,
  WALL_PICK_POLYGON,
} from "../config/sceneConfig.js";

/**
 * Profundidade de um objeto com volume (parede, tocha, prop, herói) na célula.
 *
 * @param {number} x Coluna lógica.
 * @param {number} y Linha lógica.
 * @param {number} layer Camada dentro da célula (ver DEPTH_LAYERS).
 * @returns {number} Valor de profundidade para GameObject.setDepth.
 */
export function cellDepth(x, y, layer) {
  return depthKey(x, y) * DEPTH_STEP + layer;
}

/**
 * Textura da parede de acordo com a feição especial da célula.
 *
 * @param {{wallFeature: string | null, wallVariant: number}} tile
 * @returns {string} Chave da textura.
 */
export function wallTextureFor(tile) {
  if (tile.wallFeature === "gate") return "wall_gate";
  if (tile.wallFeature === "portal") return "wall_portal";
  return `wall_block_${tile.wallVariant}`;
}

/**
 * Ponto do mundo onde a tocha fica presa na parede.
 *
 * @param {{x: number, y: number, side: 'left' | 'right'}} torch
 * @returns {{x: number, y: number}} Centro da célula da parede e ponto da face.
 */
export function torchAnchor(torch) {
  const wallCenter = gridToWorld(torch.x, torch.y);
  const sign = torch.side === "left" ? -1 : 1;
  return {
    wallCenter,
    point: {
      x: wallCenter.x + sign * TORCH_LAYOUT.faceOffsetX,
      y: wallCenter.y + TORCH_LAYOUT.faceOffsetY,
    },
  };
}

/**
 * Constrói todas as listas de desenho da dungeon.
 *
 * @param {import('./dungeonMap.js').DungeonMap} map Mapa já validado.
 * @returns {{floors: Array, decals: Array, rails: Array, walls: Array, props: Array, torches: Array, lanterns: Array, portals: Array, doors: Array}}
 */
export function buildSceneModel(map) {
  const floors = [];
  const decals = [];
  const rails = [];
  const walls = [];
  const props = [];
  const torches = [];
  const lanterns = [];
  const portals = [];
  const doors = [];

  for (const tile of map.tiles) {
    const center = gridToWorld(tile.x, tile.y);
    if (tile.type === "floor") {
      floors.push({
        x: center.x,
        y: center.y,
        tileX: tile.x,
        tileY: tile.y,
        texture: `floor_${tile.floorVariant}`,
        depth: DEPTH_LAYERS.FLOOR,
      });
      if (tile.decal) {
        decals.push({
          x: center.x,
          y: center.y,
          tileX: tile.x,
          tileY: tile.y,
          texture: `decal_${tile.decal}`,
          depth: DEPTH_LAYERS.DECAL,
        });
      }
      continue;
    }

    if (map.getDoorAt?.(tile.x, tile.y)) {
      continue;
    }

    const baseDepth = cellDepth(tile.x, tile.y, 0);
    walls.push({
      x: center.x,
      y: center.y,
      tileX: tile.x,
      tileY: tile.y,
      texture: wallTextureFor(tile),
      feature: tile.wallFeature,
      depth: baseDepth + DEPTH_LAYERS.WALL,
    });

    if (tile.wallFeature === "portal") {
      portals.push({
        x: center.x + PORTAL_LAYOUT.glowOffsetX,
        y: center.y + PORTAL_LAYOUT.glowOffsetY,
        tileX: tile.x,
        tileY: tile.y,
        texture: "fx_portal_glow",
        originX: PORTAL_LAYOUT.glowOriginX,
        originY: PORTAL_LAYOUT.glowOriginY,
        alpha: PORTAL_LAYOUT.glowAlpha,
        scale: PORTAL_LAYOUT.glowScale,
        depth: baseDepth + DEPTH_LAYERS.PORTAL_GLOW,
      });
    }
  }

  for (const rail of map.rails) {
    const center = gridToWorld(rail.x, rail.y);
    rails.push({
      x: center.x,
      y: center.y,
      tileX: rail.x,
      tileY: rail.y,
      joins: rail.joins,
      texture: railTextureKey(rail.joins),
      originX: 0.5,
      originY: railOriginY(rail.joins),
      depth: DEPTH_LAYERS.FLOOR_OVERLAY,
    });
  }

  for (const object of map.objects) {
    const anchor = gridToWorld(object.x, object.y);
    const definition = object.definition;
    const frontCellSum = object.cells.reduce(
      (sum, cell) => Math.max(sum, cell.x + cell.y),
      0,
    );
    props.push({
      id: object.id,
      type: object.type,
      x: anchor.x,
      y: anchor.y,
      tileX: object.x,
      tileY: object.y,
      texture: definition.texture,
      animation: definition.animation ?? null,
      originX: definition.originX,
      originY: definition.originY,
      depth:
        frontCellSum * DEPTH_STEP +
        DEPTH_LAYERS.PROP +
        (object.depthOffset ?? 0),
      // Escala configurada individualmente
      scale: definition.scale ?? 1,
    });
  }

  for (const torch of map.torches) {
    const { point } = torchAnchor(torch);
    const baseDepth = cellDepth(torch.x, torch.y, 0);
    torches.push({
      tileX: torch.x,
      tileY: torch.y,
      side: torch.side,
      pointX: point.x,
      pointY: point.y,
      glow: {
        x: point.x,
        y: point.y + TORCH_LAYOUT.glowOffsetY,
        originX: TORCH_LAYOUT.glowOriginX,
        originY: TORCH_LAYOUT.glowOriginY,
        alpha: TORCH_LAYOUT.glowAlpha,
        scale: TORCH_LAYOUT.glowScale,
        depth: baseDepth + DEPTH_LAYERS.TORCH_GLOW,
      },
      sconce: {
        x: point.x,
        y: point.y + TORCH_LAYOUT.sconceOffsetY,
        originX: TORCH_LAYOUT.sconceOriginX,
        originY: TORCH_LAYOUT.sconceOriginY,
        depth: baseDepth + DEPTH_LAYERS.TORCH_SCONCE,
      },
      flame: {
        x: point.x,
        y: point.y + TORCH_LAYOUT.flameOffsetY,
        originX: TORCH_LAYOUT.flameOriginX,
        originY: TORCH_LAYOUT.flameOriginY,
        depth: baseDepth + DEPTH_LAYERS.TORCH_FLAME,
      },
    });
  }

  for (const lantern of map.lanterns) {
    const center = gridToWorld(lantern.x, lantern.y);
    lanterns.push({
      tileX: lantern.x,
      tileY: lantern.y,
      side: lantern.side,
      x: center.x,
      y: center.y + LANTERN_LAYOUT.offsetY,
      texture: "prop_lantern",
      originX: LANTERN_LAYOUT.originX,
      originY: LANTERN_LAYOUT.originY,
      flipX: lantern.side === "left",
      animation: LANTERN_LAYOUT.animation,
      depth: cellDepth(lantern.x, lantern.y, DEPTH_LAYERS.LANTERN),
    });
  }

  // Portas: sprites de parede com sprite especial
  for (const door of map.doors) {
    const center = gridToWorld(door.x, door.y);
    doors.push({
      x: center.x,
      y: center.y,
      tileX: door.x,
      tileY: door.y,
      side: door.side,
      texture: door.sprite,
      depth: cellDepth(door.x, door.y, DEPTH_LAYERS.WALL),
    });
  }

  return { floors, decals, rails, walls, props, torches, lanterns, portals, doors };
}

/**
 * Cria as áreas de clique (paredes e objetos) em coordenadas do mundo.
 * As formas acompanham a silhueta visível da arte (polígonos) para não
 * capturar cliques de pisos vizinhos. A ordem retornada não importa:
 * `findPickableAt` ordena por profundidade.
 *
 * @param {import('./dungeonMap.js').DungeonMap} map Mapa já validado.
 * @returns {Array<{kind: 'wall'|'prop', tileX: number, tileY: number, label: string, depth: number, shape: object}>}
 */
export function buildPickables(map) {
  const pickables = [];

  // Portas: adicionadas ANTES das paredes para capturar cliques com a mesma profundidade
  for (const door of map.doors) {
    const center = gridToWorld(door.x, door.y);
    pickables.push({
      kind: "door",
      doorId: door.id,
      tileX: door.x,
      tileY: door.y,
      label: door.label || "Porta",
      depth: cellDepth(door.x, door.y, DEPTH_LAYERS.WALL),
      shape: {
        type: "polygon",
        points: WALL_PICK_POLYGON.map((point) => ({
          x: center.x + point.x,
          y: center.y + point.y,
        })),
      },
    });
  }

  for (const tile of map.tiles) {
    if (tile.type !== "wall") continue;
    if (map.getDoorAt?.(tile.x, tile.y)) continue;
    const center = gridToWorld(tile.x, tile.y);
    let label = TILE_LABELS.wall;
    if (tile.wallFeature === "gate") label = TILE_LABELS.gate;
    if (tile.wallFeature === "portal") label = TILE_LABELS.portal;
    pickables.push({
      kind: "wall",
      tileX: tile.x,
      tileY: tile.y,
      label,
      depth: cellDepth(tile.x, tile.y, DEPTH_LAYERS.WALL),
      shape: {
        type: "polygon",
        points: WALL_PICK_POLYGON.map((point) => ({
          x: center.x + point.x,
          y: center.y + point.y,
        })),
      },
    });
  }

  for (const object of map.objects) {
    const definition = object.definition;
    const pick = definition.pick;
    const anchor = gridToWorld(object.x, object.y);
    const frontCellSum = object.cells.reduce(
      (sum, cell) => Math.max(sum, cell.x + cell.y),
      0,
    );
    const depth =
      frontCellSum * DEPTH_STEP + DEPTH_LAYERS.PROP + (object.depthOffset ?? 0);

    let shape;
    if (pick.shape === "rect") {
      shape = {
        type: "rect",
        left: anchor.x - pick.halfWidth,
        right: anchor.x + pick.halfWidth,
        top: anchor.y - pick.top,
        bottom: anchor.y + pick.bottom,
      };
    } else {
      shape = {
        type: "polygon",
        points: pick.points.map((point) => ({
          x: anchor.x + point.x,
          y: anchor.y + point.y,
        })),
      };
    }

    pickables.push({
      kind: "prop",
      objectId: object.id,
      tileX: object.x,
      tileY: object.y,
      label: definition.label ?? TILE_LABELS[object.type] ?? "Obstáculo",
      depth,
      shape,
    });
  }

  return pickables;
}

/**
 * Cria a área de clique dinâmica de um inimigo vivo a partir da posição
 * interpolada atual dele no mundo. A forma acompanha o sprite enquanto ele
 * anda, e o `enemyId` permite à cena localizar o alvo no estado de combate.
 *
 * @param {{
 *   enemyId: string,
 *   label: string,
 *   worldX: number,
 *   worldY: number,
 *   cellX: number,
 *   cellY: number,
 *   depth: number,
 *   pick: {halfWidth: number, top: number, bottom: number},
 * }} options
 * @returns {{kind: 'enemy', enemyId: string, tileX: number, tileY: number, label: string, depth: number, shape: object}}
 */
export function buildEnemyPickable({
  enemyId,
  label,
  worldX,
  worldY,
  cellX,
  cellY,
  depth,
  pick,
}) {
  return {
    kind: "enemy",
    enemyId,
    tileX: cellX,
    tileY: cellY,
    label,
    depth,
    shape: {
      type: "rect",
      left: worldX - pick.halfWidth,
      right: worldX + pick.halfWidth,
      top: worldY - pick.top,
      bottom: worldY + pick.bottom,
    },
  };
}

/**
 * Verifica se um ponto do mundo está dentro da forma de uma área de clique.
 *
 * @param {{shape: object}} pickable
 * @param {number} px
 * @param {number} py
 * @returns {boolean}
 */
export function pickableContains(pickable, px, py) {
  const { shape } = pickable;
  if (shape.type === "rect") {
    return (
      px >= shape.left &&
      px <= shape.right &&
      py >= shape.top &&
      py <= shape.bottom
    );
  }
  if (shape.type === "polygon") {
    return isPointInPolygon(px, py, shape.points);
  }
  return false;
}

/**
 * Encontra o obstáculo clicado, priorizando os que estão mais à frente
 * (maior profundidade). Nenhuma cópia é feita a cada chamada: o array já
 * deve vir ordenado por profundidade decrescente.
 *
 * @param {number} px Ponto x no mundo.
 * @param {number} py Ponto y no mundo.
 * @param {Array} pickables Áreas de clique ordenadas da frente para trás.
 * @param {{translucentWalls?: Set<string> | null}} [options]
 *   `translucentWalls` contém células `"x,y"` de paredes que estão sendo
 *   desenhadas translúcidas para revelar o herói; elas não bloqueiam o clique
 *   (a própria célula da parede continua bloqueada pela célula apontada).
 * @returns {object | null} A área de clique sob o ponto ou null.
 */
export function findPickableAt(
  px,
  py,
  pickables,
  { translucentWalls = null } = {},
) {
  for (const pickable of pickables) {
    if (
      translucentWalls &&
      pickable.kind === "wall" &&
      translucentWalls.has(`${pickable.tileX},${pickable.tileY}`)
    ) {
      continue;
    }
    if (pickableContains(pickable, px, py)) return pickable;
  }
  return null;
}

/**
 * Ordena as áreas de clique da frente para trás (maior profundidade primeiro).
 *
 * @param {Array} pickables
 * @returns {Array} Novo array ordenado.
 */
export function sortPickablesByDepth(pickables) {
  return [...pickables].sort((a, b) => b.depth - a.depth);
}

/**
 * Resolve o que o jogador está apontando/clicando em um ponto do mundo.
 *
 * Regra de prioridade (espelha o que está visível na tela):
 * 1. Inimigos vivos (áreas dinâmicas) têm prioridade máxima: clicar no corpo
 *    de um esqueleto ordena um ataque, mesmo sobre o centro de um piso livre.
 * 2. A silhueta visível de paredes e objetos contém o ponto → o mais à frente
 *    (maior profundidade) vence. Não há prioridade especial para o centro do
 *    piso: se uma parede/objeto cobre visualmente a célula, o clique aponta
 *    para o elemento visível, não para o piso escondido atrás dele. Paredes
 *    translúcidas por oclusão do herói podem ser ignoradas via
 *    `options.translucentWalls`, deixando o clique atravessar até o piso que
 *    está sendo mostrado através delas.
 * 3. Fora do mapa → `outside`.
 * 4. A célula apontada decide: piso transitável → `floor`; qualquer outra
 *    (parede, objeto sem silhueta no ponto, água, etc.) → `blocked` com o
 *    rótulo da célula.
 *
 * @param {import('./dungeonMap.js').DungeonMap} map
 * @param {number} worldX
 * @param {number} worldY
 * @param {Array} sortedPickables Áreas de clique já ordenadas da frente para trás.
 * @param {Array} [enemyPickables=[]] Áreas de clique dinâmicas de inimigos vivos.
 * @param {{translucentWalls?: Set<string> | null}} [options]
 *   Paredes translúcidas (células `"x,y"`) que não devem capturar o clique.
 * @returns {{kind: 'floor'|'blocked'|'outside'|'enemy', cell: {x: number, y: number}, label: string, pickable?: object, enemyId?: string}}
 */
export function resolvePointerTarget(
  map,
  worldX,
  worldY,
  sortedPickables,
  enemyPickables = [],
  options = {},
) {
  if (enemyPickables.length > 0) {
    const enemyHit = findPickableAt(worldX, worldY, enemyPickables);
    if (enemyHit) {
      return {
        kind: "enemy",
        cell: { x: enemyHit.tileX, y: enemyHit.tileY },
        label: enemyHit.label,
        enemyId: enemyHit.enemyId,
        pickable: enemyHit,
      };
    }
  }

  const hit = findPickableAt(worldX, worldY, sortedPickables, options);
  if (hit) {
    if (hit.kind === "door") {
      return {
        kind: "blocked",
        cell: { x: hit.tileX, y: hit.tileY },
        label: hit.label || "Porta",
        pickable: hit,
        doorId: hit.doorId,
      };
    }
    return {
      kind: "blocked",
      cell: { x: hit.tileX, y: hit.tileY },
      label: hit.label,
      pickable: hit,
    };
  }

  const cell = worldToGrid(worldX, worldY);
  if (!map.inBounds(cell.x, cell.y)) {
    return { kind: "outside", cell, label: "Fora do mapa" };
  }

  const info = describeCell(map, cell.x, cell.y);
  return { kind: info.walkable ? "floor" : "blocked", cell, label: info.label };
}

/**
 * Descreve uma célula para o HUD e para mensagens de bloqueio.
 *
 * @param {import('./dungeonMap.js').DungeonMap} map
 * @param {number} x
 * @param {number} y
 * @returns {{label: string, walkable: boolean, inBounds: boolean}}
 */
export function describeCell(map, x, y) {
  if (!map.inBounds(x, y)) {
    return { label: "Fora do mapa", walkable: false, inBounds: false };
  }
  const tile = map.getTile(x, y);
  if (tile.type === "wall") {
    // Porta: verificar se há porta nesta célula de parede
    if (map.getDoorAt) {
      const door = map.getDoorAt(x, y);
      if (door) {
        return { label: door.label || TILE_LABELS.door, walkable: false, inBounds: true };
      }
    }
    let label = TILE_LABELS.wall;
    if (tile.wallFeature === "gate") label = TILE_LABELS.gate;
    if (tile.wallFeature === "portal") label = TILE_LABELS.portal;
    return { label, walkable: false, inBounds: true };
  }
  if (tile.blockedBy) {
    const definition = map.propTypes[tile.blockedBy];
    return {
      label: definition?.label ?? TILE_LABELS[tile.blockedBy] ?? "Obstáculo",
      walkable: false,
      inBounds: true,
    };
  }
  if (tile.isExit) {
    return { label: TILE_LABELS.exit, walkable: true, inBounds: true };
  }
  if (!tile.walkable) {
    // Piso decorativo não transitável (ex.: água animada do pacote Gridwright).
    const label = (tile.decal && TILE_LABELS[tile.decal]) || TILE_LABELS.floor;
    return { label, walkable: false, inBounds: true };
  }
  return { label: TILE_LABELS.floor, walkable: true, inBounds: true };
}
