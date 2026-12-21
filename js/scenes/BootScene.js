/**
 * Cena de carregamento: baixa todos os recursos do manifesto, exibe progresso
 * (no HUD HTML) e registra as animações antes de iniciar a dungeon.
 */

import Phaser from 'phaser';
import { ASSET_MANIFEST } from '../config/assets.js';
import { registerAnimations } from '../config/animations.js';

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
    this.loadErrors = [];
  }

  /** @override */
  init() {
    this.loadErrors = [];
  }

  /** @override */
  preload() {
    const hud = this.registry.get('hud');
    if (hud) hud.showLoading();

    this.load.on(Phaser.Loader.Events.PROGRESS, (value) => {
      if (hud) hud.setLoadingProgress(value);
    });

    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, (file) => {
      const url = file?.url ?? file?.key ?? 'recurso desconhecido';
      this.loadErrors.push(url);
    });

    for (const asset of ASSET_MANIFEST) {
      if (asset.type === 'spritesheet') {
        this.load.spritesheet(asset.key, asset.url, {
          frameWidth: asset.frameWidth,
          frameHeight: asset.frameHeight,
        });
      } else {
        this.load.image(asset.key, asset.url);
      }
    }
  }

  /** @override */
  create() {
    const hud = this.registry.get('hud');
    if (this.loadErrors.length > 0) {
      const details = `Não foi possível carregar: ${this.loadErrors.join(', ')}. ` +
        'Verifique se o projeto está sendo servido por um servidor HTTP local ' +
        '(por exemplo: python -m http.server 8080) a partir da raiz do projeto.';
      if (hud) hud.showLoadError(details);
      return;
    }

    registerAnimations(this);
    if (hud) hud.finishLoading();
    this.scene.start('DungeonScene');
  }
}
