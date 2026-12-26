/**
 * Entidade visual do herói: sprite com animação direcional, sombra e sincronia
 * com o modelo puro de movimento (HeroMovement). Também cuida do feedback
 * visual de combate (ataque, clarão ao sofrer dano e queda ao ser derrotado).
 */

import Phaser from 'phaser';

import {
  DEPTH_LAYERS,
  DEPTH_STEP,
  HERO_ORIGIN_Y,
} from '../config/gridConfig.js';
import { HERO_SHADOW } from '../config/sceneConfig.js';
import { heroAnimationKey } from '../config/animations.js';
import { COMBAT_CONFIG } from '../config/combatConfig.js';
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
    /** Tempo restante (s) da animação de ataque em andamento. */
    this._attackTimer = 0;
    /** Token incrementado a cada clarão para descartar limpezas antigas. */
    this._flashToken = 0;
    /** Estado terminal da Etapa 2: bloqueia movimento e troca o visual. */
    this.defeated = false;
    /** Falso no turno dos inimigos, quando o passo fica pausado. */
    this._advanceMovement = true;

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
   * Quando derrotado, apenas mantém o sprite sincronizado (sem andar).
   * No turno dos inimigos, `advanceMovement: false` pausa o passo sem
   * interromper a animação de ataque nem a sincronização visual.
   *
   * @param {number} deltaMs Tempo transcorrido desde o último quadro (ms).
   * @param {{advanceMovement?: boolean}} [options]
   */
  update(deltaMs, { advanceMovement = true } = {}) {
    const deltaSeconds = Math.min(Math.max(deltaMs, 0), 250) / 1000;
    if (deltaSeconds > 0) {
      if (this._attackTimer > 0) {
        this._attackTimer = Math.max(0, this._attackTimer - deltaSeconds);
      }
      if (!this.defeated && advanceMovement) {
        // Limita deltas muito grandes (ex.: aba voltando do segundo plano) para
        // evitar saltos visualmente bruscos; o movimento continua no quadro seguinte.
        this.movement.update(deltaSeconds);
      }
    }
    this._advanceMovement = advanceMovement;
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

  /** @returns {boolean} true enquanto a animação de ataque está tocando. */
  get isAttacking() {
    return this._attackTimer > 0;
  }

  /**
   * Impede o avanço do modelo, mas mantém o sprite visível (usado em pausas).
   */
  refresh() {
    this._sync();
  }

  /**
   * Toca uma única vez a animação de ataque na direção do golpe. A posição
   * continua sincronizada normalmente enquanto o ataque é exibido.
   *
   * @param {string} direction Direção isométrica do ataque (se, sw, ne, nw).
   */
  playAttack(direction) {
    if (this.defeated) return;
    const key = heroAnimationKey('attack', direction);
    this._attackTimer = COMBAT_CONFIG.heroAttackAnimationSeconds;
    this._animationKey = key;
    this.sprite.play(key, true);
  }

  /**
   * Aplica um clarão avermelhado breve ao sofrer dano.
   *
   * @param {{color?: number, durationMs?: number}} [options]
   */
  flashHit({ color = COMBAT_CONFIG.heroHitTint, durationMs = COMBAT_CONFIG.heroHitFlashMs } = {}) {
    if (!this.sprite) return;
    const token = ++this._flashToken;
    this.sprite.setTintMode(Phaser.TintModes.FILL);
    this.sprite.setTint(color);
    this.scene.time.delayedCall(durationMs, () => {
      if (token !== this._flashToken || !this.sprite) return;
      this.sprite.clearTint();
    });
  }

  /**
   * Marca o herói como derrotado: interrompe o passo atual, toca a queda na
   * direção encarada e congela no último quadro (caído). A cena fica
   * responsável por bloquear ordens e exibir o overlay de derrota.
   */
  markDefeated() {
    if (this.defeated) return;
    this.defeated = true;
    this._attackTimer = 0;
    this._flashToken += 1;
    this.movement.halt();
    this.sprite.clearTint();
    this.sprite.setAlpha(0.72);
    this._animationKey = heroAnimationKey('death', this.movement.direction);
    this.sprite.play(this._animationKey, true);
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

    if (this.defeated) return;
    if (this._attackTimer > 0) return;

    const state = this.movement.isMoving && this._advanceMovement ? 'walk' : 'idle';
    const animationKey = heroAnimationKey(state, this.movement.direction);
    if (animationKey !== this._animationKey) {
      this._animationKey = animationKey;
      this.sprite.play(animationKey, true);
    }
  }
}
