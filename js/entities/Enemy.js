/**
 * Entidade visual genérica de inimigo: sprite direcional, sombra, barra de vida
 * e feedback de combate (ataque, clarão de dano e colapso/fade na morte).
 *
 * Texturas, chaves de animação, origem, área de clique, sombra e barra de vida
 * vêm de `definition` (`ENEMY_TYPES[tipo]`). Toda a decisão (patrulha, visão,
 * perseguição e ataque) vive em `EnemyAI`; aqui só há adaptação para o Phaser,
 * espelhando o padrão de `Hero`.
 */

import Phaser from 'phaser';

import { DEPTH_LAYERS, DEPTH_STEP } from '../config/gridConfig.js';
import { enemyAnimationKey, enemyTextureKey } from '../config/animations.js';
import { COMBAT_CONFIG } from '../config/combatConfig.js';
import { buildEnemyPickable } from '../systems/sceneModel.js';
import { DIRECTION_ORDER } from '../systems/directions.js';
import { gridToWorld } from '../systems/isoMath.js';
import { hpFraction } from '../systems/stats.js';

export class Enemy {
  /**
   * @param {Phaser.Scene} scene Cena onde o inimigo será desenhado.
   * @param {{
   *   ai: import('../systems/enemyAI.js').EnemyAI,
   *   definition: object,
   *   stats: {maxHp: number, hp: number, atk: number, def: number, eva: number},
   * }} options
   */
  constructor(scene, { ai, definition, stats }) {
    this.scene = scene;
    this.ai = ai;
    this.definition = definition;
    this.id = ai.id;
    this.stats = stats;

    this._animationKey = null;
    this._attackTimer = 0;
    this._flashToken = 0;
    this._deadVisual = false;
    /** false quando a visão do herói não alcança a célula atual do inimigo. */
    this._worldVisible = true;
    /** true depois que o fade do corpo terminou (não deve reaparecer). */
    this._corpseHidden = false;

    const startWorld = gridToWorld(ai.movement.position.x, ai.movement.position.y);
    const shadowConfig = definition.shadow;
    this.shadow = scene.add
      .ellipse(
        startWorld.x,
        startWorld.y + shadowConfig.offsetY,
        shadowConfig.width,
        shadowConfig.height,
        0x000000,
        shadowConfig.alpha,
      )
      .setOrigin(0.5, 0.5);

    this.sprite = scene.add
      .sprite(startWorld.x, startWorld.y, enemyTextureKey(definition.id, 'idle'), 0)
      .setOrigin(0.5, definition.originY);

    const hpBar = definition.hpBar;
    this.hpBarBg = scene.add
      .image(startWorld.x, startWorld.y + hpBar.offsetY, hpBar.backgroundTexture)
      .setOrigin(0.5, 0.5);
    this.hpBarFill = scene.add
      .image(startWorld.x + hpBar.fillOffsetX, startWorld.y + hpBar.offsetY, hpBar.fillTexture)
      .setOrigin(0, 0.5);

    this._syncVisuals();
    this._refreshHpBar();
  }

  /** @returns {{x: number, y: number}} Célula de referência da IA. */
  get cell() {
    return this.ai.cell;
  }

  /** @returns {boolean} true enquanto o inimigo está vivo. */
  get alive() {
    return this.ai.alive;
  }

  /** @returns {string} Rótulo usado no hover e no clique (nome + PV atuais). */
  getLabel() {
    return `${this.definition.name} — ${this.stats.hp}/${this.stats.maxHp} PV`;
  }

  /**
   * Atualiza os atributos exibidos na barra de vida.
   *
   * @param {{maxHp: number, hp: number, atk: number, def: number, eva: number}} stats
   */
  setStats(stats) {
    this.stats = stats;
    this._refreshHpBar();
  }

  /**
   * Mostra ou esconde o inimigo conforme a visão do herói. Corpo, sombra e
   * barra de vida só aparecem quando a célula atual está visível; o estado
   * lógico, a IA e o combate não são alterados.
   *
   * @param {boolean} visible
   */
  setWorldVisible(visible) {
    const next = Boolean(visible);
    if (next === this._worldVisible) return;
    this._worldVisible = next;
    this._applyWorldVisibility();
  }

  /**
   * Monta a área de clique dinâmica acompanhando a posição interpolada do
   * sprite. Retorna null quando o inimigo está morto (deixa de ser alvo).
   *
   * @returns {object | null}
   */
  buildPickable() {
    if (!this.alive) return null;
    return buildEnemyPickable({
      enemyId: this.id,
      label: this.getLabel(),
      worldX: this.sprite.x,
      worldY: this.sprite.y,
      cellX: this.ai.cell.x,
      cellY: this.ai.cell.y,
      depth: this.sprite.depth,
      pick: this.definition.pick,
    });
  }

  /**
   * Avança timers visuais e sincroniza sprite, sombra e animação com a IA.
   *
   * @param {number} deltaMs Tempo transcorrido desde o último quadro (ms).
   */
  update(deltaMs) {
    const deltaSeconds = Math.min(Math.max(deltaMs, 0), 250) / 1000;
    if (this._attackTimer > 0) {
      this._attackTimer = Math.max(0, this._attackTimer - deltaSeconds);
    }
    this._syncVisuals();
    this._updateAnimation();
  }

  /**
   * Toca uma vez a animação de ataque na direção do golpe.
   *
   * @param {string} direction Direção isométrica do ataque.
   */
  playAttack(direction) {
    if (!this.alive || !DIRECTION_ORDER.includes(direction)) return;
    const key = enemyAnimationKey(this.definition.id, 'attack', direction);
    this._attackTimer = this.definition.attackAnimationSeconds;
    this._animationKey = key;
    this.sprite.play(key, true);
  }

  /**
   * Aplica um clarão breve ao sofrer dano.
   *
   * @param {{color?: number, durationMs?: number}} [options]
   */
  flashHit({ color = COMBAT_CONFIG.enemyHitTint, durationMs = COMBAT_CONFIG.hitFlashMs } = {}) {
    if (!this.sprite || this._deadVisual) return;
    const token = ++this._flashToken;
    this.sprite.setTintMode(Phaser.TintModes.FILL);
    this.sprite.setTint(color);
    this.scene.time.delayedCall(durationMs, () => {
      if (token !== this._flashToken || !this.sprite) return;
      this.sprite.clearTint();
    });
  }

  /**
   * Executa o colapso visual da morte (animação única), esconde a barra de
   * vida e agenda o fade do corpo. A IA já deve ter sido encerrada via kill().
   *
   * @param {string} [direction='se'] Direção da animação de morte.
   */
  playDeath(direction = 'se') {
    if (this._deadVisual) return;
    this._deadVisual = true;
    this._attackTimer = 0;
    this._flashToken += 1;
    this.sprite.clearTint();
    this.hpBarBg.setVisible(false);
    this.hpBarFill.setVisible(false);

    const facing = DIRECTION_ORDER.includes(direction) ? direction : 'se';
    const key = enemyAnimationKey(this.definition.id, 'death', facing);
    this._animationKey = key;
    this.sprite.play(key, true);

    // O fade começa perto do fim da animação de morte, que varia com o tipo.
    const deathSeconds =
      this.definition.frames.death / this.definition.animations.deathFrameRate;
    const fadeDelayMs = Math.max(
      COMBAT_CONFIG.enemyCorpseFadeDelayMs,
      deathSeconds * 1000 * 0.65,
    );
    this.scene.time.delayedCall(fadeDelayMs, () => {
      if (!this.sprite) return;
      this.scene.tweens.add({
        targets: [this.sprite, this.shadow],
        alpha: 0,
        duration: COMBAT_CONFIG.enemyCorpseFadeMs,
        ease: 'Quad.easeIn',
        onComplete: () => {
          this._corpseHidden = true;
          this._applyWorldVisibility();
        },
      });
    });
  }

  // ---------------------------------------------------------------------------
  // Sincronização visual
  // ---------------------------------------------------------------------------

  /** @private */
  _syncVisuals() {
    const logical = this.ai.movement.position;
    const world = gridToWorld(logical.x, logical.y);
    const baseDepth = (logical.x + logical.y) * DEPTH_STEP + DEPTH_LAYERS.ENEMY;
    const shadowOffset = this.definition.shadow.depthOffset;

    this.sprite.setPosition(world.x, world.y).setDepth(baseDepth);
    this.shadow
      .setPosition(world.x, world.y + this.definition.shadow.offsetY)
      .setDepth(baseDepth + shadowOffset);

    const barDepth = baseDepth + 0.6;
    const barY = world.y + this.definition.hpBar.offsetY;
    this.hpBarBg.setPosition(world.x, barY).setDepth(barDepth);
    this.hpBarFill.setPosition(world.x + this.definition.hpBar.fillOffsetX, barY).setDepth(barDepth + 0.01);
  }

  /** @private */
  _updateAnimation() {
    if (!this.alive) return;
    if (this._attackTimer > 0) return;

    const movement = this.ai.movement;
    const state = movement.isMoving ? 'walk' : 'idle';
    const key = enemyAnimationKey(this.definition.id, state, movement.direction);
    if (key !== this._animationKey) {
      this._animationKey = key;
      this.sprite.play(key, true);
    }
  }

  /** @private */
  _refreshHpBar() {
    const hpBar = this.definition.hpBar;
    const fraction = hpFraction(this.stats);
    const visible = this._worldVisible && !this._corpseHidden && this.alive && fraction > 0;
    if (this.hpBarFill) {
      this.hpBarFill.setVisible(visible);
      this.hpBarFill.setScale(Math.max(0, fraction), 1);
      if (visible) {
        const color = fraction <= hpBar.lowThreshold ? hpBar.lowColor : hpBar.highColor;
        this.hpBarFill.setTint(color);
      }
    }
    if (this.hpBarBg) {
      this.hpBarBg.setVisible(this._worldVisible && !this._corpseHidden && this.alive);
    }
  }

  /** Aplica visibilidade do corpo/sombra/barra respeitando morte e fade. @private */
  _applyWorldVisibility() {
    const showBody = this._worldVisible && !this._corpseHidden;
    if (this.sprite) this.sprite.setVisible(showBody);
    if (this.shadow) this.shadow.setVisible(showBody);
    this._refreshHpBar();
  }

  /**
   * Remove imediatamente a entidade visual da cena (sem animação de morte).
   * Usado em desaparecimentos instantâneos, como a troca de andar do Vigia.
   * @returns {void}
   */
  destroy() {
    this._flashToken += 1;
    this._deadVisual = true;
    this._corpseHidden = true;
    for (const key of ['sprite', 'shadow', 'hpBarBg', 'hpBarFill']) {
      const object = this[key];
      if (object && object.scene) object.destroy();
      this[key] = null;
    }
  }
}
