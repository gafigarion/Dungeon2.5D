/**
 * Definições de animação (dados) e registro no gerenciador global do Phaser.
 *
 * Spritesheets de personagens: 4 linhas (SE, SW, NE, NW) x N colunas de
 * quadros. O índice global do quadro é: linha * totalDeColunas + coluna.
 */

import { DIRECTION_ORDER, rowForDirection } from '../systems/directions.js';
import { MOVEMENT_CONFIG } from './movementConfig.js';
import { ENEMY_TYPES } from './enemyConfig.js';

export const HERO_IDLE_FRAME_COUNT = 4;
export const HERO_WALK_FRAME_COUNT = 6;
export const HERO_ATTACK_FRAME_COUNT = 4;
export const SKELETON_IDLE_FRAME_COUNT = 4;
export const SKELETON_WALK_FRAME_COUNT = 6;
export const SKELETON_ATTACK_FRAME_COUNT = 4;
export const SKELETON_DEATH_FRAME_COUNT = 4;

/** Quadros por segundo do ataque do herói (4 quadros ≈ 0,33 s). */
export const HERO_ATTACK_FRAME_RATE = 12;

/** Chave da animação do herói para um estado ('idle' | 'walk' | 'attack') e direção. */
export function heroAnimationKey(state, direction) {
  return `hero_${state}_${direction}`;
}

/** Chave da animação do esqueleto ('idle' | 'walk' | 'attack' | 'death') e direção. */
export function skeletonAnimationKey(state, direction) {
  return `skeleton_${state}_${direction}`;
}

/**
 * Monta a lista de definições de animação dos personagens, da tocha etc.
 * Função pura para facilitar testes e inspeção.
 *
 * @returns {Array<{key: string, texture: string, start: number, end: number, frameRate: number, repeat: number}>}
 */
export function buildAnimationDefinitions() {
  const definitions = [];
  const skeletonConfig = ENEMY_TYPES.skeleton;

  for (const direction of DIRECTION_ORDER) {
    const row = rowForDirection(direction);

    const heroIdleStart = row * HERO_IDLE_FRAME_COUNT;
    definitions.push({
      key: heroAnimationKey('idle', direction),
      texture: 'hero_idle',
      start: heroIdleStart,
      end: heroIdleStart + HERO_IDLE_FRAME_COUNT - 1,
      frameRate: MOVEMENT_CONFIG.idleFrameRate,
      repeat: -1,
    });

    const heroWalkStart = row * HERO_WALK_FRAME_COUNT;
    definitions.push({
      key: heroAnimationKey('walk', direction),
      texture: 'hero_walk',
      start: heroWalkStart,
      end: heroWalkStart + HERO_WALK_FRAME_COUNT - 1,
      frameRate: MOVEMENT_CONFIG.walkFrameRate,
      repeat: -1,
    });

    const heroAttackStart = row * HERO_ATTACK_FRAME_COUNT;
    definitions.push({
      key: heroAnimationKey('attack', direction),
      texture: 'hero_attack',
      start: heroAttackStart,
      end: heroAttackStart + HERO_ATTACK_FRAME_COUNT - 1,
      frameRate: HERO_ATTACK_FRAME_RATE,
      repeat: 0,
    });

    // --- Esqueleto ---------------------------------------------------------
    const skeletonStates = [
      ['idle', SKELETON_IDLE_FRAME_COUNT, skeletonConfig.animations.idleFrameRate, -1],
      ['walk', SKELETON_WALK_FRAME_COUNT, skeletonConfig.animations.walkFrameRate, -1],
      ['attack', SKELETON_ATTACK_FRAME_COUNT, skeletonConfig.animations.attackFrameRate, 0],
      ['death', SKELETON_DEATH_FRAME_COUNT, skeletonConfig.animations.deathFrameRate, 0],
    ];
    for (const [state, frameCount, frameRate, repeat] of skeletonStates) {
      const start = row * frameCount;
      definitions.push({
        key: skeletonAnimationKey(state, direction),
        texture: `skeleton_${state}`,
        start,
        end: start + frameCount - 1,
        frameRate,
        repeat,
      });
    }
  }

  definitions.push({
    key: 'torch_flame_burn',
    texture: 'fx_torch_flame',
    start: 0,
    end: 3,
    frameRate: 9,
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
