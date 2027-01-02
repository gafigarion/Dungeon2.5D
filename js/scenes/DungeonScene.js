/**
 * Cena principal da dungeon (Etapa 2 — Combate).
 *
 * Monta o cenário isométrico a partir do DungeonMap, cria o herói e os
 * inimigos (IA + entidade visual) e traduz cliques/teclas em ordens de
 * movimento ou ataque. As regras (colisão, A*, interpolação, visão, IA e
 * combate) vivem nos sistemas puros; esta cena apenas adapta entrada, desenho,
 * câmera e feedback (HUD, números flutuantes, tremor e animações).
 */

import Phaser from "phaser";

import { DUNGEON_ONE } from "../config/dungeon1.js";
import { ENEMY_TYPES } from "../config/enemyConfig.js";
import { CAMERA_CONFIG } from "../config/cameraConfig.js";
import { DEPTH_LAYERS, WALL_ORIGIN_Y } from "../config/gridConfig.js";
import { MOVEMENT_CONFIG } from "../config/movementConfig.js";
import { COMBAT_CONFIG, HERO_COMBAT_STATS } from "../config/combatConfig.js";
import { MAX_LEVEL } from "../config/progressionConfig.js";
import {
  AMBIENCE_CONFIG,
  CELL_OCCLUSION,
  FOG_OF_WAR_CONFIG,
  MARKER_CONFIG,
  PORTAL_LAYOUT,
  PROP_SHADOWS,
} from "../config/sceneConfig.js";
import { DungeonMap } from "../systems/dungeonMap.js";
import { HeroMovement } from "../systems/movement.js";
import { HeroNavigator, MOVE_STATUS } from "../systems/navigator.js";
import {
  cellDepth,
  buildPickables,
  buildSceneModel,
  describeCell,
  resolvePointerTarget,
  sortPickablesByDepth,
} from "../systems/sceneModel.js";
import { getGridWorldBounds, gridToWorld } from "../systems/isoMath.js";
import { CameraController } from "../systems/cameraController.js";
import { computeVisionOverlayLayout } from "../systems/visionOverlay.js";
import {
  CELL_VISIBILITY,
  RoomVision,
  applyVisibilityToTarget,
} from "../systems/roomVisibility.js";
import {
  EnemyAI,
  AI_EVENTS,
  AI_STATES,
  AI_STATE_LABELS,
} from "../systems/enemyAI.js";
import { AbyssalWatcherAI } from "../systems/abyssalWatcherAI.js";
import {
  createAbyssalWatcherState,
  advanceTurn,
  trySpawnWatcher,
  removeWatcher,
  resetForNewFloor,
  setTurnCountForDebug,
} from "../systems/abyssalWatcher.js";
import {
  HeroCombatController,
  HERO_COMBAT_EVENTS,
} from "../systems/heroCombat.js";
import {
  TURN_PHASES,
  WAIT_DECISIONS,
  resolveWaitRequest,
  shouldConsumeQueuedWait,
  runEnemyMoveTurn,
  runHeroAttackTurn,
  runWaitTurn,
} from "../systems/turns.js";
import {
  COMMAND_REQUEST_DECISIONS,
  COMMAND_TYPES,
  createAttackCommand,
  createMoveCommand,
  resolveCommandRequest,
  resolveEnemyPhaseTiming,
  shouldApplyBufferedCommand,
} from "../systems/turnFlow.js";
import { resolveAttack } from "../systems/combat.js";
import {
  carryHpOnMaxHpIncrease,
  createStats,
  withStatBonuses,
} from "../systems/stats.js";
import { computeScaledEnemyStats } from "../systems/enemyScaling.js";
import {
  awardDefeatExperience,
  createProgression,
  getLevelEntry,
  getLevelStatDeltas,
  getXpProgress,
} from "../systems/progression.js";
import {
  EQUIP_RESULT,
  UNEQUIP_RESULT,
  computeEquipmentBonuses,
  createStarterInventory,
  equipItemFromInventory,
  getEquipmentSlot,
  unequipSlot,
} from "../systems/inventory.js";
import { formatItemSummary } from "../ui/hud.js";
import { Hero } from "../entities/Hero.js";
import { Enemy } from "../entities/Enemy.js";
import { formatCell } from "../ui/hud.js";
import { UI_PANELS, UI_SELECTION_SOURCES } from "../systems/uiState.js";
import { directionBetween } from "../systems/directions.js";
import {
  canTraverseDoor,
  isHeroAdjacentToDoor,
} from "../systems/doors.js";

/** Altura (px do mundo) do ponto de impacto em relação aos pés do personagem. */
const HIT_SPARK_OFFSET_Y = 34;

/**
 * Limite de transições de fase processadas dentro de um único quadro. Serve só
 * como proteção contra laço infinito; no fluxo normal bastam duas ou três.
 */
const MAX_PHASE_SEGMENTS = 6;

export class DungeonScene extends Phaser.Scene {
  constructor() {
    super({ key: "DungeonScene" });
    this.routeDots = [];
    this.wallOccluders = [];
    this.enemies = [];
    this._wallOccluderByKey = new Map();
    this._routeSignature = null;
    this._targetSignature = null;
    this._lastHudSnapshot = "";
    this._wasMoving = false;
    this._unbindHud = null;
    this.heroStats = null;
    /** Progressão imutável do herói: `{ level, xp }` (nível 1..99). */
    this.progression = null;
    this.heroCombat = null;
    this.inventory = null;
    /** true enquanto qualquer painel modal (inventário, personagem ou configurações) estiver aberto (mundo pausado). */
    this.inventoryOpen = false;
    /** Painel modal ativo no HUD (`inventory`, `character`, `settings`) ou null. */
    this.uiPanel = null;
    /** true enquanto o diálogo de confirmação de porta estiver aberto (mundo pausado). */
    this.doorPromptOpen = false;
    this._activeDoorId = null;
    this._doorTraversalInProgress = false;
    this.defeated = false;
    this._restarting = false;
    /** Fase do turno: o herói age ou os inimigos executam suas ações. */
    this.turnPhase = TURN_PHASES.HERO;
    /** Tempo mínimo (ms) para manter ataques de inimigos visíveis no turno. */
    this._worldTurnHoldMs = 0;
    /** Espera de turno agendada para o próximo turno do herói (no máximo uma). */
    this.waitQueued = false;
    /**
     * Próxima intenção (movimento ou ataque) guardada durante a fase dos
     * inimigos e aplicada no início da fase do herói. No máximo uma pendência
     * por turno, compartilhada com `waitQueued`.
     */
    this.pendingCommand = null;
    /**
     * true quando o quadro atual já concluiu uma célula; garante no máximo uma
     * conclusão por quadro mesmo com deltas grandes e turnos vazios encadeados.
     */
    this._stepCompletedThisFrame = false;

    /** Estado do sistema do Vigia do Abismo (contador de turnos, avisos, surgimento). */
    this.abyssalWatcher = null;

    /** Visão restrita à sala atual + memória do mapa (criada em `create`). */
    this.vision = null;
    /** Ids dos inimigos vivos atualmente visíveis ao herói. */
    this._visibleEnemyIds = new Set();
    this._lastAppliedVisionRevision = -1;
    /** Objetos de piso/decalque/trilho indexados por célula. */
    this._terrainVisuals = new Map();
    /** Grupos visuais de props (sombra + imagem/sprite) e suas células. */
    this._propVisuals = [];
    /** Células cobertas por cada objeto do mapa (para visibilidade de props). */
    this._propCellsById = new Map();
    this._routeVisionRevision = null;
  }

  /** @override */
  create() {
    this.hud = this.registry.get("hud") ?? null;
    this.defeated = false;
    this._restarting = false;
    this.turnPhase = TURN_PHASES.HERO;
    this._worldTurnHoldMs = 0;
    this.waitQueued = false;
    this.pendingCommand = null;
    this._stepCompletedThisFrame = false;
    this.inventory = createStarterInventory();
    this.inventoryOpen = false;
    this.uiPanel = null;
    this.doorPromptOpen = false;
    this._activeDoorId = null;
    this._doorTraversalInProgress = false;
    this.hud?.hideDefeat();
    this.hud?.closePanel();
    this.hud?.closeDoorPrompt();
    this.hud?.setInventory(this.inventory);
    this.hud?.clearFloatingTexts();
    this.hud?.clearLevelUp();

    // --- Modelos puros -----------------------------------------------------
    this.map = new DungeonMap(DUNGEON_ONE);
    this.progression = createProgression();
    this.heroStats = this._computeHeroStats(this.progression.level);
    this.movement = new HeroMovement({
      x: this.map.heroStart.x,
      y: this.map.heroStart.y,
      facing: this.map.heroStart.facing,
      tileDuration: MOVEMENT_CONFIG.stepDurationSeconds,
    });
    this.navigator = new HeroNavigator({
      map: this.map,
      movement: this.movement,
      isOccupied: (x, y) => this._isCellOccupiedByEnemy(x, y),
    });
    this.heroCombat = new HeroCombatController({
      map: this.map,
      movement: this.movement,
      isCellOccupied: (x, y) => this._isCellOccupiedByEnemy(x, y),
    });
    this.bounds = getGridWorldBounds(
      this.map.cols,
      this.map.rows,
      CAMERA_CONFIG.boundsPaddingX,
      CAMERA_CONFIG.boundsPaddingY,
    );
    this.sceneModel = buildSceneModel(this.map);
    this.pickables = sortPickablesByDepth(buildPickables(this.map));
    this.vision = new RoomVision(this.map);
    this._visibleEnemyIds = new Set();
    this._lastAppliedVisionRevision = -1;
    this._terrainVisuals = new Map();
    this._propVisuals = [];
    this._propCellsById = new Map(
      this.map.objects.map((object) => [object.id, object.cells]),
    );
    this.wallOccluders = [];
    this._wallOccluderByKey = new Map();

    // --- Vigia do Abismo: inicializa estado do contador de turnos ------------
    this.abyssalWatcher = createAbyssalWatcherState();

    // --- Cenário -----------------------------------------------------------
    this._createBackground();
    this._createFloorAndDecals();
    this._createWallsAndPortal();
    this._createProps();
    this._createTorches();
    this._createLanterns();
    this._createAmbience();

    // --- Herói, inimigos e marcadores --------------------------------------
    this.hero = new Hero(this, this.movement);
    this.enemies = this.map.enemies.map((data) => this._createEnemy(data));
    this._createMarkers();
    this._updateVisibility(true);
    this._updateWallOcclusion(1);

    // --- Câmera, entrada e HUD --------------------------------------------
    this.cameraController = new CameraController(
      this,
      this.hero.sprite,
      this.bounds,
      (zoom) => this.hud?.setZoom(zoom),
    );
    this.cameraController.initialize(this.scale.width, this.scale.height);
    this._syncVisionOverlay();

    this._bindInput();
    this._bindHud();
    this._resetRouteVisuals();

    if (this.hud) {
      this.hud.setMapName(
        `${this.map.name} · ${this.map.cols}×${this.map.rows}`,
      );
      this.hud.setHover("Mova o cursor sobre o mapa", null);
      this.hud.setStatus(
        "Clique em um piso livre (cada passo é um turno) ou em um inimigo para atacar. A visão alcança apenas a sala atual.",
        { tone: "info", durationMs: 4600 },
      );
    }
    this._wasMoving = false;
    this._refreshHud(true);
  }

  /** @override */
  update(_time, deltaMs) {
    const rawDeltaMs = Number.isFinite(deltaMs) ? Math.max(deltaMs, 0) : 0;
    const clampedMs = Math.min(rawDeltaMs, 250);
    const dtSeconds = clampedMs / 1000;

    // Com o inventário ou diálogo de porta aberto o mundo fica pausado (turnos,
    // passos e animações de movimento não avançam); a cena volta ao estado
    // anterior ao fechar.
    if (this.inventoryOpen || this.doorPromptOpen) {
      this._syncVisionOverlay();
      return;
    }

    if (this.defeated) {
      this.hero.refresh();
      // Termina visualmente passos de inimigos já iniciados no turno da derrota.
      this._advanceEnemyMovements(dtSeconds);
      this._updateEnemyVisuals(rawDeltaMs);
      this._finishFrame(dtSeconds);
      return;
    }

    // Fluxo de fases explícito: o tempo restante do quadro passa de uma fase
    // para a seguinte (inimigos → comando/espera → herói) no mesmo quadro, sem
    // quadro morto. O laço é limitado e cada passo é concluído no máximo uma vez
    // por quadro (`advanceStep`/`completePendingStep` + `_stepCompletedThisFrame`).
    this._stepCompletedThisFrame = false;
    let remainingSeconds = dtSeconds;
    for (let segment = 0; segment < MAX_PHASE_SEGMENTS; segment += 1) {
      if (this.turnPhase === TURN_PHASES.ENEMIES) {
        const outcome = this._updateEnemyPhase(remainingSeconds);
        remainingSeconds = outcome.leftoverSeconds;
        if (!outcome.finished || this.defeated) break;
        continue;
      }

      if (this._consumeQueuedWaitIfReady()) continue;
      this._updateHeroPhase(remainingSeconds);
      break;
    }

    this.hero.update(rawDeltaMs);
    this._updateEnemyVisuals(rawDeltaMs);
    this._finishFrame(dtSeconds);
  }

  /**
   * Finaliza o quadro: oclusão de paredes, rota, vinheta e HUD. O HUD é
   * atualizado depois de todas as transições do quadro, então a ampulheta e o
   * estado refletem a fase vigente no instante exato da troca.
   * @param {number} dtSeconds
   * @private
   */
  _finishFrame(dtSeconds) {
    this._updateVisibility();
    this._updateWallOcclusion(dtSeconds);
    this._syncRouteVisuals();
    this._syncVisionOverlay();
    this._refreshHud(false);
  }

  // ---------------------------------------------------------------------------
  // Inimigos, IA e combate
  // ---------------------------------------------------------------------------

  /**
   * Consome uma espera agendada assim que o herói volta a agir parado. A
   * espera abre um turno de inimigos; o tempo restante do quadro continua para
   * esse novo turno (por isso devolve true e o laço segue para `enemies`).
   * @returns {boolean}
   * @private
   */
  _consumeQueuedWaitIfReady() {
    if (
      !shouldConsumeQueuedWait({
        phase: this.turnPhase,
        moving: this.movement.isMoving,
        waitQueued: this.waitQueued,
        defeated: this.defeated,
        inventoryOpen: this.inventoryOpen,
      })
    ) {
      return false;
    }
    this.waitQueued = false;
    this._startWaitTurn();
    return true;
  }

  /**
   * Aplica a próxima intenção guardada durante o turno dos inimigos. Só age na
   * fase do herói, sem derrota/inventário aberto; o comando é consumido mesmo
   * que o destino tenha ficado bloqueado depois do movimento inimigo (a cena
   * mostra o feedback de bloqueio, como em um clique direto).
   * @returns {boolean} true se havia um comando válido e ele foi aplicado.
   * @private
   */
  _applyBufferedCommand() {
    const command = this.pendingCommand;
    if (
      !command ||
      !shouldApplyBufferedCommand({
        command,
        phase: this.turnPhase,
        defeated: this.defeated,
        inventoryOpen: this.inventoryOpen,
      })
    ) {
      return false;
    }
    this.pendingCommand = null;
    if (command.type === COMMAND_TYPES.ATTACK) {
      this._requestAttackOrder({ enemyId: command.enemyId });
    } else if (command.type === COMMAND_TYPES.MOVE) {
      // Clicar no piso cancela uma ordem de ataque pendente antes de mover.
      if (this.heroCombat?.isTargeting) this.heroCombat.cancel();
      this._requestMoveOrder(command.cell);
    }
    return true;
  }

  /**
   * Fase do herói: avança no máximo até concluir o passo atual (uma conclusão
   * por quadro). Ao concluir uma célula, o turno passa aos inimigos e o tempo
   * excedente do quadro já é aplicado visualmente ao próximo passo, sem
   * concluí-lo; sem passo concluído, o controlador de ataque pode emitir uma
   * ordem (que também abre um turno de ataque).
   * @param {number} dtSeconds
   * @private
   */
  _updateHeroPhase(dtSeconds) {
    if (this.defeated) return;
    // Se a transição da fase dos inimigos já concluiu uma célula neste quadro,
    // o passo pendente/visual espera o próximo quadro (nunca duas conclusões).
    if (this._stepCompletedThisFrame) return;
    const { completed, leftoverSeconds } = this.movement.advanceStep(dtSeconds);
    if (completed) {
      this._stepCompletedThisFrame = true;
      this._startWorldTurn();
      if (!this.defeated && leftoverSeconds > 0) {
        this._advanceHeroVisual(leftoverSeconds);
      }
      return;
    }
    this._evaluateHeroCombat(dtSeconds);
  }

  /**
   * Fase dos inimigos: os inimigos animam seus passos em paralelo e o herói
   * tem apenas o avanço **visual** do próximo passo (limitado ao fim da célula,
   * sem concluir nada). O tempo do quadro é dividido pelo tempo restante do
   * turno (passos + hold de ataque); quando o turno termina, a fase do herói
   * começa no mesmo quadro e o tempo excedente é devolvido para o laço.
   *
   * A conclusão lógica do passo pendente acontece aqui, já com a fase
   * restaurada para `hero`: se havia passo pendente ele é concluído e abre
   * exatamente um novo turno; o excedente vira avanço visual do próximo passo
   * (que nunca conclui outra célula). Se não havia passo pendente, o excedente
   * segue para a fase do herói (comando guardado, espera ou combate).
   * @param {number} dtSeconds
   * @returns {{finished: boolean, leftoverSeconds: number}}
   * @private
   */
  _updateEnemyPhase(dtSeconds) {
    const timing = resolveEnemyPhaseTiming({
      enemies: this.enemies,
      holdMs: this._worldTurnHoldMs,
      deltaSeconds: dtSeconds,
    });
    const elapsedSeconds = timing.elapsedSeconds;

    this.heroCombat.tick(elapsedSeconds);
    this._advanceHeroVisual(elapsedSeconds);
    this._advanceEnemyMovements(elapsedSeconds);
    if (timing.finished) {
      this._worldTurnHoldMs = 0;
    } else {
      this._worldTurnHoldMs = Math.max(
        0,
        this._worldTurnHoldMs - elapsedSeconds * 1000,
      );
    }

    if (!timing.finished) {
      return { finished: false, leftoverSeconds: 0 };
    }

    // Fim do turno dos inimigos: a partir daqui vale novamente a fase do herói.
    this.turnPhase = TURN_PHASES.HERO;
    this._applyBufferedCommand();
    if (this.defeated) {
      return { finished: true, leftoverSeconds: 0 };
    }

    if (this.movement.isStepPending && !this._stepCompletedThisFrame) {
      this._completePendingStepAtTransition(timing.leftoverSeconds);
      return { finished: true, leftoverSeconds: 0 };
    }

    return { finished: true, leftoverSeconds: timing.leftoverSeconds };
  }

  /**
   * Conclui o passo pendente no fim do turno dos inimigos: incrementa uma única
   * vez `completedSteps`, reavalia o combate no limite (pode replanejar ou
   * atacar, abrindo o turno dos inimigos) e, se nada interveio, abre o turno de
   * movimento da célula recém-concluída. O tempo excedente do quadro é aplicado
   * visualmente ao próximo passo, sem concluir outra célula.
   * @param {number} leftoverSeconds
   * @private
   */
  _completePendingStepAtTransition(leftoverSeconds) {
    if (!this.movement.completePendingStep()) {
      this.hero.refresh();
      return;
    }
    this._stepCompletedThisFrame = true;
    // O tempo restante do quadro já pertence à fase do herói: atualiza a
    // recarga uma única vez antes de reavaliar o combate no limite.
    this.heroCombat.tick(leftoverSeconds);
    this._evaluateHeroCombat(0);
    if (this.defeated) {
      this.hero.refresh();
      return;
    }
    if (this.turnPhase === TURN_PHASES.HERO) {
      this._startWorldTurn();
    }
    if (this.turnPhase === TURN_PHASES.ENEMIES && !this.defeated) {
      this._advanceHeroVisual(leftoverSeconds);
    }
    this.hero.refresh();
  }

  /**
   * Avança apenas a interpolação visual do herói (sem concluir passos) e
   * sincroniza sprite e sombra. Devolve o tempo excedente em segundos.
   * @param {number} deltaSeconds
   * @returns {number}
   * @private
   */
  _advanceHeroVisual(deltaSeconds) {
    if (this.defeated || !this.movement.isMoving) return 0;
    const leftover = this.movement.advanceVisual(deltaSeconds);
    this.hero.refresh();
    return leftover;
  }

  /**
   * Avalia a ordem de ataque do herói (recarga, aproximação e golpe). Com
   * `deltaSeconds = 0` reavalia a célula recém-concluída sem consumir tempo
   * duas vezes no mesmo quadro.
   * @param {number} deltaSeconds
   * @private
   */
  _evaluateHeroCombat(deltaSeconds) {
    const events = this.heroCombat.update(deltaSeconds, {
      getTarget: (id) => this._getCombatTarget(id),
    });
    this._handleHeroCombatEvents(events);
  }

  /** @private */
  _heroTurnCell() {
    const position = this.movement.position;
    return { x: Math.round(position.x), y: Math.round(position.y) };
  }

  /**
   * Inicia o turno dos inimigos: todo passo concluído, tentativa válida de
   * ataque do herói ou espera concede a cada inimigo vivo uma ação normal da
   * IA (atacar, mover ou aguardar), decidida em `EnemyAI.takeTurn`. Os eventos
   * de ataque de qualquer turno são resolvidos por `_handleEnemyAttack` (dano,
   * feedback e derrota) e os passos iniciados são animados durante a fase de
   * inimigos, mantendo o hold máximo das animações de ataque.
   * Também avança o contador do Vigia do Abismo e processa avisos/surgimento.
   * @param {{attackTargetId?: string | null, wait?: boolean}} [options]
   * @private
   */
  _startWorldTurn({ attackTargetId = null, wait = false } = {}) {
    if (this.defeated) return;

    // --- Avança contador do Vigia do Abismo ---
    if (this.abyssalWatcher) {
      const heroCell = this._heroTurnCell();
      const { newState, events } = advanceTurn(this.abyssalWatcher, {
        heroCell,
        map: this.map,
        enemies: this.enemies,
      });
      this.abyssalWatcher = newState;

      // Processa eventos de aviso/surgimento
      for (const event of events) {
        if (event.type === 'warning') {
          this.hud?.setStatus(event.message, { tone: 'warn', durationMs: 4000 });
        } else if (event.type === 'watcher_spawn') {
          this.hud?.setStatus(event.message, { tone: 'warn', durationMs: 5000 });
        }
      }
      // Enquanto o surgimento estiver pendente, tenta posicionar o Vigia a cada
      // turno (inclusive após falhas anteriores), sem repetir o aviso do turno 155.
      if (this.abyssalWatcher.pendingSpawn && !this.abyssalWatcher.spawned) {
        this._trySpawnAbyssalWatcher();
      }
    }

    this.turnPhase = TURN_PHASES.ENEMIES;
    this._worldTurnHoldMs = 0;
    const heroCell = this._heroTurnCell();
    const heroContext = { x: heroCell.x, y: heroCell.y, alive: true };
    // As próximas células da rota do herói ficam reservadas neste turno: um
    // inimigo não pode terminar o passo onde o herói já vai entrar em seguida.
    const blockedCells = this.movement.remainingCells;
    const results = wait
      ? runWaitTurn({ enemies: this.enemies, hero: heroContext })
      : attackTargetId !== null
        ? runHeroAttackTurn({
            enemies: this.enemies,
            hero: heroContext,
            targetId: attackTargetId,
            blockedCells,
          })
        : runEnemyMoveTurn({
            enemies: this.enemies,
            hero: heroContext,
            blockedCells,
          });

    for (const result of results) {
      const enemy = this._findEnemy(result.enemyId);
      if (!enemy) continue;
      for (const event of result.events ?? []) {
        if (event.type !== AI_EVENTS.ATTACK) continue;
        const animationMs =
          (enemy.definition.attackAnimationSeconds ?? 0) * 1000;
        this._worldTurnHoldMs = Math.max(this._worldTurnHoldMs, animationMs);
        this._handleEnemyAttack(enemy, event);
      }
    }
    this._refreshHud(true);
  }

  /**
   * Consome a espera do herói: ele permanece parado e os inimigos executam um
   * turno normal de IA (podem atacar se estiverem hostis e ao alcance, ou
   * mover/aguardar), sem alterar `completedSteps`.
   * @private
   */
  _startWaitTurn() {
    if (this.defeated || this.inventoryOpen) return;
    this.pendingCommand = null;
    this.heroCombat?.cancel();
    this.navigator?.cancel({ dropUnstarted: true });
    this._syncRouteVisuals();
    this._startWorldTurn({ wait: true });
  }

  /**
   * Tenta fazer o Vigia do Abismo surgir no mapa.
   * Busca uma célula válida (caminhável, não ocupada, distância mínima do herói).
   * Se falhar, mantém o spawn pendente para tentar no próximo turno.
   * @private
   */
  _trySpawnAbyssalWatcher() {
    if (!this.abyssalWatcher?.pendingSpawn || this.abyssalWatcher?.spawned) return;

    const heroCell = this._heroTurnCell();
    const { newState, spawnCell } = trySpawnWatcher(this.abyssalWatcher, {
      heroCell,
      map: this.map,
      enemies: this.enemies,
      // A visão real da cena prioriza células fora do que o jogador enxerga.
      isVisibleToHero: (x, y) => Boolean(this.vision?.isVisible(x, y)),
    });
    this.abyssalWatcher = newState;

    if (!spawnCell) {
      // Falha no posicionamento: mantém pendente para próximo turno
      return;
    }

    // Sucesso: cria a IA e entidade do Vigia
    const watcherId = this.abyssalWatcher.watcherId;
    const definition = ENEMY_TYPES.abyssal_watcher;
    const ai = new AbyssalWatcherAI({
      id: watcherId,
      x: spawnCell.x,
      y: spawnCell.y,
      facing: 'nw',
      map: this.map,
      config: definition.ai,
      tileDuration: definition.tileDurationSeconds,
    });
    const stats = createStats(definition.stats); // Sem escalonamento
    const entity = new Enemy(this, { ai, definition, stats });

    const watcherData = {
      id: watcherId,
      type: 'abyssal_watcher',
      definition,
      ai,
      entity,
      stats,
      xpAwarded: true, // Marca como já "premiado" (sem XP)
    };

    this.enemies.push(watcherData);
    this._refreshHud(true);

    // Feedback visual: efeito de surgimento
    const world = gridToWorld(spawnCell.x, spawnCell.y);
    this._spawnFloatingText('O VIGIA CHEGOU!', world.x, world.y - 40, {
      tone: 'critical',
      durationMs: 2000,
    });
    this.cameras.main.shake(300, 0.006);
  }

  /**
   * Remove o Vigia do Abismo do andar atual (derrota, desaparecimento ou
   * depuração). Com `death: true` toca a animação de morte e fade; com
   * `death: false` remove a entidade visual imediatamente.
   *
   * @param {{death?: boolean, direction?: string}} [options]
   * @private
   */
  _removeAbyssalWatcher({ death = false, direction = 'se' } = {}) {
    const watcherId = this.abyssalWatcher?.watcherId ?? null;
    const watcherEnemies = this.enemies.filter(
      (enemy) => enemy.type === 'abyssal_watcher',
    );
    for (const watcher of watcherEnemies) {
      watcher.ai.kill();
      if (death) {
        watcher.entity.playDeath(direction);
      } else {
        watcher.entity.destroy();
      }
    }
    if (watcherEnemies.length > 0 || watcherId) {
      this.enemies = this.enemies.filter(
        (enemy) => enemy.type !== 'abyssal_watcher' && enemy.id !== watcherId,
      );
    }
    if (this.abyssalWatcher) {
      this.abyssalWatcher = removeWatcher(this.abyssalWatcher);
    }
    this._refreshHud(true);
  }

  /**
   * Prepara a troca de andar para o Vigia do Abismo: remove o Vigia ativo (se
   * houver), cancela eventos/avisos pendentes e zera contador e avisos do andar.
   * Ponto de integração para um sistema de andares futuro — não cria andares.
   *
   * @param {number | null} [floorNumber] Número do novo andar (incrementa o atual se omitido).
   * @returns {ReturnType<typeof createAbyssalWatcherState>}
   */
  transitionToFloor(floorNumber = null) {
    const base = this.abyssalWatcher ?? createAbyssalWatcherState();
    const nextFloor = Number.isInteger(floorNumber)
      ? floorNumber
      : (base.currentFloor ?? 0) + 1;
    // Remove o Vigia (se ativo) e qualquer entidade dele sem animação de morte.
    this._removeAbyssalWatcher({ death: false });
    // Cancela avisos/surgimento pendentes e zera contador do novo andar.
    this.abyssalWatcher = resetForNewFloor(base, nextFloor);
    this._refreshHud(true);
    return this.abyssalWatcher;
  }

  /**
   * Reinicia o sistema do Vigia para um novo andar (chamado na transição).
   * @private
   */
  _resetAbyssalWatcherForNewFloor() {
    return this.transitionToFloor();
  }

  /**
   * @param {number} dtSeconds
   * @private
   */
  _advanceEnemyMovements(dtSeconds) {
    for (const enemy of this.enemies) {
      if (enemy.ai.movement.isMoving) enemy.ai.movement.update(dtSeconds);
    }
  }

  /**
   * Atualiza animações, timers visuais e posição interpolada dos inimigos.
   * @param {number} deltaMs
   * @private
   */
  _updateEnemyVisuals(deltaMs) {
    for (const enemy of this.enemies) enemy.entity.update(deltaMs);
  }

  /**
   * Instancia a IA pura e a entidade visual de um inimigo declarado no mapa.
   *
   * O escalonamento é resolvido uma única vez, aqui, com o nível atual do
   * herói: o inimigo vivo mantém esses atributos mesmo que o herói suba de
   * nível depois (a definição-base em `ENEMY_TYPES` nunca é alterada).
   * @param {object} data Registro de `map.enemies`.
   * @returns {{id: string, type: string, definition: object, ai: EnemyAI, entity: Enemy, stats: object, xpAwarded: boolean}}
   * @private
   */
  _createEnemy(data) {
    const definition = data.definition;
    const ai = new EnemyAI({
      id: data.id,
      x: data.x,
      y: data.y,
      facing: data.facing,
      patrol: data.patrol,
      map: this.map,
      config: definition,
    });
    const heroLevel = this.progression?.level ?? 1;
    const stats = createStats(computeScaledEnemyStats(definition, heroLevel));
    const entity = new Enemy(this, { ai, definition, stats });
    return {
      id: data.id,
      type: data.type,
      definition,
      ai,
      entity,
      stats,
      xpAwarded: false,
    };
  }

  /**
   * @param {string} id
   * @returns {object | null}
   * @private
   */
  _findEnemy(id) {
    return this.enemies.find((enemy) => enemy.id === id) ?? null;
  }

  /**
   * Células ocupadas por inimigos vivos bloqueiam o planejamento do herói.
   * @param {number} x
   * @param {number} y
   * @returns {boolean}
   * @private
   */
  _isCellOccupiedByEnemy(x, y) {
    return this.enemies.some(
      (enemy) =>
        enemy.ai.alive && enemy.ai.cell.x === x && enemy.ai.cell.y === y,
    );
  }

  /**
   * Áreas de clique dinâmicas dos inimigos vivos (acompanham a interpolação).
   * @returns {Array<object>}
   * @private
   */
  _buildEnemyPickables() {
    const pickables = [];
    for (const enemy of this.enemies) {
      // Inimigos fora da visão atual não podem ser apontados nem clicados.
      if (!this._visibleEnemyIds.has(enemy.id)) continue;
      const pickable = enemy.entity.buildPickable();
      if (pickable) pickables.push(pickable);
    }
    return pickables;
  }

  /**
   * @param {string} id
   * @returns {{cell: {x: number, y: number}, alive: boolean} | null}
   * @private
   */
  _getCombatTarget(id) {
    const enemy = this._findEnemy(id);
    if (!enemy || !enemy.ai.alive || enemy.stats.hp <= 0) return null;
    return { cell: enemy.ai.cell, alive: true };
  }

  /**
   * Resolve o golpe de um inimigo contra o herói, com dano, feedback e derrota.
   * @param {object} enemy
   * @param {{direction: string, target: {x: number, y: number}}} event
   * @private
   */
  _handleEnemyAttack(enemy, event) {
    if (this.defeated) return;
    enemy.entity.playAttack(event.direction);

    const result = resolveAttack(enemy.stats, this.heroStats);
    this.heroStats = result.defender;

    const heroWorld = gridToWorld(
      this.movement.position.x,
      this.movement.position.y,
    );
    if (result.hit) {
      this.hero.flashHit();
      this.cameras.main.shake(
        COMBAT_CONFIG.cameraShakeMs,
        COMBAT_CONFIG.cameraShakeIntensity,
      );
      this._spawnHitSpark(heroWorld.x, heroWorld.y - HIT_SPARK_OFFSET_Y);
      this._spawnDamageFeedback(heroWorld.x, heroWorld.y, result);
      const criticalPrefix = result.critical ? "CRÍTICO! " : "";
      this.hud?.setStatus(
        `${criticalPrefix}O ${enemy.definition.name} acertou você: −${result.damage} PV (${result.hpAfter}/${result.defender.maxHp}).`,
        { tone: "warn", durationMs: 1700 },
      );
    } else {
      this._spawnFloatingText("Esquiva!", heroWorld.x, heroWorld.y, {
        tone: "miss",
        durationMs: COMBAT_CONFIG.floatingTextLifetimeMs,
      });
      this.hud?.setStatus(
        `Você desviou do ataque do ${enemy.definition.name}.`,
        {
          tone: "info",
          durationMs: 1400,
        },
      );
    }

    if (result.defeated) {
      this._handleHeroDefeat();
    } else {
      this._refreshHud(true);
    }
  }

  /**
   * Consome os eventos do controlador de ataque do herói.
   * @param {Array<object>} events
   * @private
   */
  _handleHeroCombatEvents(events) {
    for (const event of events) {
      if (event.type === HERO_COMBAT_EVENTS.ATTACK) {
        this._handleHeroAttack(event);
      } else if (event.type === HERO_COMBAT_EVENTS.UNREACHABLE) {
        const enemy = this._findEnemy(event.targetId);
        if (enemy) {
          this._showBlockedMarker(enemy.ai.cell.x, enemy.ai.cell.y);
          this.hud?.setStatus(
            `Sem rota até ${enemy.definition.name} em ${formatCell(enemy.ai.cell)}.`,
            { tone: "warn" },
          );
        }
      }
    }
  }

  /**
   * Resolve o golpe do herói contra um inimigo (dano, feedback, morte).
   * @param {{targetId: string, direction: string}} event
   * @private
   */
  _handleHeroAttack(event) {
    const enemy = this._findEnemy(event.targetId);
    this.hero.playAttack(event.direction);
    if (!enemy || !enemy.ai.alive) {
      this._refreshHud(true);
      return;
    }

    const result = resolveAttack(this.heroStats, enemy.stats);
    enemy.stats = result.defender;
    enemy.entity.setStats(enemy.stats);

    const sprite = enemy.entity.sprite;
    const anchorX = sprite.x;
    const anchorY = sprite.y;
    if (result.hit) {
      enemy.entity.flashHit();
      this._spawnHitSpark(anchorX, anchorY - HIT_SPARK_OFFSET_Y);
      this._spawnDamageFeedback(anchorX, anchorY, result);
    } else {
      this._spawnFloatingText("Esquiva!", anchorX, anchorY, {
        tone: "miss",
        durationMs: COMBAT_CONFIG.floatingTextLifetimeMs,
      });
    }

    if (result.defeated) {
      // Vigia do Abismo: não concede XP, remove permanentemente do andar
      if (enemy.type === 'abyssal_watcher') {
        this._removeAbyssalWatcher({ death: true, direction: event.direction });
        this.hud?.setStatus(
          `${enemy.definition.name} foi banido de volta ao abismo!`,
          { tone: 'good', durationMs: 3000 },
        );
      } else {
        enemy.ai.kill();
        enemy.entity.playDeath(event.direction);
        const award = this._awardEnemyXp(enemy);
        const xpText = award?.awarded ? ` +${award.xpGained} XP.` : "";
        const criticalPrefix = result.critical ? "CRÍTICO! " : "";
        this.hud?.setStatus(
          `${criticalPrefix}${enemy.definition.name} derrotado!${xpText}`,
          {
            tone: "good",
            durationMs: award?.outcome?.levelsGained > 0 ? 3200 : 2400,
          },
        );
      }
    } else {
      enemy.ai.onAttacked(this._heroTurnCell());
      const criticalPrefix = result.critical ? "CRÍTICO! " : "";
      this.hud?.setStatus(
        result.hit
          ? `${criticalPrefix}Você acertou no ${enemy.definition.name}: −${result.damage} PV (${enemy.stats.hp}/${enemy.stats.maxHp}).`
          : `${enemy.definition.name} desviou do ataque.`,
        { tone: result.hit ? "good" : "info", durationMs: 1700 },
      );
    }
    this._refreshHud(true);
    // O ataque do herói abre um turno dos inimigos: cada um recebe sua ação
    // normal da IA (o alvo vivo pode revidar pelo ataque emitido em takeTurn).
    this._startWorldTurn({ attackTargetId: enemy.id });
  }

  /**
   * Concede a XP do inimigo derrotado uma única vez, aplica a evolução de
   * nível (atributos-base, equipamentos, HP parcial e feedback) e devolve o
   * resultado puro. Inimigos vivos ou já premiados não recebem XP de novo.
   * @param {object} enemy
   * @returns {object | null}
   * @private
   */
  _awardEnemyXp(enemy) {
    if (!enemy || enemy.xpAwarded) return null;
    const award = awardDefeatExperience(this.progression, enemy.definition, {
      defeated: true,
      alreadyAwarded: enemy.xpAwarded,
    });
    if (!award.awarded) return award;
    enemy.xpAwarded = true;
    this.progression = award.progression;
    const outcome = award.outcome;
    if (outcome.levelsGained > 0) {
      this._applyLevelUp(outcome.previousLevel, outcome.level, outcome.levelsGained);
    }
    return award;
  }

  /**
   * Aplica a evolução de nível: recalcula os atributos-base pela tabela,
   * reaplica os bônus dos equipamentos (sem duplicar), acrescenta aos PV
   * atuais apenas o aumento positivo do PV máximo (sem cura total) e dispara
   * um único aviso discreto, mesmo quando vários níveis são ganhos de uma vez.
   * @param {number} previousLevel
   * @param {number} newLevel
   * @param {number} levelsGained
   * @private
   */
  _applyLevelUp(previousLevel, newLevel, levelsGained) {
    const previousStats = this.heroStats;
    const next = this._computeHeroStats(newLevel);
    this.heroStats = carryHpOnMaxHpIncrease(previousStats, next);
    this.hud?.showLevelUp({
      previousLevel,
      level: newLevel,
      levelsGained,
      gains: getLevelStatDeltas(previousLevel, newLevel),
      isMaxLevel: newLevel >= MAX_LEVEL,
    });
  }

  /**
   * Monta os atributos-base do herói para um nível da tabela, mantendo CRIT
   * independente da progressão (`HERO_COMBAT_STATS.crit`).
   * @param {number} level Nível entre 1 e 99.
   * @returns {Readonly<object>}
   * @private
   */
  _buildHeroBaseStats(level) {
    const entry = getLevelEntry(level);
    return createStats({
      maxHp: entry.maxHp,
      atk: entry.atk,
      def: entry.def,
      eva: entry.eva,
      acc: entry.acc,
      int: entry.int,
      mdef: entry.mdef,
      crit: HERO_COMBAT_STATS.crit,
    });
  }

  /**
   * Calcula os atributos finais do herói para um nível e os bônus atuais dos
   * equipamentos. Sem `currentHp`, os PV ficam cheios; com `currentHp`, os PV
   * atuais são preservados e limitados ao novo máximo.
   * @param {number} level
   * @param {number} [currentHp]
   * @returns {Readonly<object>}
   * @private
   */
  _computeHeroStats(level, currentHp) {
    const base = this._buildHeroBaseStats(level);
    const bonused = withStatBonuses(
      base,
      computeEquipmentBonuses(this.inventory),
    );
    if (!Number.isFinite(currentHp)) {
      return createStats({ ...bonused, hp: bonused.maxHp });
    }
    const hp = Math.max(0, Math.min(bonused.maxHp, currentHp));
    return createStats({ ...bonused, hp });
  }

  /**
   * Encerra a cena de combate com a derrota do herói: bloqueia ações, mostra o
   * estado "Derrotado" e o overlay de reinício.
   * @private
   */
  _handleHeroDefeat() {
    if (this.defeated) return;
    this.defeated = true;
    this.waitQueued = false;
    this.pendingCommand = null;
    this._closeDoorPrompt();
    this._closeUiPanel();
    this.heroCombat.cancel();
    this.hero.markDefeated();
    this._hideCursor();
    this._setTargetMarker(null);
    this._resetRouteVisuals();
    this.hud?.clearLevelUp();
    this._refreshHud(true);
    this.hud?.showDefeat();
    this.hud?.setStatus("Você foi derrotado. Pressione R para reiniciar.", {
      tone: "warn",
      durationMs: 3200,
    });
  }

  /**
   * Reinicia a dungeon após a derrota (botão ou tecla R).
   * @private
   */
  _restart() {
    if (!this.defeated || this._restarting) return;
    this._restarting = true;
    this.waitQueued = false;
    this.pendingCommand = null;
    this._closeDoorPrompt();
    this._closeUiPanel();
    this.hud?.hideDefeat();
    this.hud?.clearFloatingTexts();
    this.scene.restart();
  }

  /**
   * @param {string} text
   * @param {number} worldX
   * @param {number} worldY
   * @param {{tone?: string, durationMs?: number}} [options]
   * @private
   */
  _spawnFloatingText(text, worldX, worldY, options = {}) {
    if (!this.hud) return;
    const camera = this.cameras.main;
    const view = camera.worldView;
    const screenX = (worldX - view.x) * camera.zoom;
    const screenY =
      (worldY - COMBAT_CONFIG.floatingTextOffsetY - view.y) * camera.zoom;
    this.hud.spawnFloatingText(text, screenX, screenY, options);
  }

  /**
   * Exibe o número de dano sobre o alvo; acertos críticos usam o texto
   * "CRÍTICO! −N" e o tom destacado, sem alterar dano normal ou esquiva.
   *
   * @param {number} worldX
   * @param {number} worldY
   * @param {{damage: number, critical?: boolean}} result
   * @private
   */
  _spawnDamageFeedback(worldX, worldY, result) {
    const durationMs = COMBAT_CONFIG.floatingTextLifetimeMs;
    if (result.critical) {
      this._spawnFloatingText(`CRÍTICO! −${result.damage}`, worldX, worldY, {
        tone: "critical",
        durationMs,
      });
      return;
    }
    this._spawnFloatingText(`−${result.damage}`, worldX, worldY, {
      tone: "damage",
      durationMs,
    });
  }

  /**
   * @param {number} worldX
   * @param {number} worldY
   * @private
   */
  _spawnHitSpark(worldX, worldY) {
    const spark = this.add
      .image(worldX, worldY, "fx_hit_spark")
      .setDepth(DEPTH_LAYERS.BLOCKED_MARKER - 1)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setScale(0.55);
    this.tweens.add({
      targets: spark,
      scale: 1.05,
      alpha: { from: 1, to: 0 },
      angle: 24,
      duration: 220,
      ease: "Quad.easeOut",
      onComplete: () => spark.destroy(),
    });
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
        "bg_abyss",
      )
      .setOrigin(0, 0)
      .setDepth(DEPTH_LAYERS.BACKGROUND);
  }

  /** @private */
  _createFloorAndDecals() {
    // Pisos normais
    for (const floor of this.sceneModel.floors) {
      const image = this.add
        .image(floor.x, floor.y, floor.texture)
        .setDepth(floor.depth);
      this._registerTerrainVisual(floor.tileX, floor.tileY, image);
    }

    // Decalques e água animada
    for (const decal of this.sceneModel.decals) {
      // Água da caverna
      if (decal.texture === "decal_cave_water") {
        const sprite = this.add
          .sprite(decal.x, decal.y, decal.texture)
          .setDepth(decal.depth);
        sprite.play("decal_cave_water_flow");
        this._registerTerrainVisual(decal.tileX, decal.tileY, sprite);
        continue;
      }

      // Outros decalques permanecem estáticos
      const image = this.add
        .image(decal.x, decal.y, decal.texture)
        .setDepth(decal.depth);
      this._registerTerrainVisual(decal.tileX, decal.tileY, image);
    }

    // Trilhos (overlay de piso, sem colisão)
    for (const rail of this.sceneModel.rails) {
      const image = this.add
        .image(rail.x, rail.y, rail.texture)
        .setOrigin(rail.originX, rail.originY)
        .setDepth(rail.depth);
      this._registerTerrainVisual(rail.tileX, rail.tileY, image);
    }
  }

  /**
   * Registra um elemento visual de piso/decalque/trilho na célula para que a
   * visão restrita à sala possa ocultar ou escurecer a célula.
   *
   * @param {number} tileX
   * @param {number} tileY
   * @param {Phaser.GameObjects.GameObject} object
   * @private
   */
  _registerTerrainVisual(tileX, tileY, object) {
    const key = `${tileX},${tileY}`;
    let entry = this._terrainVisuals.get(key);
    if (!entry) {
      entry = { tileX, tileY, items: [] };
      this._terrainVisuals.set(key, entry);
    }
    entry.items.push({ object, baseAlpha: 1, tintable: true, shadow: false });
  }

  /** @private */
  _createWallsAndPortal() {
    for (const wall of this.sceneModel.walls) {
      const image = this.add
        .image(wall.x, wall.y, wall.texture)
        .setOrigin(0.5, WALL_ORIGIN_Y)
        .setDepth(wall.depth);
      this._registerWallItem(
        wall.tileX,
        wall.tileY,
        wall.depth,
        wall.x,
        wall.y,
        image,
        1,
      );
    }

    for (const door of this.sceneModel.doors) {
      const image = this.add
        .image(door.x, door.y, door.texture)
        .setOrigin(0.5, WALL_ORIGIN_Y)
        .setDepth(door.depth);
      this._registerWallItem(
        door.tileX,
        door.tileY,
        door.depth,
        door.x,
        door.y,
        image,
        1,
      );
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
        ease: "Sine.easeInOut",
      });
      this._registerWallItem(
        portal.tileX,
        portal.tileY,
        portal.depth,
        0,
        0,
        glow,
        portal.alpha,
        { glow: true },
      );
    }
  }

  /** @private */
  _createProps() {
    for (const prop of this.sceneModel.props) {
      const cells = this._propCellsById.get(prop.id) ?? [
        { x: prop.tileX, y: prop.tileY },
      ];
      const group = { cells, items: [] };
      const shadow = PROP_SHADOWS[prop.type];
      if (shadow) {
        const ellipse = this.add
          .ellipse(
            prop.x + (shadow.offsetX ?? 0),
            prop.y + shadow.offsetY,
            shadow.width,
            shadow.height,
            0x000000,
            shadow.alpha,
          )
          .setDepth(prop.depth - 0.3);
        group.items.push({
          object: ellipse,
          baseAlpha: 1,
          tintable: false,
          shadow: true,
        });
      }

      if (prop.animation) {
        const sprite = this.add
          .sprite(prop.x, prop.y, prop.texture, 0)
          .setOrigin(prop.originX, prop.originY)
          .setScale(prop.scale)
          .setDepth(prop.depth);
        sprite.play(prop.animation);
        // Dessincroniza células vizinhas para a água não pulsar em bloco.
        sprite.anims.setProgress(((prop.tileX + prop.tileY) * 0.23) % 1);
        group.items.push({
          object: sprite,
          baseAlpha: 1,
          tintable: true,
          shadow: false,
        });
        this._propVisuals.push(group);
        continue;
      }

      const image = this.add
        .image(prop.x, prop.y, prop.texture)
        .setOrigin(prop.originX, prop.originY)
        .setScale(prop.scale)
        .setDepth(prop.depth);

      group.items.push({
        object: image,
        baseAlpha: 1,
        tintable: true,
        shadow: false,
      });
      this._propVisuals.push(group);
    }
  }

  /** @private */
  _createLanterns() {
    this.sceneModel.lanterns.forEach((lantern, index) => {
      const sprite = this.add
        .sprite(lantern.x, lantern.y, lantern.texture, 0)
        .setOrigin(lantern.originX, lantern.originY)
        .setFlipX(lantern.flipX)
        .setDepth(lantern.depth);
      sprite.play(lantern.animation);
      sprite.anims.setProgress((index * 0.27) % 1);
      // Participa da oclusão da parede como tochas e chamas.
      this._registerWallItem(
        lantern.tileX,
        lantern.tileY,
        lantern.depth,
        lantern.x,
        lantern.y,
        sprite,
        1,
      );
    });
  }

  /** @private */
  _createTorches() {
    const torches = this.sceneModel.torches;
    torches.forEach((torch, index) => {
      const glow = this.add
        .image(torch.glow.x, torch.glow.y, "fx_torch_glow")
        .setOrigin(torch.glow.originX, torch.glow.originY)
        .setScale(torch.glow.scale)
        .setAlpha(torch.glow.alpha)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(torch.glow.depth);

      const sconce = this.add
        .image(torch.sconce.x, torch.sconce.y, "torch_sconce")
        .setOrigin(torch.sconce.originX, torch.sconce.originY)
        .setDepth(torch.sconce.depth);
      this._registerWallItem(
        torch.tileX,
        torch.tileY,
        torch.sconce.depth,
        0,
        0,
        sconce,
        1,
      );

      const flame = this.add
        .sprite(torch.flame.x, torch.flame.y, "fx_torch_flame", 0)
        .setOrigin(torch.flame.originX, torch.flame.originY)
        .setDepth(torch.flame.depth);
      flame.play("torch_flame_burn");
      // Dessincroniza levemente a chama de cada tocha para não piscarem juntas.
      flame.anims.setProgress((index * 0.37) % 1);
      this._registerWallItem(
        torch.tileX,
        torch.tileY,
        torch.flame.depth,
        0,
        0,
        flame,
        1,
      );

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
        ease: "Sine.easeInOut",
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
        .image(x, y, "fx_dust_speck")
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
        ease: "Sine.easeOut",
        onRepeat: () => {
          dust.y = y;
        },
      });
    }
  }

  /** @private */
  _createMarkers() {
    this.cursorMarker = this.add
      .image(0, 0, "fx_tile_cursor")
      .setAlpha(MARKER_CONFIG.cursorAlpha)
      .setVisible(false);

    this.targetMarker = this.add
      .image(0, 0, "fx_target_marker")
      .setVisible(false);
    this.tweens.add({
      targets: this.targetMarker,
      scale: { from: 0.92, to: 1.08 },
      duration: MARKER_CONFIG.targetPulseDurationMs,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });

    this.blockedMarker = this.add
      .image(0, 0, "fx_blocked_marker")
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
  _registerWallItem(
    tileX,
    tileY,
    depth,
    x,
    y,
    object,
    baseAlpha,
    { glow = false } = {},
  ) {
    const key = `${tileX},${tileY}`;
    let entry = this._wallOccluderByKey.get(key);
    if (!entry) {
      entry = {
        tileX,
        tileY,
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
        visibility: CELL_VISIBILITY.UNSEEN,
      };
      this._wallOccluderByKey.set(key, entry);
      this.wallOccluders.push(entry);
    }
    const item = { object, baseAlpha };
    if (glow) entry.glowItems.push(item);
    else entry.items.push(item);
  }

  // ---------------------------------------------------------------------------
  // Visão restrita à sala atual + memória do mapa (estilo Stoneshard)
  // ---------------------------------------------------------------------------

  /** Célula arredondada atual do herói para a visão. @private */
  _heroVisionCell() {
    const position = this.movement.position;
    return { x: Math.round(position.x), y: Math.round(position.y) };
  }

  /**
   * Atualiza a visão do herói e sincroniza o cenário: esconde células nunca
   * reveladas, escurece a memória do mapa e oculta inimigos fora da visão.
   * O trabalho pesado de células só roda quando a célula do herói muda.
   *
   * @param {boolean} [force=false] Reaplica o estado visual mesmo sem mudança.
   * @private
   */
  _updateVisibility(force = false) {
    if (!this.vision) return;
    const origin = this._heroVisionCell();
    const changed = this.vision.update(origin);
    if (
      changed ||
      force ||
      this.vision.revision !== this._lastAppliedVisionRevision
    ) {
      this._applyCellVisibility();
      this._lastAppliedVisionRevision = this.vision.revision;
    }
    this._syncEnemyVisibility();
  }

  /**
   * Aplica o estado de visão a pisos, decalques, trilhos, props e paredes.
   * @private
   */
  _applyCellVisibility() {
    if (!this.vision) return;
    for (const entry of this._terrainVisuals.values()) {
      const state = this.vision.stateAt(entry.tileX, entry.tileY);
      for (const item of entry.items) this._applyVisibilityToItem(item, state);
    }

    for (const entry of this._propVisuals) {
      let visible = false;
      let explored = false;
      for (const cell of entry.cells) {
        const state = this.vision.stateAt(cell.x, cell.y);
        if (state === CELL_VISIBILITY.VISIBLE) {
          visible = true;
          break;
        }
        if (state === CELL_VISIBILITY.EXPLORED) explored = true;
      }
      const state = visible
        ? CELL_VISIBILITY.VISIBLE
        : explored
          ? CELL_VISIBILITY.EXPLORED
          : CELL_VISIBILITY.UNSEEN;
      for (const item of entry.items) this._applyVisibilityToItem(item, state);
    }

    for (const entry of this.wallOccluders) {
      const state = this.vision.stateAt(entry.tileX, entry.tileY);
      entry.visibility = state;
      if (state === CELL_VISIBILITY.EXPLORED) {
        for (const item of entry.items) {
          item.object.setTint(FOG_OF_WAR_CONFIG.exploredTint);
        }
      } else if (state === CELL_VISIBILITY.VISIBLE) {
        for (const item of entry.items) item.object.clearTint();
      }
    }
  }

  /**
   * @param {{object: Phaser.GameObjects.GameObject, baseAlpha: number, tintable: boolean, shadow: boolean}} item
   * @param {'visible' | 'explored' | 'unseen'} state
   * @private
   */
  _applyVisibilityToItem(item, state) {
    const object = item.object;
    if (state === CELL_VISIBILITY.UNSEEN) {
      object.setVisible(false);
      return;
    }
    object.setVisible(true);
    if (state === CELL_VISIBILITY.EXPLORED) {
      const factor = item.shadow
        ? FOG_OF_WAR_CONFIG.exploredShadowAlpha
        : FOG_OF_WAR_CONFIG.exploredAlpha;
      object.setAlpha((item.baseAlpha ?? 1) * factor);
      if (item.tintable && typeof object.setTint === "function") {
        object.setTint(FOG_OF_WAR_CONFIG.exploredTint);
      }
      return;
    }
    object.setAlpha(item.baseAlpha ?? 1);
    if (item.tintable && typeof object.clearTint === "function") {
      object.clearTint();
    }
  }

  /**
   * Mostra ou esconde cada inimigo conforme a célula interpolada em que ele
   * está; apenas inimigos vivos e visíveis podem ser clicados/destacados.
   * @private
   */
  _syncEnemyVisibility() {
    if (!this.vision) return;
    const visibleIds = new Set();
    for (const enemy of this.enemies) {
      const position = enemy.ai.movement.position;
      const cellX = Math.round(position.x);
      const cellY = Math.round(position.y);
      const visible =
        this.vision.stateAt(cellX, cellY) === CELL_VISIBILITY.VISIBLE;
      enemy.entity.setWorldVisible(visible);
      if (visible && enemy.ai.alive) visibleIds.add(enemy.id);
    }
    this._visibleEnemyIds = visibleIds;
  }

  /**
   * Ajusta suavemente a opacidade das paredes que estão à frente do herói e
   * cuja silhueta se sobrepõe à dele. Paredes fora da visão ficam ocultas e
   * paredes em memória ficam escuras (sem brilho de tocha/portal).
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
      const state = entry.visibility ?? CELL_VISIBILITY.UNSEEN;
      if (state === CELL_VISIBILITY.UNSEEN) {
        for (const item of entry.items) item.object.setVisible(false);
        for (const item of entry.glowItems) item.object.setVisible(false);
        continue;
      }
      if (state === CELL_VISIBILITY.EXPLORED) {
        for (const item of entry.items) {
          item.object.setVisible(true);
          item.object.setAlpha(
            item.baseAlpha * FOG_OF_WAR_CONFIG.exploredAlpha,
          );
        }
        for (const item of entry.glowItems) item.object.setVisible(false);
        continue;
      }

      const occluded =
        entry.depth > heroDepth && this._rectsOverlap(entry.bounds, heroRect);
      const target = occluded ? CELL_OCCLUSION.fadedAlpha : 1;
      if (Math.abs(target - entry.alpha) >= 1e-4) {
        entry.alpha =
          Math.abs(target - entry.alpha) < 0.004
            ? target
            : entry.alpha + (target - entry.alpha) * smoothing;
      }

      for (const item of entry.items) {
        item.object.setVisible(true);
        item.object.setAlpha(item.baseAlpha * entry.alpha);
      }
      const glowVisible = entry.alpha > 0.96;
      for (const item of entry.glowItems) {
        item.object.setVisible(glowVisible);
      }
    }
  }

  /**
   * Células de paredes que estão sendo desenhadas translúcidas para revelar o
   * herói. Elas continuam bloqueando a própria célula, mas o clique pode
   * atravessá-las até o piso visível atrás (como o jogador enxerga na tela).
   *
   * @returns {Set<string>} Chaves `"x,y"` das paredes translúcidas.
   * @private
   */
  _translucentWallCells() {
    const cells = new Set();
    if (!this.wallOccluders?.length) return cells;
    for (const entry of this.wallOccluders) {
      if (
        entry.visibility === CELL_VISIBILITY.VISIBLE &&
        entry.alpha <= 0.5
      ) {
        cells.add(`${entry.tileX},${entry.tileY}`);
      }
    }
    return cells;
  }

  /**
   * @param {{left: number, right: number, top: number, bottom: number}} a
   * @param {{left: number, right: number, top: number, bottom: number}} b
   * @returns {boolean}
   * @private
   */
  _rectsOverlap(a, b) {
    return (
      a.left < b.right &&
      a.right > b.left &&
      a.top < b.bottom &&
      a.bottom > b.top
    );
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
    this.input.on("wheel", this._onWheel, this);

    const keyboard = this.input.keyboard;
    if (keyboard) {
      keyboard.on("keydown-C", this._onRecenterKey, this);
      keyboard.on("keydown-ESC", this._onCancelKey, this);
      keyboard.on("keydown-I", this._onInventoryKey, this);
      keyboard.on("keydown-R", this._onRestartKey, this);
      keyboard.on("keydown-PLUS", this._onZoomInKey, this);
      keyboard.on("keydown-NUMPAD_ADD", this._onZoomInKey, this);
      keyboard.on("keydown-MINUS", this._onZoomOutKey, this);
      keyboard.on("keydown-NUMPAD_SUBTRACT", this._onZoomOutKey, this);
      // Depuração do Vigia do Abismo (apenas com ?debug)
      keyboard.on("keydown-F1", this._debugAdvanceWatcherTurn, this);
      keyboard.on("keydown-F2", this._debugSetWatcherTurn, this);
      keyboard.on("keydown-F3", this._debugSpawnWatcher, this);
      keyboard.on("keydown-F4", this._debugRemoveWatcher, this);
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
      onCancel: () => this._cancelCurrentOrder(),
      onWait: () => this._onWait(),
      onRestart: () => this._restart(),
      onInventory: () => this._toggleInventory(),
      onInventoryClose: () => this._closeUiPanel(),
      onCharacter: () => this._toggleUiPanel(UI_PANELS.CHARACTER),
      onCharacterClose: () => this._closeUiPanel(),
      onSettings: () => this._toggleUiPanel(UI_PANELS.SETTINGS),
      onSettingsClose: () => this._closeUiPanel(),
      onEquipItem: (index) => this._equipInventoryItem(index),
      onUnequipSlot: (slotId) => this._unequipEquipmentSlot(slotId),
      onDoorConfirm: () => this._onDoorConfirm(),
      onDoorCancel: () => this._onDoorCancel(),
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
    if (this.inventoryOpen || this.doorPromptOpen) return;
    if (pointer.rightButtonDown()) {
      if (!this.defeated) this._cancelCurrentOrder();
      return;
    }
    if (!pointer.leftButtonDown()) return;
    if (this.defeated) return;

    const world = this._worldPointFromPointer(pointer);
    const rawTarget = resolvePointerTarget(
      this.map,
      world.x,
      world.y,
      this.pickables,
      this._buildEnemyPickables(),
      { translucentWalls: this._translucentWallCells() },
    );
    const target = applyVisibilityToTarget(rawTarget, this.vision);

    const decision = resolveCommandRequest({
      phase: this.turnPhase,
      defeated: this.defeated,
      inventoryOpen: this.inventoryOpen,
    });
    if (decision === COMMAND_REQUEST_DECISIONS.IGNORE) return;

    if (target.kind === "enemy") {
      if (target.hidden) return;
      const enemy = this._findEnemy(target.enemyId);
      if (!enemy || !enemy.ai.alive) return;
      if (decision === COMMAND_REQUEST_DECISIONS.QUEUE) {
        this._queueAttackCommand(enemy);
      } else {
        this._requestAttackOrder(target);
      }
      return;
    }

    // Clicar em qualquer ponto do cenário cancela uma ordem de ataque (ativa
    // ou guardada para o próximo turno); a rota em andamento é preservada.
    if (this._cancelAttackOrdersForScenarioClick()) {
      this._refreshHud(true);
    }

    if (target.kind === "blocked") {
      if (target.doorId && !target.hidden) {
        if (decision === COMMAND_REQUEST_DECISIONS.QUEUE) {
          this.hud?.setStatus(
            "Aguarde o turno dos inimigos terminar para interagir com a porta.",
            { tone: "info", durationMs: 1800 },
          );
          return;
        }
        this._tryDoorInteraction(target.doorId, target.cell);
        return;
      }
      this._showBlockedMarker(target.cell.x, target.cell.y);
      this.hud?.setStatus(
        target.hidden
          ? `Escuridão em ${formatCell(target.cell)} — não é possível seguir.`
          : `Caminho bloqueado: ${target.label} em ${formatCell(target.cell)}.`,
        { tone: "warn" },
      );
      return;
    }
    if (target.kind === "outside") {
      this.hud?.setStatus("Fora do mapa — escolha um piso livre.", {
        tone: "warn",
      });
      return;
    }
    if (target.hidden) {
      // Piso ainda não revelado pela visão restrita: não vira destino.
      this._showBlockedMarker(target.cell.x, target.cell.y);
      this.hud?.setStatus(
        `Escuridão em ${formatCell(target.cell)} — não é possível seguir.`,
        { tone: "warn" },
      );
      return;
    }

    if (decision === COMMAND_REQUEST_DECISIONS.QUEUE) {
      this._queueMoveCommand(target.cell);
      return;
    }
    this._requestMoveOrder(target.cell);
  }

  /**
   * Cancela ordens de ataque (a ativa e a guardada) sem mexer na rota. Usado
   * quando o jogador clica no cenário, como já ocorria na fase do herói.
   * @returns {boolean} true se havia alguma ordem de ataque para cancelar.
   * @private
   */
  _cancelAttackOrdersForScenarioClick() {
    let changed = false;
    if (this.heroCombat?.isTargeting) {
      this.heroCombat.cancel();
      changed = true;
    }
    if (this.pendingCommand?.type === COMMAND_TYPES.ATTACK) {
      this.pendingCommand = null;
      changed = true;
    }
    return changed;
  }

  /**
   * Pede movimento imediato até uma célula. Uma nova rota válida substitui a
   * espera agendada; cliques bloqueados/sem rota a preservam.
   * @param {{x: number, y: number}} cell
   * @private
   */
  _requestMoveOrder(cell) {
    const result = this.navigator.requestMoveTo(cell);
    if (
      this.waitQueued &&
      (result.status === MOVE_STATUS.MOVING ||
        result.status === MOVE_STATUS.ARRIVING)
    ) {
      // Uma nova ordem de movimento substitui a espera agendada.
      this.waitQueued = false;
    }
    this._handleMoveResult(result, cell);
  }

  /**
   * Guarda um movimento para o início do próximo turno do herói (fase dos
   * inimigos). Substitui uma espera agendada — há no máximo uma pendência.
   * @param {{x: number, y: number}} cell
   * @private
   */
  _queueMoveCommand(cell) {
    const command = createMoveCommand(cell);
    if (!command) return;
    this.pendingCommand = command;
    this.waitQueued = false;
    this._refreshHud(true);
    this.hud?.setStatus(
      `Movimento para ${formatCell(cell)} guardado para o próximo turno.`,
      { tone: "info", durationMs: 1800 },
    );
  }

  /**
   * Guarda um ataque para o início do próximo turno do herói (fase dos
   * inimigos). Substitui uma espera agendada — há no máximo uma pendência.
   * @param {object} enemy
   * @private
   */
  _queueAttackCommand(enemy) {
    const command = createAttackCommand(enemy.id);
    if (!command) return;
    this.pendingCommand = command;
    this.waitQueued = false;
    this._refreshHud(true);
    this.hud?.setStatus(
      `Ataque a ${enemy.definition.name} guardado para o próximo turno.`,
      { tone: "info", durationMs: 1800 },
    );
  }

  /**
   * Atende ao botão-ampulheta (esperar um turno). Parado na fase do herói,
   * consome a espera na hora; em passo ou no turno dos inimigos, agenda no
   * máximo uma espera para o próximo turno do herói. Cancelar a ordem, uma
   * nova ordem de movimento/ataque, a derrota ou o reinício limpam a espera.
   * @private
   */
  _onWait() {
    const decision = resolveWaitRequest({
      defeated: this.defeated,
      inventoryOpen: this.inventoryOpen,
      phase: this.turnPhase,
      moving: this.movement.isMoving,
      waitQueued: this.waitQueued,
    });
    if (decision === WAIT_DECISIONS.IGNORE) return;
    if (decision === WAIT_DECISIONS.ALREADY_QUEUED) {
      this.hud?.setStatus("Espera já agendada para o próximo turno.", {
        tone: "info",
        durationMs: 1600,
      });
      return;
    }

    const queued = decision === WAIT_DECISIONS.QUEUE;
    this.waitQueued = queued;
    // A espera é a única pendência do turno: descarta um comando guardado.
    this.pendingCommand = null;
    // Esperar exige o herói parado: encerra a ordem de ataque e a fila da
    // rota; um passo já iniciado termina, mas um passo ainda no centro da
    // célula (progresso 0) é descartado sem deslocamento.
    this.heroCombat?.cancel();
    this.navigator?.cancel({ dropUnstarted: true });
    this._syncRouteVisuals();
    if (queued) {
      this.hud?.setStatus("Espera agendada para o próximo turno.", {
        tone: "info",
        durationMs: 1800,
      });
      this._refreshHud(true);
      return;
    }
    this._startWaitTurn();
    this.hud?.setStatus("Você aguarda um turno — os inimigos se movem.", {
      tone: "info",
      durationMs: 1700,
    });
  }

  /**
   * Registra uma ordem de ataque contra o inimigo clicado. Cada clique gera no
   * máximo uma tentativa de ataque após a aproximação automática.
   * @param {{enemyId: string, cell?: {x: number, y: number}}} target
   * @private
   */
  _requestAttackOrder(target) {
    const enemy = this._findEnemy(target.enemyId);
    if (!enemy || !enemy.ai.alive) return;
    this.waitQueued = false;
    this.heroCombat.requestAttack(target.enemyId);
    this._refreshHud(true);
    this.hud?.setStatus(
      `Atacando ${enemy.definition.name} em ${formatCell(enemy.ai.cell)}.`,
      {
        tone: "info",
      },
    );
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
          `Indo para ${formatCell(cell)} — ${steps} ${steps === 1 ? "passo" : "passos"}.`,
          { tone: "info" },
        );
        break;
      }
      case MOVE_STATUS.ARRIVING:
        this._setTargetMarker(cell);
        this.hud?.setStatus(`Parando em ${formatCell(cell)}.`, {
          tone: "info",
        });
        break;
      case MOVE_STATUS.ARRIVED:
        this._setTargetMarker(null);
        this.hud?.setStatus(`Você já está em ${formatCell(cell)}.`, {
          tone: "info",
        });
        break;
      case MOVE_STATUS.BLOCKED: {
        const hidden =
          this.vision?.stateAt(cell.x, cell.y) === CELL_VISIBILITY.UNSEEN;
        const info = hidden ? null : describeCell(this.map, cell.x, cell.y);
        this._showBlockedMarker(cell.x, cell.y);
        this.hud?.setStatus(
          hidden
            ? `Escuridão em ${formatCell(cell)} — não é possível seguir.`
            : `Caminho bloqueado: ${info.label} em ${formatCell(cell)}.`,
          { tone: "warn" },
        );
        break;
      }
      case MOVE_STATUS.UNREACHABLE:
      default:
        this._showBlockedMarker(cell.x, cell.y);
        this.hud?.setStatus(`Sem rota possível até ${formatCell(cell)}.`, {
          tone: "warn",
        });
        break;
    }
    this._syncRouteVisuals();
    this._refreshHud(true);
  }

  /** @private */
  _onPointerMove(pointer) {
    if (this.inventoryOpen || this.doorPromptOpen) return;
    const world = this._worldPointFromPointer(pointer);
    const rawTarget = resolvePointerTarget(
      this.map,
      world.x,
      world.y,
      this.pickables,
      this._buildEnemyPickables(),
      { translucentWalls: this._translucentWallCells() },
    );
    const target = applyVisibilityToTarget(rawTarget, this.vision);
    if (target.kind === "outside") {
      this._hideCursor();
      this.hud?.setHover("Fora do mapa", null);
      return;
    }
    this._setCursor(target.cell.x, target.cell.y);
    this.hud?.setHover(
      target.kind === "enemy" && target.hidden ? "Escuridão" : target.label,
      target.cell,
    );
  }

  /** @private */
  _onPointerOut() {
    if (this.inventoryOpen) return;
    this._hideCursor();
    this.hud?.setHover("—", null);
  }

  /** @private */
  _onWheel(_pointer, _over, _deltaX, deltaY) {
    if (this.inventoryOpen || this.doorPromptOpen || !deltaY) return;
    this._zoomBy(deltaY > 0 ? -1 : 1);
  }

  /** @private */
  _onRecenterKey() {
    if (this.inventoryOpen || this.doorPromptOpen) return;
    this._recenter();
  }

  /** @private */
  _onCancelKey() {
    if (this.doorPromptOpen) {
      this._onDoorCancel();
      return;
    }
    if (this.inventoryOpen) {
      this._closeUiPanel();
      return;
    }
    if (!this.defeated) this._cancelCurrentOrder();
  }

  /** @private */
  _onInventoryKey() {
    this._toggleInventory();
  }

  /** @private */
  _onRestartKey() {
    if (this.defeated) this._restart();
  }

  /** @private */
  _onZoomInKey() {
    if (this.inventoryOpen || this.doorPromptOpen) return;
    this._zoomBy(1);
  }

  /** @private */
  _onZoomOutKey() {
    if (this.inventoryOpen || this.doorPromptOpen) return;
    this._zoomBy(-1);
  }

  /** @private */
  _debugAdvanceWatcherTurn() {
    if (!this.abyssalWatcher || !window.__GAME__) return;
    const { newState, events } = advanceTurn(this.abyssalWatcher, {
      heroCell: this._heroTurnCell(),
      map: this.map,
      enemies: this.enemies,
    });
    this.abyssalWatcher = newState;
    let lastMessage = null;
    for (const event of events) {
      lastMessage = event.message;
      if (event.type === 'warning') {
        this.hud?.setStatus(`[DEBUG] ${event.message}`, { tone: 'info', durationMs: 3500 });
      } else if (event.type === 'watcher_spawn') {
        this.hud?.setStatus(`[DEBUG] ${event.message}`, { tone: 'warn', durationMs: 4000 });
      }
    }
    if (this.abyssalWatcher.pendingSpawn && !this.abyssalWatcher.spawned) {
      this._trySpawnAbyssalWatcher();
    }
    if (!lastMessage) {
      this.hud?.setStatus(`Turno do Vigia: ${this.abyssalWatcher.turnCount}`, { tone: 'info', durationMs: 2000 });
    }
  }

  /** @private */
  _debugSetWatcherTurn() {
    if (!this.abyssalWatcher || !window.__GAME__) return;
    // Cicla entre turnos-chave: 99, 124, 139, 149, 154
    const keyTurns = [99, 124, 139, 149, 154];
    const current = this.abyssalWatcher.turnCount;
    const idx = keyTurns.findIndex((t) => t > current);
    const nextTurn = idx >= 0 ? keyTurns[idx] : keyTurns[0];
    // Recomeça um andar limpo para repetir os limiares do zero, removendo um
    // Vigia ativo sem animação de morte.
    this._removeAbyssalWatcher({ death: false });
    const fresh = resetForNewFloor(this.abyssalWatcher, this.abyssalWatcher.currentFloor);
    this.abyssalWatcher = setTurnCountForDebug(fresh, nextTurn);
    this.hud?.setStatus(`[DEBUG] Turno do Vigia definido para: ${nextTurn}`, { tone: 'info', durationMs: 2000 });
  }

  /** @private */
  _debugSpawnWatcher() {
    if (!this.abyssalWatcher || !window.__GAME__) return;
    this._removeAbyssalWatcher({ death: false });
    const fresh = resetForNewFloor(this.abyssalWatcher, this.abyssalWatcher.currentFloor);
    this.abyssalWatcher = setTurnCountForDebug(fresh, 155);
    this._trySpawnAbyssalWatcher();
  }

  /** @private */
  _debugRemoveWatcher() {
    if (!this.abyssalWatcher || !window.__GAME__) return;
    this._removeAbyssalWatcher({ death: false });
    this.hud?.setStatus('[DEBUG] Vigia removido', { tone: 'info', durationMs: 2000 });
  }

  /**
   * Alterna a tela de inventário/equipamentos (tecla I ou botão do HUD).
   * @private
   */
  _toggleInventory() {
    if (this.defeated) return;
    this._toggleUiPanel(UI_PANELS.INVENTORY);
  }

  /**
   * Abre/fecha um painel modal do HUD (inventário, personagem ou
   * configurações). Só há um painel aberto por vez; abrir outro troca o painel.
   * @param {string} panel
   * @private
   */
  _toggleUiPanel(panel) {
    if (this.defeated) return;
    if (this.inventoryOpen && this.uiPanel === panel) {
      this._closeUiPanel();
      return;
    }
    this._openUiPanel(panel);
  }

  /**
   * Abre um painel modal e pausa o mundo. Limpa as pendências do turno (espera
   * agendada e comando guardado) para que ao fechar o jogador retome sem uma
   * ação extra.
   * @param {string} panel
   * @private
   */
  _openUiPanel(panel) {
    if (this.defeated) return;
    if (this.doorPromptOpen) this._closeDoorPrompt();
    this.inventoryOpen = true;
    this.uiPanel = panel;
    this.waitQueued = false;
    this.pendingCommand = null;
    this._hideCursor();
    this.hud?.openPanel(panel, panel === UI_PANELS.INVENTORY ? this.inventory : undefined);
    this._refreshHud(true);
  }

  /**
   * Fecha o painel modal ativo e retoma o mundo (se houver um painel aberto).
   * @private
   */
  _closeUiPanel() {
    const wasOpen = this.inventoryOpen;
    this.inventoryOpen = false;
    this.uiPanel = null;
    this.hud?.closePanel();
    if (wasOpen) this._refreshHud(true);
  }

  /**
   * Abre ou fecha o inventário (compatibilidade). Abrir mantém o mundo pausado
   * e limpa o cursor do mapa; a derrota bloqueia a abertura, mas permite
   * fechar.
   * @param {boolean} open
   * @private
   */
  _setInventoryOpen(open) {
    if (open) {
      if (this.defeated) return;
      this._openUiPanel(UI_PANELS.INVENTORY);
    } else if (this.uiPanel === UI_PANELS.INVENTORY) {
      this._closeUiPanel();
    }
  }

  /**
   * Equipa um item da mochila (clique no espaço): escolhe o espaço compatível
   * vazio ou troca com o primeiro compatível, preserva a imutabilidade e
   * recalcula os atributos do herói (ATK/DEF/EVA/ACC/CRIT) mantendo os PV atuais.
   * @param {number} index
   * @private
   */
  _equipInventoryItem(index) {
    const result = equipItemFromInventory(this.inventory, index);
    if (!result.changed) {
      if (result.reason === EQUIP_RESULT.INCOMPATIBLE) {
        this.hud?.setInventoryMessage(
          "Este item não pode ser equipado neste espaço.",
        );
      }
      return;
    }
    this.inventory = result.inventory;
    this._recomputeHeroStats();
    this.hud?.selectInventory({
      source: UI_SELECTION_SOURCES.EQUIPMENT,
      key: result.slotId,
    });
    const slotLabel = getEquipmentSlot(result.slotId)?.label ?? result.slotId;
    const message =
      result.reason === EQUIP_RESULT.SWAPPED && result.previousItem
        ? `Equipado: ${formatItemSummary(result.item)} em ${slotLabel}. ${formatItemSummary(result.previousItem)} voltou para a mochila.`
        : `Equipado: ${formatItemSummary(result.item)} em ${slotLabel}.`;
    this._syncInventoryUi(message);
  }

  /**
   * Guarda um item equipado no primeiro espaço livre da mochila; se a mochila
   * estiver cheia, apenas informa sem alterar o estado.
   * @param {string} slotId
   * @private
   */
  _unequipEquipmentSlot(slotId) {
    const result = unequipSlot(this.inventory, slotId);
    if (!result.changed) {
      if (result.reason === UNEQUIP_RESULT.FULL) {
        this.hud?.setInventoryMessage(
          `Mochila cheia: não há espaço para guardar ${formatItemSummary(result.item)}.`,
        );
      }
      return;
    }
    this.inventory = result.inventory;
    this._recomputeHeroStats();
    this.hud?.selectInventory({
      source: UI_SELECTION_SOURCES.BAG,
      key: result.index,
    });
    const slotLabel = getEquipmentSlot(slotId)?.label ?? slotId;
    this._syncInventoryUi(
      `Guardado: ${formatItemSummary(result.item)} (${slotLabel}) foi para o espaço ${result.index + 1}.`,
    );
  }

  /**
   * Recalcula os atributos do herói a partir do nível atual e dos bônus dos
   * itens equipados, preservando os PV atuais (limitados ao novo máximo). Os
   * bônus são sempre recalculados do zero, sem duplicação.
   * @private
   */
  _recomputeHeroStats() {
    const level = this.progression?.level ?? 1;
    const hp = this.heroStats?.hp;
    this.heroStats = this._computeHeroStats(level, hp);
  }

  /**
   * @param {string} message
   * @private
   */
  _syncInventoryUi(message) {
    this.hud?.setInventory(this.inventory);
    this.hud?.setInventoryMessage(message);
    this._refreshHud(true);
  }

  /**
   * Sincroniza a vinheta do campo de visão com a posição do herói na tela.
   * @private
   */
  _syncVisionOverlay() {
    if (!this.hero || !this.hud) return;
    const camera = this.cameras.main;
    const view = camera.worldView;
    const layout = computeVisionOverlayLayout({
      heroWorldX: this.hero.sprite.x,
      heroWorldY: this.hero.sprite.y,
      viewX: view.x,
      viewY: view.y,
      zoom: camera.zoom,
    });
    this.hud.setVisionOverlay(layout);
  }

  /** @private */
  _onResize() {
    this.cameraController?.handleResize();
    this._syncVisionOverlay();
  }

  // ---------------------------------------------------------------------------
  // Ações
  // ---------------------------------------------------------------------------

  /** @private */
  _recenter() {
    this.cameraController.recenter();
    this.hud?.setStatus("Câmera recentralizada no herói.", {
      tone: "info",
      durationMs: 1600,
    });
  }

  /** @private */
  _zoomBy(steps) {
    this.cameraController.zoomBySteps(steps);
  }

  /**
   * Cancela imediatamente a ordem de ataque, a rota, a espera e o comando
   * guardado durante o turno dos inimigos (Esc, botão direito ou botão
   * **Cancelar ordem**).
   * @private
   */
  _cancelCurrentOrder() {
    const hadWait = Boolean(this.waitQueued);
    const pending = this.pendingCommand;
    const hadPending = Boolean(pending);
    this.waitQueued = false;
    this.pendingCommand = null;
    const hadOrder = this.heroCombat?.cancel() ?? false;
    const hadRoute = this.navigator.cancel();
    this._syncRouteVisuals();
    this._refreshHud(true);
    const labels = [];
    let hadPendingAttack = false;
    let hadPendingMove = false;
    if (hadOrder) labels.push("ordem de ataque");
    if (hadPending) {
      if (pending.type === COMMAND_TYPES.ATTACK) {
        hadPendingAttack = true;
        labels.push("ordem de ataque agendada");
      } else {
        hadPendingMove = true;
        labels.push("ordem de movimento agendada");
      }
    }
    if (hadRoute) labels.push("rota");
    if (hadWait) labels.push("espera");
    let message = "Nenhuma ordem ativa.";
    if (labels.length === 1) {
      if (hadRoute) message = "Rota cancelada — concluindo o passo atual.";
      else if (hadOrder) message = "Ordem de ataque cancelada.";
      else if (hadPendingAttack)
        message = "Ordem de ataque agendada cancelada.";
      else if (hadPendingMove)
        message = "Ordem de movimento agendada cancelada.";
      else message = "Espera cancelada.";
    } else if (labels.length > 1) {
      const last = labels.pop();
      const list = `${labels.join(", ")} e ${last}`;
      message = `${list.charAt(0).toUpperCase()}${list.slice(1)} canceladas.`;
    }
    this.hud?.setStatus(message, {
      tone: hadOrder || hadPending || hadRoute || hadWait ? "info" : "warn",
      durationMs: 1800,
    });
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
      ease: "Quad.easeOut",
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
    const signature = cells.map((cell) => `${cell.x},${cell.y}`).join("|");
    const visionRevision = this.vision?.revision ?? 0;
    if (
      signature === this._routeSignature &&
      visionRevision === this._routeVisionRevision
    ) {
      return;
    }
    this._routeSignature = signature;
    this._routeVisionRevision = visionRevision;

    for (const dot of this.routeDots) dot.destroy();
    this.routeDots = [];

    if (cells.length === 0) {
      if (this._targetSignature !== null) this._setTargetMarker(null);
      return;
    }

    const last = cells[cells.length - 1];
    const lastSignature = `${last.x},${last.y}`;
    if (this._targetSignature !== lastSignature) this._setTargetMarker(last);

    // Pontinhos de rota só aparecem em células já reveladas (não entregam o
    // traçado de corredores ainda desconhecidos no escuro).
    const revealed = cells.filter(
      (cell) =>
        !this.vision ||
        this.vision.stateAt(cell.x, cell.y) !== CELL_VISIBILITY.UNSEEN,
    );
    const visible = revealed.slice(0, MARKER_CONFIG.maxPathDots);
    for (const cell of visible) {
      const world = gridToWorld(cell.x, cell.y);
      const dot = this.add
        .image(world.x, world.y, "fx_path_dot")
        .setAlpha(MARKER_CONFIG.pathDotAlpha)
        .setDepth(cellDepth(cell.x, cell.y, DEPTH_LAYERS.PATH_DOT));
      this.routeDots.push(dot);
    }
  }

  /** @private */
  _resetRouteVisuals() {
    this._routeSignature = null;
    this._targetSignature = null;
    this._routeVisionRevision = null;
    this._syncRouteVisuals();
  }

  /**
   * Escolhe o inimigo destacado no painel do HUD: o alvo da ordem de ataque,
   * senão o primeiro em alerta/perseguição/investigação, senão o vivo mais
   * próximo do herói e, por fim, o primeiro da lista.
   * @returns {object | null}
   * @private
   */
  _featuredEnemy() {
    // O painel nunca revela inimigos fora da visão atual do herói.
    const visibleAlive = this.enemies.filter(
      (enemy) => enemy.ai.alive && this._visibleEnemyIds.has(enemy.id),
    );
    if (visibleAlive.length === 0) return null;

    const targetId = this.heroCombat?.targetId ?? null;
    if (targetId !== null) {
      const target = visibleAlive.find((enemy) => enemy.id === targetId);
      if (target) return target;
    }

    const engaged = visibleAlive.find(
      (enemy) =>
        enemy.ai.state === AI_STATES.ALERT ||
        enemy.ai.state === AI_STATES.CHASE ||
        enemy.ai.state === AI_STATES.SEARCH,
    );
    if (engaged) return engaged;

    const heroCell = this._heroTurnCell();
    let nearest = visibleAlive[0];
    let bestDistance = Infinity;
    for (const enemy of visibleAlive) {
      const distance =
        Math.abs(enemy.ai.cell.x - heroCell.x) +
        Math.abs(enemy.ai.cell.y - heroCell.y);
      if (distance < bestDistance) {
        bestDistance = distance;
        nearest = enemy;
      }
    }
    return nearest;
  }

  /**
   * Atualiza os textos do HUD apenas quando algo mudou.
   * @param {boolean} force
   * @private
   */
  _refreshHud(force) {
    const isMoving = this.movement.isMoving;
    const position = this.movement.position;
    const displayCell = {
      x: Math.round(position.x),
      y: Math.round(position.y),
    };
    const remaining = isMoving ? this.movement.remainingCells.length : 0;
    const targeting = Boolean(this.heroCombat?.isTargeting);
    const waitDisabled = this.defeated || this.inventoryOpen || this.doorPromptOpen;
    const waitPending = Boolean(this.waitQueued);

    let stateLabel = "Parado";
    if (this.defeated) stateLabel = "Derrotado";
    else if (this.turnPhase === TURN_PHASES.ENEMIES)
      stateLabel = "Turno dos inimigos";
    else if (this.hero.isAttacking) stateLabel = "Atacando";
    else if (targeting) stateLabel = "Em combate";
    else if (isMoving) stateLabel = "Andando";

    const enemySummary = this.enemies
      .map(
        (enemy) =>
          `${enemy.id}:${enemy.stats.hp}:${enemy.ai.state}:${enemy.ai.alive ? 1 : 0}`,
      )
      .join(",");
    const visibleEnemyKey = this.enemies
      .filter((enemy) => this._visibleEnemyIds.has(enemy.id))
      .map((enemy) => enemy.id)
      .join(",");
    const snapshot = [
      displayCell.x,
      displayCell.y,
      this.movement.direction,
      isMoving ? 1 : 0,
      remaining,
      stateLabel,
      this.turnPhase,
      waitPending ? 1 : 0,
      waitDisabled ? 1 : 0,
      this.progression?.level ?? 1,
      this.progression?.xp ?? 0,
      this.heroStats?.maxHp ?? 0,
      this.heroStats?.hp ?? 0,
      this.heroStats?.atk ?? 0,
      this.heroStats?.def ?? 0,
      this.heroStats?.acc ?? 0,
      this.heroStats?.eva ?? 0,
      this.heroStats?.crit ?? 0,
      this.heroStats?.int ?? 0,
      this.heroStats?.mdef ?? 0,
      enemySummary,
      visibleEnemyKey,
    ].join("|");

    if (force || snapshot !== this._lastHudSnapshot) {
      this._lastHudSnapshot = snapshot;
      if (this.hud) {
        this.hud.setHero(displayCell, this.movement.direction);
        this.hud.setState(stateLabel);
        this.hud.setTurnState({
          phase: this.turnPhase,
          disabled: waitDisabled,
          pending: waitPending,
        });
        this.hud.setRoute(
          isMoving
            ? `${remaining} ${remaining === 1 ? "passo restante" : "passos restantes"}`
            : "—",
        );
        this.hud.setHeroVitals(this.heroStats);
        this.hud.setProgression(getXpProgress(this.progression));
        const featured = this._featuredEnemy();
        if (featured) {
          this.hud.setEnemyStatus({
            name: featured.definition.name,
            hp: featured.stats.hp,
            maxHp: featured.stats.maxHp,
            state: featured.ai.state,
            stateLabel: AI_STATE_LABELS[featured.ai.state] ?? featured.ai.state,
            alive: featured.ai.alive,
          });
        } else {
          this.hud.setEnemyStatus(null);
        }
      }
    }

    if (
      this._wasMoving &&
      !isMoving &&
      this.hud &&
      !this.defeated &&
      !targeting
    ) {
      this.hud.setStatus(`Parado em ${formatCell(displayCell)}.`, {
        tone: "good",
        durationMs: 1800,
      });
    }
    this._wasMoving = isMoving;
  }

  // ---------------------------------------------------------------------------
  // Portas interativas e travessia entre salas
  // ---------------------------------------------------------------------------

  /**
   * Trata clique/toque em uma porta. Se o herói estiver adjacente e parado,
   * abre o diálogo de confirmação; caso contrário, orienta o jogador a se
   * aproximar sem atravessar automaticamente.
   *
   * @param {string} doorId
   * @param {{x: number, y: number}} cell
   * @private
   */
  _tryDoorInteraction(doorId, cell) {
    if (this.defeated || this.doorPromptOpen || this.inventoryOpen) return;
    const door = this.map.getDoorById(doorId);
    if (!door) return;

    if (!door.enabled) {
      this._showBlockedMarker(cell.x, cell.y);
      this.hud?.setStatus("Esta porta está trancada.", {
        tone: "warn",
        durationMs: 2200,
      });
      return;
    }

    const heroCell = this._heroTurnCell();
    if (this.movement.isMoving || !isHeroAdjacentToDoor(heroCell.x, heroCell.y, door)) {
      this._showBlockedMarker(cell.x, cell.y);
      this.hud?.setStatus(
        "Aproxime-se da porta para atravessá-la.",
        { tone: "info", durationMs: 2200 },
      );
      return;
    }

    this._openDoorPrompt(door);
  }

  /**
   * Abre o diálogo de confirmação para atravessar a porta sem consumir turno.
   * @param {object} door
   * @private
   */
  _openDoorPrompt(door) {
    if (this.defeated || this.doorPromptOpen) return;
    this.doorPromptOpen = true;
    this._activeDoorId = door.id;
    this.waitQueued = false;
    this.pendingCommand = null;
    this._hideCursor();
    this.hud?.openDoorPrompt("Deseja atravessar esta porta?");
    this._refreshHud(true);
  }

  /**
   * Fecha o diálogo de porta e restaura o estado de interação normal.
   * @private
   */
  _closeDoorPrompt() {
    const wasOpen = this.doorPromptOpen;
    this.doorPromptOpen = false;
    this._activeDoorId = null;
    this.hud?.closeDoorPrompt();
    if (wasOpen) this._refreshHud(true);
  }

  /**
   * Confirma a travessia da porta: revalida posição, porta e destino livre,
   * reposiciona o herói, atualiza visão/câmera e consome exatamente 1 turno.
   * @private
   */
  _onDoorConfirm() {
    if (!this.doorPromptOpen || this._doorTraversalInProgress || this.defeated) {
      return;
    }
    const doorId = this._activeDoorId;
    this._closeDoorPrompt();

    if (!doorId || this.turnPhase !== TURN_PHASES.HERO || this.movement.isMoving) {
      return;
    }
    const door = this.map.getDoorById(doorId);
    if (!door) return;

    const heroCell = this._heroTurnCell();
    const traversal = canTraverseDoor(door, heroCell.x, heroCell.y, this.map, {
      isOccupied: (x, y) => this._isCellOccupiedByEnemy(x, y),
    });

    if (!traversal.valid || !traversal.destination) {
      this._showBlockedMarker(door.x, door.y);
      this.hud?.setStatus(traversal.reason || "Não foi possível atravessar a porta.", {
        tone: "warn",
        durationMs: 2500,
      });
      return;
    }

    this._doorTraversalInProgress = true;
    try {
      const dest = traversal.destination;
      // A célula da porta fica entre origem e destino (distância 2); a direção
      // correta é a do passo em direção à porta, e não a do salto completo.
      const facing =
        directionBetween(heroCell, { x: door.x, y: door.y }) ?? this.movement.direction;

      this.heroCombat?.cancel();
      this.navigator?.cancel({ dropUnstarted: true });
      this.movement.teleport(dest.x, dest.y, facing);
      this.hero.refresh();

      this._setTargetMarker(null);
      this._resetRouteVisuals();
      this.cameraController?.recenter();

      this.vision?.update(dest);
      this._updateVisibility(true);
      this._updateWallOcclusion(1);
      this._syncVisionOverlay();

      this.hud?.setStatus(`Atravessou: ${door.label}.`, {
        tone: "good",
        durationMs: 2000,
      });

      this._startWorldTurn();
      this._refreshHud(true);
    } finally {
      this._doorTraversalInProgress = false;
    }
  }

  /**
   * Cancela a travessia da porta sem mover o herói nem consumir turno.
   * @private
   */
  _onDoorCancel() {
    if (!this.doorPromptOpen) return;
    this._closeDoorPrompt();
    this.hud?.setStatus("Travessia cancelada.", {
      tone: "info",
      durationMs: 1400,
    });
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
    this.input.off("wheel", this._onWheel, this);

    const keyboard = this.input.keyboard;
    if (keyboard) {
      keyboard.off("keydown-C", this._onRecenterKey, this);
      keyboard.off("keydown-ESC", this._onCancelKey, this);
      keyboard.off("keydown-I", this._onInventoryKey, this);
      keyboard.off("keydown-R", this._onRestartKey, this);
      keyboard.off("keydown-PLUS", this._onZoomInKey, this);
      keyboard.off("keydown-NUMPAD_ADD", this._onZoomInKey, this);
      keyboard.off("keydown-MINUS", this._onZoomOutKey, this);
      keyboard.off("keydown-NUMPAD_SUBTRACT", this._onZoomOutKey, this);
      keyboard.off("keydown-F1", this._debugAdvanceWatcherTurn, this);
      keyboard.off("keydown-F2", this._debugSetWatcherTurn, this);
      keyboard.off("keydown-F3", this._debugSpawnWatcher, this);
      keyboard.off("keydown-F4", this._debugRemoveWatcher, this);
    }

    this.scale.off(Phaser.Scale.Events.RESIZE, this._onResize, this);
    this.cameraController?.destroy();
    this.routeDots = [];
    this.enemies = [];
    this.vision = null;
    this._visibleEnemyIds = new Set();
    this._lastAppliedVisionRevision = -1;
    this._terrainVisuals.clear();
    this._propVisuals = [];
    this._propCellsById.clear();
    this._routeVisionRevision = null;
    this.turnPhase = TURN_PHASES.HERO;
    this._worldTurnHoldMs = 0;
    this.waitQueued = false;
    this.pendingCommand = null;
    this._stepCompletedThisFrame = false;
    this.inventoryOpen = false;
    this.uiPanel = null;
    this.doorPromptOpen = false;
    this._activeDoorId = null;
    this._doorTraversalInProgress = false;
    this.abyssalWatcher = null;
    this.heroCombat?.cancel();
    this.hud?.closeDoorPrompt();
    this.hud?.closePanel();
    this.hud?.clearFloatingTexts();
    this.hud?.clearLevelUp();
    this.hud?.hideDefeat();
  }
}
