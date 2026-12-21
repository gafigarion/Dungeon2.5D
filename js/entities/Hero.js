/**
 * Entidade visual do herói: sprite com animação direcional, sombra e sincronia
 * com o modelo puro de movimento (HeroMovement).
 */

import {
  DEPTH_LAYERS,
  DEPTH_STEP,
  HERO_ORIGIN_Y,
} from '../config/gridConfig.js';
import { HERO_SHADOW } from '../config/sceneConfig.js';
import { heroAnimationKey } from '../config/animations.js';
import { gridToWorld } from '../systems/isoMath.js';

export class Hero {
  /**
   * @param {Phaser.Scene} scene Cena onde o herói será desenhado.
   * @param {import('../systems/movement.js').HeroMovement} movement Modelo de movimento.
   */
  constructor(scene, movement) {
    this.scene = scene;
    this.movement = movement;
    this._animationKey = null;

    const start = gridToWorld(movement.position.x, movement.position.y);
    this.shadow = scene.add
      .ellipse(
        start.x,
        start.y + HERO_SHADOW.offsetY,
        HERO_SHADOW.width,
        HERO_SHADOW.height,
        0x000000,
        HERO_SHADOW.alpha,
      )
      .setOrigin(0.5, 0.5);

    this.sprite = scene.add
      .sprite(start.x, start.y, 'hero_idle', 0)
      .setOrigin(0.5, HERO_ORIGIN_Y);

    this._sync();
  }

  /**
   * Avança o modelo de movimento e atualiza sprite, sombra e animação.
   *
   * @param {number} deltaMs Tempo transcorrido desde o último quadro (ms).
   */
  update(deltaMs) {
    if (deltaMs > 0) {
      // Limita deltas muito grandes (ex.: aba voltando do segundo plano) para
      // evitar saltos visualmente bruscos; o movimento continua no quadro seguinte.
      const clampedSeconds = Math.min(deltaMs, 250) / 1000;
      this.movement.update(clampedSeconds);
    }
    this._sync();
  }

  /**
   * Célula de referência atual (para o HUD e para planejamento).
   * @returns {{x: number, y: number}}
   */
  get cell() {
    return this.movement.cell;
  }

  /** @returns {boolean} */
  get isMoving() {
    return this.movement.isMoving;
  }

  /**
   * Impede o avanço do modelo, mas mantém o sprite visível (usado em pausas).
   */
  refresh() {
    this._sync();
  }

  /** @private */
  _sync() {
    const logical = this.movement.position;
    const world = gridToWorld(logical.x, logical.y);
    const baseDepth = (logical.x + logical.y) * DEPTH_STEP + DEPTH_LAYERS.HERO;

    this.sprite.setPosition(world.x, world.y).setDepth(baseDepth);
    this.shadow
      .setPosition(world.x, world.y + HERO_SHADOW.offsetY)
      .setDepth(baseDepth + HERO_SHADOW.depthOffset);

    const state = this.movement.isMoving ? 'walk' : 'idle';
    const animationKey = heroAnimationKey(state, this.movement.direction);
    if (animationKey !== this._animationKey) {
      this._animationKey = animationKey;
      this.sprite.play(animationKey, true);
    }
  }
}
