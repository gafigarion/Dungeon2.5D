/**
 * Definições de animação (dados) e registro no gerenciador global do Phaser.
 *
 * Spritesheets do herói: 4 linhas (SE, SW, NE, NW) x N colunas de quadros.
 * O índice global do quadro é: linha * totalDeColunas + coluna.
 */

import { DIRECTION_ORDER, rowForDirection } from '../systems/directions.js';
import { MOVEMENT_CONFIG } from './movementConfig.js';

export const HERO_IDLE_FRAME_COUNT = 4;
export const HERO_WALK_FRAME_COUNT = 6;

/** Chave da animação do herói para um estado ('idle' | 'walk') e direção. */
export function heroAnimationKey(state, direction) {
  return `hero_${state}_${direction}`;
}

/**
 * Monta a lista de definições de animação do herói e da tocha.
 * Função pura para facilitar testes e inspeção.
 *
 * @returns {Array<{key: string, texture: string, start: number, end: number, frameRate: number, repeat: number}>}
 */
export function buildAnimationDefinitions() {
  const definitions = [];

  for (const direction of DIRECTION_ORDER) {
    const row = rowForDirection(direction);

    const idleStart = row * HERO_IDLE_FRAME_COUNT;
    definitions.push({
      key: heroAnimationKey('idle', direction),
      texture: 'hero_idle',
      start: idleStart,
      end: idleStart + HERO_IDLE_FRAME_COUNT - 1,
      frameRate: MOVEMENT_CONFIG.idleFrameRate,
      repeat: -1,
    });

    const walkStart = row * HERO_WALK_FRAME_COUNT;
    definitions.push({
      key: heroAnimationKey('walk', direction),
      texture: 'hero_walk',
      start: walkStart,
      end: walkStart + HERO_WALK_FRAME_COUNT - 1,
      frameRate: MOVEMENT_CONFIG.walkFrameRate,
      repeat: -1,
    });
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
