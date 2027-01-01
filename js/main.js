/**
 * Ponto de entrada da aplicação: cria o HUD HTML e inicializa o jogo Phaser.
 * A lógica de jogo fica nas cenas e nos sistemas puros (js/systems).
 */

import Phaser from 'phaser';

import { CAMERA_COLORS } from './config/cameraConfig.js';
import { BootScene } from './scenes/BootScene.js';
import { DungeonScene } from './scenes/DungeonScene.js';
import { Hud } from './ui/hud.js';

const debugEnabled = new URLSearchParams(window.location.search).has('debug');
const hud = new Hud(document, { debug: debugEnabled });

const gameConfig = {
  type: Phaser.AUTO,
  parent: 'game-root',
  backgroundColor: CAMERA_COLORS.background,
  // pixelArt aplica nearest-neighbor, desliga antialias e ativa roundPixels.
  pixelArt: true,
  scale: {
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: window.innerWidth,
    height: window.innerHeight,
  },
  callbacks: {
    preBoot: (game) => {
      game.registry.set('hud', hud);
    },
  },
  scene: [BootScene, DungeonScene],
};

const game = new Phaser.Game(gameConfig);

// Gancho opcional de depuração: abra com ?debug na URL para inspecionar o jogo
// pelo console e exibir o painel técnico (não é usado por nenhuma regra do jogo).
if (debugEnabled) {
  window.__GAME__ = game;
}

window.addEventListener('beforeunload', () => {
  hud.destroy();
  game.destroy(true);
});
