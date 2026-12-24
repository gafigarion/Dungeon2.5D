/**
 * Geometria pura da vinheta de campo de visão do herói (sem Phaser nem DOM).
 *
 * A cena calcula o layout em pixels de tela e o HUD apenas aplica os valores
 * como variáveis CSS. O efeito é puramente visual: não altera colisão, IA,
 * linha de visão nem regras de combate.
 */

import { HERO_FIELD_OF_VIEW } from '../config/sceneConfig.js';

/** @param {number} value @param {number} fallback */
function finiteOr(value, fallback) {
  return Number.isFinite(value) ? value : fallback;
}

/** @param {number} value */
function clamp01(value) {
  return Math.min(1, Math.max(0, value));
}

/**
 * Converte a posição do herói e os raios do campo de visão para medidas em
 * pixels de tela usadas pela vinheta.
 *
 * @param {object} params
 * @param {number} [params.heroWorldX] Posição X do herói no mundo.
 * @param {number} [params.heroWorldY] Posição Y do herói no mundo (pés do sprite).
 * @param {number} [params.viewX] Canto superior esquerdo visível do mundo.
 * @param {number} [params.viewY] Canto superior esquerdo visível do mundo.
 * @param {number} [params.zoom] Zoom atual da câmera.
 * @param {typeof HERO_FIELD_OF_VIEW} [params.config] Configuração do campo de visão.
 * @returns {{
 *   screenX: number,
 *   screenY: number,
 *   innerRadiusPx: number,
 *   midRadiusPx: number,
 *   outerRadiusPx: number,
 *   midOpacity: number,
 *   maxOpacity: number,
 * }} Medidas em pixels CSS da tela (opacidades entre 0 e 1).
 */
export function computeVisionOverlayLayout({
  heroWorldX = 0,
  heroWorldY = 0,
  viewX = 0,
  viewY = 0,
  zoom = 1,
  config = HERO_FIELD_OF_VIEW,
} = {}) {
  const safeZoom = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
  const worldPixelsPerCell = Math.max(
    0,
    finiteOr(config.worldPixelsPerCell, HERO_FIELD_OF_VIEW.worldPixelsPerCell),
  );
  const focusOffsetY = finiteOr(config.focusOffsetY, 0);
  const radiusPx = (cells) =>
    Math.max(0, finiteOr(cells, 0)) * worldPixelsPerCell * safeZoom;

  return {
    screenX: (finiteOr(heroWorldX, 0) - finiteOr(viewX, 0)) * safeZoom,
    screenY:
      (finiteOr(heroWorldY, 0) + focusOffsetY - finiteOr(viewY, 0)) * safeZoom,
    innerRadiusPx: radiusPx(config.innerRadiusCells),
    midRadiusPx: radiusPx(config.midRadiusCells),
    outerRadiusPx: radiusPx(config.outerRadiusCells),
    midOpacity: clamp01(finiteOr(config.midOpacity, 0)),
    maxOpacity: clamp01(finiteOr(config.maxOpacity, 0)),
  };
}
