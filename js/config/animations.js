/**
 * Definições de animação (dados) e registro no gerenciador global do Phaser.
 *
 * Spritesheets de personagens: 4 linhas (SE, SW, NE, NW) x N colunas de
 * quadros. O índice global do quadro é: linha * totalDeColunas + coluna.
 * Cada tipo de inimigo declara em `ENEMY_TYPES` seus quadros por estado; as
 * chaves seguem `<tipo>_<estado>_<direção>` e as texturas `<tipo>_<estado>`.
 */

import { DIRECTION_ORDER, rowForDirection } from "../systems/directions.js";
import { MOVEMENT_CONFIG } from "./movementConfig.js";
import { ENEMY_ANIMATION_STATES, ENEMY_TYPES } from "./enemyConfig.js";

export const HERO_IDLE_FRAME_COUNT = 4;
export const HERO_WALK_FRAME_COUNT = 6;
export const HERO_ATTACK_FRAME_COUNT = 4;
export const HERO_KNEEL_FRAME_COUNT = 6;
export const HERO_DEATH_FRAME_COUNT = 6;
export const SKELETON_IDLE_FRAME_COUNT = ENEMY_TYPES.skeleton.frames.idle;
export const SKELETON_WALK_FRAME_COUNT = ENEMY_TYPES.skeleton.frames.walk;
export const SKELETON_ATTACK_FRAME_COUNT = ENEMY_TYPES.skeleton.frames.attack;
export const SKELETON_DEATH_FRAME_COUNT = ENEMY_TYPES.skeleton.frames.death;

/** Quadros por segundo do ataque do herói (4 quadros ≈ 0,33 s). */
export const HERO_ATTACK_FRAME_RATE = 12;

/** Quadros por segundo do herói erguendo-se (ajoelhado → em pé). */
export const HERO_KNEEL_FRAME_RATE = 8;

/** Quadros por segundo da queda do herói (em pé → caído). */
export const HERO_DEATH_FRAME_RATE = 8;

/** Chave da animação do herói para um estado ('idle' | 'walk' | 'attack' | 'kneel' | 'death') e direção. */
export function heroAnimationKey(state, direction) {
  return `hero_${state}_${direction}`;
}

/**
 * Chave da textura de um estado de inimigo (ex.: `goblin_scout_idle`).
 * @param {string} typeId Identificador do tipo em `ENEMY_TYPES`.
 * @param {string} state Estado da animação.
 * @returns {string}
 */
export function enemyTextureKey(typeId, state) {
  return `${typeId}_${state}`;
}

/**
 * Chave da animação de um inimigo para tipo, estado e direção.
 * @param {string} typeId Identificador do tipo em `ENEMY_TYPES`.
 * @param {string} state Estado ('idle' | 'walk' | 'attack' | 'death').
 * @param {string} direction Direção isométrica.
 * @returns {string}
 */
export function enemyAnimationKey(typeId, state, direction) {
  return `${typeId}_${state}_${direction}`;
}

/**
 * Chave da animação do esqueleto (atalho compatível para `enemyAnimationKey`).
 * @param {string} state Estado ('idle' | 'walk' | 'attack' | 'death').
 * @param {string} direction Direção isométrica.
 * @returns {string}
 */
export function skeletonAnimationKey(state, direction) {
  return enemyAnimationKey("skeleton", state, direction);
}

/**
 * Monta a lista de definições de animação dos personagens, da tocha etc.
 * Função pura para facilitar testes e inspeção.
 *
 * @returns {Array<{key: string, texture: string, start: number, end: number, frameRate: number, repeat: number}>}
 */
export function buildAnimationDefinitions() {
  const definitions = [];

  for (const direction of DIRECTION_ORDER) {
    const row = rowForDirection(direction);

    const heroIdleStart = row * HERO_IDLE_FRAME_COUNT;
    definitions.push({
      key: heroAnimationKey("idle", direction),
      texture: "hero_idle",
      start: heroIdleStart,
      end: heroIdleStart + HERO_IDLE_FRAME_COUNT - 1,
      frameRate: MOVEMENT_CONFIG.idleFrameRate,
      repeat: -1,
    });

    const heroWalkStart = row * HERO_WALK_FRAME_COUNT;
    definitions.push({
      key: heroAnimationKey("walk", direction),
      texture: "hero_walk",
      start: heroWalkStart,
      end: heroWalkStart + HERO_WALK_FRAME_COUNT - 1,
      frameRate: MOVEMENT_CONFIG.walkFrameRate,
      repeat: -1,
    });

    const heroAttackStart = row * HERO_ATTACK_FRAME_COUNT;
    definitions.push({
      key: heroAnimationKey("attack", direction),
      texture: "hero_attack",
      start: heroAttackStart,
      end: heroAttackStart + HERO_ATTACK_FRAME_COUNT - 1,
      frameRate: HERO_ATTACK_FRAME_RATE,
      repeat: 0,
    });

    const heroKneelStart = row * HERO_KNEEL_FRAME_COUNT;
    definitions.push({
      key: heroAnimationKey("kneel", direction),
      texture: "hero_kneel",
      start: heroKneelStart,
      end: heroKneelStart + HERO_KNEEL_FRAME_COUNT - 1,
      frameRate: HERO_KNEEL_FRAME_RATE,
      repeat: 0,
    });

    const heroDeathStart = row * HERO_DEATH_FRAME_COUNT;
    definitions.push({
      key: heroAnimationKey("death", direction),
      texture: "hero_death",
      start: heroDeathStart,
      end: heroDeathStart + HERO_DEATH_FRAME_COUNT - 1,
      frameRate: HERO_DEATH_FRAME_RATE,
      repeat: 0,
    });

    // --- Inimigos (todos os tipos de ENEMY_TYPES) ---------------------------
    for (const enemyConfig of Object.values(ENEMY_TYPES)) {
      for (const state of ENEMY_ANIMATION_STATES) {
        const frameCount = enemyConfig.frames[state];
        const start = row * frameCount;
        definitions.push({
          key: enemyAnimationKey(enemyConfig.id, state, direction),
          texture: enemyTextureKey(enemyConfig.id, state),
          start,
          end: start + frameCount - 1,
          frameRate: enemyConfig.animations[`${state}FrameRate`],
          repeat: state === "idle" || state === "walk" ? -1 : 0,
        });
      }
    }
  }

  definitions.push({
    key: "torch_flame_burn",
    texture: "fx_torch_flame",
    start: 0,
    end: 3,
    frameRate: 9,
    repeat: -1,
  });

  // Objetos animados derivados do pacote Gridwright (4 quadros a ~8 fps).
  definitions.push({
    key: "decal_cave_water_flow",
    texture: "decal_cave_water",
    start: 0,
    end: 3,
    frameRate: 8,
    repeat: -1,
  });
  definitions.push({
    key: "prop_lantern_burn",
    texture: "prop_lantern",
    start: 0,
    end: 3,
    frameRate: 8,
    repeat: -1,
  });

  return definitions;
}

/**
 * Registra as animações no gerenciador global de animações da cena.
 * Pode ser chamado mais de uma vez com segurança (ignora chaves existentes).
 *
 * @param {Phaser.Scene} scene Cena do Phaser (usa `scene.anims`).
 * @returns {void}
 */
export function registerAnimations(scene) {
  for (const definition of buildAnimationDefinitions()) {
    if (scene.anims.exists(definition.key)) continue;
    const frames = scene.anims.generateFrameNumbers(definition.texture, {
      start: definition.start,
      end: definition.end,
    });
    scene.anims.create({
      key: definition.key,
      frames,
      frameRate: definition.frameRate,
      repeat: definition.repeat,
    });
  }
}
