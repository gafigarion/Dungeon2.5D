/**
 * Cena principal da dungeon (Etapa 1 — Fundação).
 *
 * Monta o cenário isométrico a partir do DungeonMap, cria o herói e traduz
 * cliques/teclas em intenções de movimento. As regras (colisão, A*, interpolação)
 * vivem nos sistemas puros; esta cena apenas adapta entrada, desenho e câmera.
 */

import Phaser from 'phaser';

import { DUNGEON_ONE } from '../config/dungeon1.js';
import { CAMERA_CONFIG } from '../config/cameraConfig.js';
import {
  DEPTH_LAYERS,
  WALL_ORIGIN_Y,
} from '../config/gridConfig.js';
import { MOVEMENT_CONFIG } from '../config/movementConfig.js';
import {
  AMBIENCE_CONFIG,
  CELL_OCCLUSION,
  MARKER_CONFIG,
  PORTAL_LAYOUT,
  PROP_SHADOWS,
} from '../config/sceneConfig.js';
import { DungeonMap } from '../systems/dungeonMap.js';
import { HeroMovement } from '../systems/movement.js';
import { HeroNavigator, MOVE_STATUS } from '../systems/navigator.js';
import {
  cellDepth,
  buildPickables,
  buildSceneModel,
  describeCell,
  resolvePointerTarget,
  sortPickablesByDepth,
} from '../systems/sceneModel.js';
import {
  getGridWorldBounds,
  gridToWorld,
} from '../systems/isoMath.js';
import { CameraController } from '../systems/cameraController.js';
import { Hero } from '../entities/Hero.js';
import { formatCell } from '../ui/hud.js';

export class DungeonScene extends Phaser.Scene {
  constructor() {
    super({ key: 'DungeonScene' });
    this.routeDots = [];
    this.wallOccluders = [];
    this._wallOccluderByKey = new Map();
    this._routeSignature = null;
    this._targetSignature = null;
    this._lastHudSnapshot = '';
    this._wasMoving = false;
    this._unbindHud = null;
  }

  /** @override */
  create() {
    this.hud = this.registry.get('hud') ?? null;

    // --- Modelos puros -----------------------------------------------------
    this.map = new DungeonMap(DUNGEON_ONE);
    this.movement = new HeroMovement({
      x: this.map.heroStart.x,
      y: this.map.heroStart.y,
      facing: this.map.heroStart.facing,
      tileDuration: MOVEMENT_CONFIG.stepDurationSeconds,
    });
    this.navigator = new HeroNavigator({
      map: this.map,
      movement: this.movement,
    });
    this.bounds = getGridWorldBounds(
      this.map.cols,
      this.map.rows,
      CAMERA_CONFIG.boundsPaddingX,
      CAMERA_CONFIG.boundsPaddingY,
    );
    this.sceneModel = buildSceneModel(this.map);
    this.pickables = sortPickablesByDepth(buildPickables(this.map));
    this.wallOccluders = [];
    this._wallOccluderByKey = new Map();

    // --- Cenário -----------------------------------------------------------
    this._createBackground();
    this._createFloorAndDecals();
    this._createWallsAndPortal();
    this._createProps();
    this._createTorches();
    this._createAmbience();

    // --- Herói e marcadores ------------------------------------------------
    this.hero = new Hero(this, this.movement);
    this._createMarkers();
    this._updateWallOcclusion(1);

    // --- Câmera, entrada e HUD --------------------------------------------
    this.cameraController = new CameraController(
      this,
      this.hero.sprite,
      this.bounds,
      (zoom) => this.hud?.setZoom(zoom),
    );
    this.cameraController.initialize(this.scale.width, this.scale.height);

    this._bindInput();
    this._bindHud();
    this._resetRouteVisuals();

    if (this.hud) {
      this.hud.setMapName(`${this.map.name} · ${this.map.cols}×${this.map.rows}`);
      this.hud.setHover('Mova o cursor sobre o mapa', null);
      this.hud.setStatus('Clique em um piso livre para mover o herói.', {
        tone: 'info',
        durationMs: 4200,
      });
    }
    this._wasMoving = false;
    this._refreshHud(true);
  }

  /** @override */
  update(_time, deltaMs) {
    this.hero.update(deltaMs);
    this._updateWallOcclusion(deltaMs / 1000);
    this._syncRouteVisuals();
    this._refreshHud(false);
  }

  // ---------------------------------------------------------------------------
  // Montagem visual
  // ---------------------------------------------------------------------------

  /** @private */
  _createBackground() {
    this.add
      .tileSprite(
        this.bounds.x,
        this.bounds.y,
        this.bounds.width,
        this.bounds.height,
        'bg_abyss',
      )
      .setOrigin(0, 0)
      .setDepth(DEPTH_LAYERS.BACKGROUND);
  }

  /** @private */
  _createFloorAndDecals() {
    for (const floor of this.sceneModel.floors) {
      this.add.image(floor.x, floor.y, floor.texture).setDepth(floor.depth);
    }
    for (const decal of this.sceneModel.decals) {
      this.add.image(decal.x, decal.y, decal.texture).setDepth(decal.depth);
    }
  }

  /** @private */
  _createWallsAndPortal() {
    for (const wall of this.sceneModel.walls) {
      const image = this.add
        .image(wall.x, wall.y, wall.texture)
        .setOrigin(0.5, WALL_ORIGIN_Y)
        .setDepth(wall.depth);
      this._registerWallItem(wall.tileX, wall.tileY, wall.depth, wall.x, wall.y, image, 1);
    }

    for (const portal of this.sceneModel.portals) {
      const glow = this.add
        .image(portal.x, portal.y, portal.texture)
        .setOrigin(portal.originX, portal.originY)
        .setScale(portal.scale)
        .setAlpha(portal.alpha)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(portal.depth);

      this.tweens.add({
        targets: glow,
        alpha: PORTAL_LAYOUT.pulseMinAlpha,
        duration: PORTAL_LAYOUT.pulseDurationMs,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  }

  /** @private */
  _createProps() {
    for (const prop of this.sceneModel.props) {
      const shadow = PROP_SHADOWS[prop.type];
      if (shadow) {
        this.add
          .ellipse(
            prop.x + (shadow.offsetX ?? 0),
            prop.y + shadow.offsetY,
            shadow.width,
            shadow.height,
            0x000000,
            shadow.alpha,
          )
          .setDepth(prop.depth - 0.3);
      }

      this.add
        .image(prop.x, prop.y, prop.texture)
        .setOrigin(prop.originX, prop.originY)
        .setDepth(prop.depth);
    }
  }

  /** @private */
  _createTorches() {
    const torches = this.sceneModel.torches;
    torches.forEach((torch, index) => {
      const glow = this.add
        .image(torch.glow.x, torch.glow.y, 'fx_torch_glow')
        .setOrigin(torch.glow.originX, torch.glow.originY)
        .setScale(torch.glow.scale)
        .setAlpha(torch.glow.alpha)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(torch.glow.depth);

      const sconce = this.add
        .image(torch.sconce.x, torch.sconce.y, 'torch_sconce')
        .setOrigin(torch.sconce.originX, torch.sconce.originY)
        .setDepth(torch.sconce.depth);
      this._registerWallItem(torch.tileX, torch.tileY, torch.sconce.depth, 0, 0, sconce, 1);

      const flame = this.add
        .sprite(torch.flame.x, torch.flame.y, 'fx_torch_flame', 0)
        .setOrigin(torch.flame.originX, torch.flame.originY)
        .setDepth(torch.flame.depth);
      flame.play('torch_flame_burn');
      // Dessincroniza levemente a chama de cada tocha para não piscarem juntas.
      flame.anims.setProgress((index * 0.37) % 1);
      this._registerWallItem(torch.tileX, torch.tileY, torch.flame.depth, 0, 0, flame, 1);

      // O brilho some quando a parede entra em modo translúcido.
      this._registerWallItem(
        torch.tileX,
        torch.tileY,
        torch.glow.depth,
        0,
        0,
        glow,
        torch.glow.alpha,
        { glow: true },
      );

      // Flicker sutil no brilho.
      const baseAlpha = torch.glow.alpha;
      this.tweens.add({
        targets: glow,
        alpha: baseAlpha * 0.82,
        duration: 760 + ((index * 137) % 420),
        yoyo: true,
        repeat: -1,
        delay: (index * 91) % 500,
        ease: 'Sine.easeInOut',
      });
    });
  }

  /** @private */
  _createAmbience() {
    const { dustCount, dustFloatDistance } = AMBIENCE_CONFIG;
    for (let i = 0; i < dustCount; i += 1) {
      const x = Phaser.Math.Between(-520, 720);
      const y = Phaser.Math.Between(0, 640);
      const startAlpha = Phaser.Math.FloatBetween(
        AMBIENCE_CONFIG.dustAlphaMin,
        AMBIENCE_CONFIG.dustAlphaMax,
      );
      const dust = this.add
        .image(x, y, 'fx_dust_speck')
        .setAlpha(0)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(AMBIENCE_CONFIG.dustDepth);

      this.tweens.add({
        targets: dust,
        y: y - dustFloatDistance,
        alpha: { from: startAlpha, to: 0 },
        duration: Phaser.Math.Between(
          AMBIENCE_CONFIG.dustFloatDurationMinMs,
          AMBIENCE_CONFIG.dustFloatDurationMaxMs,
        ),
        delay: Phaser.Math.Between(0, 4000),
        repeat: -1,
        ease: 'Sine.easeOut',
        onRepeat: () => {
          dust.y = y;
        },
      });
    }
  }

  /** @private */
  _createMarkers() {
    this.cursorMarker = this.add
      .image(0, 0, 'fx_tile_cursor')
      .setAlpha(MARKER_CONFIG.cursorAlpha)
      .setVisible(false);

    this.targetMarker = this.add.image(0, 0, 'fx_target_marker').setVisible(false);
    this.tweens.add({
      targets: this.targetMarker,
      scale: { from: 0.92, to: 1.08 },
      duration: MARKER_CONFIG.targetPulseDurationMs,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.blockedMarker = this.add
      .image(0, 0, 'fx_blocked_marker')
      .setDepth(DEPTH_LAYERS.BLOCKED_MARKER)
      .setVisible(false);
  }

  // ---------------------------------------------------------------------------
  // Oclusão dinâmica das paredes
  // ---------------------------------------------------------------------------

  /**
   * Registra um elemento visual (parede, suporte, chama ou brilho) no grupo de
   * oclusão da parede da célula. Paredes à frente do herói ficam translúcidas.
   *
   * @param {number} tileX Coluna da parede.
   * @param {number} tileY Linha da parede.
   * @param {number} depth Profundidade do elemento.
   * @param {number} x Posição x da parede (usada ao criar o grupo).
   * @param {number} y Posição y da parede (usada ao criar o grupo).
   * @param {Phaser.GameObjects.GameObject} object Elemento visual.
   * @param {number} baseAlpha Opacidade original.
   * @param {{glow?: boolean}} [options] `glow` = brilho aditivo (some por completo ao ocultar).
   * @private
   */
  _registerWallItem(tileX, tileY, depth, x, y, object, baseAlpha, { glow = false } = {}) {
    const key = `${tileX},${tileY}`;
    let entry = this._wallOccluderByKey.get(key);
    if (!entry) {
      entry = {
        depth,
        bounds: {
          left: x - CELL_OCCLUSION.wallHalfWidth,
          right: x + CELL_OCCLUSION.wallHalfWidth,
          top: y - CELL_OCCLUSION.wallTop,
          bottom: y + CELL_OCCLUSION.wallBottom,
        },
        items: [],
        glowItems: [],
        alpha: 1,
      };
      this._wallOccluderByKey.set(key, entry);
      this.wallOccluders.push(entry);
    }
    const item = { object, baseAlpha };
    if (glow) entry.glowItems.push(item);
    else entry.items.push(item);
  }

  /**
   * Ajusta suavemente a opacidade das paredes que estão à frente do herói e
   * cuja silhueta se sobrepõe à dele.
   *
   * @param {number} dtSeconds Tempo decorrido em segundos.
   * @private
   */
  _updateWallOcclusion(dtSeconds) {
    if (!this.hero?.sprite) return;
    const heroX = this.hero.sprite.x;
    const heroY = this.hero.sprite.y;
    const heroDepth = this.hero.sprite.depth;
    const heroRect = {
      left: heroX - CELL_OCCLUSION.heroHalfWidth,
      right: heroX + CELL_OCCLUSION.heroHalfWidth,
      top: heroY - CELL_OCCLUSION.heroTop,
      bottom: heroY + CELL_OCCLUSION.heroBottom,
    };
    const dt = Math.max(0, Math.min(dtSeconds, 0.25));
    const smoothing = 1 - Math.exp(-CELL_OCCLUSION.transitionSpeed * dt);

    for (const entry of this.wallOccluders) {
      const occluded =
        entry.depth > heroDepth && this._rectsOverlap(entry.bounds, heroRect);
      const target = occluded ? CELL_OCCLUSION.fadedAlpha : 1;
      if (Math.abs(target - entry.alpha) < 1e-4) continue;

      entry.alpha =
        Math.abs(target - entry.alpha) < 0.004
          ? target
          : entry.alpha + (target - entry.alpha) * smoothing;

      for (const item of entry.items) {
        item.object.setAlpha(item.baseAlpha * entry.alpha);
      }
      const glowVisible = entry.alpha > 0.96;
      for (const item of entry.glowItems) {
        item.object.setVisible(glowVisible);
      }
    }
  }

  /**
   * @param {{left: number, right: number, top: number, bottom: number}} a
   * @param {{left: number, right: number, top: number, bottom: number}} b
   * @returns {boolean}
   * @private
   */
  _rectsOverlap(a, b) {
    return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  }

  // ---------------------------------------------------------------------------
  // Entrada (mouse, teclado, redimensionamento)
  // ---------------------------------------------------------------------------

  /** @private */
  _bindInput() {
    this.input.mouse?.disableContextMenu();

    this.input.on(Phaser.Input.Events.POINTER_DOWN, this._onPointerDown, this);
    this.input.on(Phaser.Input.Events.POINTER_MOVE, this._onPointerMove, this);
    this.input.on(Phaser.Input.Events.GAME_OUT, this._onPointerOut, this);
    this.input.on('wheel', this._onWheel, this);

    const keyboard = this.input.keyboard;
    if (keyboard) {
      keyboard.on('keydown-C', this._onRecenterKey, this);
      keyboard.on('keydown-ESC', this._onCancelKey, this);
      keyboard.on('keydown-PLUS', this._onZoomInKey, this);
      keyboard.on('keydown-NUMPAD_ADD', this._onZoomInKey, this);
      keyboard.on('keydown-MINUS', this._onZoomOutKey, this);
      keyboard.on('keydown-NUMPAD_SUBTRACT', this._onZoomOutKey, this);
    }

    this.scale.on(Phaser.Scale.Events.RESIZE, this._onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this._onShutdown, this);
  }

  /** @private */
  _bindHud() {
    if (!this.hud) return;
    this._unbindHud = this.hud.bind({
      onCenter: () => this._recenter(),
      onZoomIn: () => this._zoomBy(1),
      onZoomOut: () => this._zoomBy(-1),
      onCancel: () => this._cancelRoute(),
    });
  }

  /**
   * Converte a posição do ponteiro em coordenadas do mundo usando a câmera.
   * @private
   */
  _worldPointFromPointer(pointer) {
    const point = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    return { x: point.x, y: point.y };
  }

  /** @private */
  _onPointerDown(pointer) {
    if (pointer.rightButtonDown()) {
      this._cancelRoute();
      return;
    }
    if (!pointer.leftButtonDown()) return;

    const world = this._worldPointFromPointer(pointer);
    const target = resolvePointerTarget(this.map, world.x, world.y, this.pickables);

    if (target.kind === 'blocked') {
      this._showBlockedMarker(target.cell.x, target.cell.y);
      this.hud?.setStatus(
        `Caminho bloqueado: ${target.label} em ${formatCell(target.cell)}.`,
        { tone: 'warn' },
      );
      return;
    }
    if (target.kind === 'outside') {
      this.hud?.setStatus('Fora do mapa — escolha um piso livre.', { tone: 'warn' });
      return;
    }

    const result = this.navigator.requestMoveTo(target.cell);
    this._handleMoveResult(result, target.cell);
  }

  /**
   * Traduz o resultado do HeroNavigator em feedback visual e texto no HUD.
   * @private
   */
  _handleMoveResult(result, cell) {
    switch (result.status) {
      case MOVE_STATUS.MOVING: {
        const steps = result.path.length - 1;
        this._setTargetMarker(cell);
        this.hud?.setStatus(
          `Indo para ${formatCell(cell)} — ${steps} ${steps === 1 ? 'passo' : 'passos'}.`,
          { tone: 'info' },
        );
        break;
      }
      case MOVE_STATUS.ARRIVING:
        this._setTargetMarker(cell);
        this.hud?.setStatus(`Parando em ${formatCell(cell)}.`, { tone: 'info' });
        break;
      case MOVE_STATUS.ARRIVED:
        this._setTargetMarker(null);
        this.hud?.setStatus(`Você já está em ${formatCell(cell)}.`, { tone: 'info' });
        break;
      case MOVE_STATUS.BLOCKED: {
        const info = describeCell(this.map, cell.x, cell.y);
        this._showBlockedMarker(cell.x, cell.y);
        this.hud?.setStatus(
          `Caminho bloqueado: ${info.label} em ${formatCell(cell)}.`,
          { tone: 'warn' },
        );
        break;
      }
      case MOVE_STATUS.UNREACHABLE:
      default:
        this._showBlockedMarker(cell.x, cell.y);
        this.hud?.setStatus(`Sem rota possível até ${formatCell(cell)}.`, { tone: 'warn' });
        break;
    }
    this._syncRouteVisuals();
    this._refreshHud(true);
  }

  /** @private */
  _onPointerMove(pointer) {
    const world = this._worldPointFromPointer(pointer);
    const target = resolvePointerTarget(this.map, world.x, world.y, this.pickables);
    if (target.kind === 'outside') {
      this._hideCursor();
      this.hud?.setHover('Fora do mapa', null);
      return;
    }
    this._setCursor(target.cell.x, target.cell.y);
    this.hud?.setHover(target.label, target.cell);
  }

  /** @private */
  _onPointerOut() {
    this._hideCursor();
    this.hud?.setHover('—', null);
  }

  /** @private */
  _onWheel(_pointer, _over, _deltaX, deltaY) {
    if (!deltaY) return;
    this._zoomBy(deltaY > 0 ? -1 : 1);
  }

  /** @private */
  _onRecenterKey() {
    this._recenter();
  }

  /** @private */
  _onCancelKey() {
    this._cancelRoute();
  }

  /** @private */
  _onZoomInKey() {
    this._zoomBy(1);
  }

  /** @private */
  _onZoomOutKey() {
    this._zoomBy(-1);
  }

  /** @private */
  _onResize() {
    this.cameraController?.handleResize();
  }

  // ---------------------------------------------------------------------------
  // Ações
  // ---------------------------------------------------------------------------

  /** @private */
  _recenter() {
    this.cameraController.recenter();
    this.hud?.setStatus('Câmera recentralizada no herói.', { tone: 'info', durationMs: 1600 });
  }

  /** @private */
  _zoomBy(steps) {
    this.cameraController.zoomBySteps(steps);
  }

  /** @private */
  _cancelRoute() {
    const hadRoute = this.navigator.cancel();
    this._syncRouteVisuals();
    this._refreshHud(true);
    this.hud?.setStatus(
      hadRoute ? 'Rota cancelada — concluindo o passo atual.' : 'Nenhuma rota ativa.',
      { tone: hadRoute ? 'info' : 'warn', durationMs: 1800 },
    );
  }

  /** @private */
  _setCursor(tileX, tileY) {
    const world = gridToWorld(tileX, tileY);
    this.cursorMarker
      .setPosition(world.x, world.y)
      .setDepth(cellDepth(tileX, tileY, DEPTH_LAYERS.CURSOR))
      .setVisible(true);
  }

  /** @private */
  _hideCursor() {
    this.cursorMarker.setVisible(false);
  }

  /** @private */
  _showBlockedMarker(tileX, tileY) {
    const world = gridToWorld(tileX, tileY);
    const marker = this.blockedMarker;
    this.tweens.killTweensOf(marker);
    marker
      .setPosition(world.x, world.y)
      .setDepth(DEPTH_LAYERS.BLOCKED_MARKER)
      .setVisible(true)
      .setAlpha(1)
      .setScale(0.85);
    this.tweens.add({
      targets: marker,
      alpha: 0,
      scale: 1.3,
      duration: MARKER_CONFIG.blockedDurationMs,
      ease: 'Quad.easeOut',
      onComplete: () => marker.setVisible(false),
    });
  }

  /**
   * @param {{x: number, y: number} | null} cell
   * @private
   */
  _setTargetMarker(cell) {
    const signature = cell ? `${cell.x},${cell.y}` : null;
    this._targetSignature = signature;
    if (!cell) {
      this.targetMarker.setVisible(false);
      return;
    }
    const world = gridToWorld(cell.x, cell.y);
    this.targetMarker
      .setPosition(world.x, world.y)
      .setDepth(cellDepth(cell.x, cell.y, DEPTH_LAYERS.TARGET_MARKER))
      .setVisible(true);
  }

  // ---------------------------------------------------------------------------
  // Sincronização de rota e HUD
  // ---------------------------------------------------------------------------

  /**
   * Reconstrói os pontinhos da rota e o marcador de destino apenas quando a
   * rota restante muda (evita trabalho por quadro).
   * @private
   */
  _syncRouteVisuals() {
    const cells = this.movement.isMoving ? this.movement.remainingCells : [];
    const signature = cells.map((cell) => `${cell.x},${cell.y}`).join('|');
    if (signature === this._routeSignature) return;
    this._routeSignature = signature;

    for (const dot of this.routeDots) dot.destroy();
    this.routeDots = [];

    if (cells.length === 0) {
      if (this._targetSignature !== null) this._setTargetMarker(null);
      return;
    }

    const last = cells[cells.length - 1];
    const lastSignature = `${last.x},${last.y}`;
    if (this._targetSignature !== lastSignature) this._setTargetMarker(last);

    const visible = cells.slice(0, MARKER_CONFIG.maxPathDots);
    for (const cell of visible) {
      const world = gridToWorld(cell.x, cell.y);
      const dot = this.add
        .image(world.x, world.y, 'fx_path_dot')
        .setAlpha(MARKER_CONFIG.pathDotAlpha)
        .setDepth(cellDepth(cell.x, cell.y, DEPTH_LAYERS.PATH_DOT));
      this.routeDots.push(dot);
    }
  }

  /** @private */
  _resetRouteVisuals() {
    this._routeSignature = null;
    this._targetSignature = null;
    this._syncRouteVisuals();
  }

  /**
   * Atualiza os textos do HUD apenas quando algo mudou.
   * @param {boolean} force
   * @private
   */
  _refreshHud(force) {
    const isMoving = this.movement.isMoving;
    const position = this.movement.position;
    const displayCell = { x: Math.round(position.x), y: Math.round(position.y) };
    const remaining = isMoving ? this.movement.remainingCells.length : 0;
    const snapshot = [
      displayCell.x,
      displayCell.y,
      this.movement.direction,
      isMoving ? 1 : 0,
      remaining,
    ].join('|');

    if (force || snapshot !== this._lastHudSnapshot) {
      this._lastHudSnapshot = snapshot;
      if (this.hud) {
        this.hud.setHero(displayCell, this.movement.direction);
        this.hud.setState(isMoving ? 'Andando' : 'Parado');
        this.hud.setRoute(
          isMoving
            ? `${remaining} ${remaining === 1 ? 'passo restante' : 'passos restantes'}`
            : '—',
        );
      }
    }

    if (this._wasMoving && !isMoving && this.hud) {
      this.hud.setStatus(`Parado em ${formatCell(displayCell)}.`, {
        tone: 'good',
        durationMs: 1800,
      });
    }
    this._wasMoving = isMoving;
  }

  // ---------------------------------------------------------------------------
  // Encerramento
  // ---------------------------------------------------------------------------

  /** @private */
  _onShutdown() {
    this._unbindHud?.();
    this._unbindHud = null;

    this.input.off(Phaser.Input.Events.POINTER_DOWN, this._onPointerDown, this);
    this.input.off(Phaser.Input.Events.POINTER_MOVE, this._onPointerMove, this);
    this.input.off(Phaser.Input.Events.GAME_OUT, this._onPointerOut, this);
    this.input.off('wheel', this._onWheel, this);

    const keyboard = this.input.keyboard;
    if (keyboard) {
      keyboard.off('keydown-C', this._onRecenterKey, this);
      keyboard.off('keydown-ESC', this._onCancelKey, this);
      keyboard.off('keydown-PLUS', this._onZoomInKey, this);
      keyboard.off('keydown-NUMPAD_ADD', this._onZoomInKey, this);
      keyboard.off('keydown-MINUS', this._onZoomOutKey, this);
      keyboard.off('keydown-NUMPAD_SUBTRACT', this._onZoomOutKey, this);
    }

    this.scale.off(Phaser.Scale.Events.RESIZE, this._onResize, this);
    this.cameraController?.destroy();
    this.routeDots = [];
  }
}
