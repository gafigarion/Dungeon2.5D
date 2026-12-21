/**
 * Configuração da câmera principal: acompanhamento suave, zoom e margens.
 * Os valores foram pensados para a API do Phaser 4.3 (lerp independente de FPS).
 */

export const CAMERA_CONFIG = Object.freeze({
  /** Fração da distância percorrida por quadro no acompanhamento (0..1). */
  followLerp: 0.1,
  /** Área visível desejada, em pixels do mundo, para calcular o zoom inicial. */
  targetViewWidth: 960,
  targetViewHeight: 540,
  minZoom: 1,
  maxZoom: 3,
  zoomStep: 0.15,
  /** Margem de câmera além da caixa delimitadora do mapa (paredes e respiro). */
  boundsPaddingX: 160,
  boundsPaddingY: 130,
});

export const CAMERA_COLORS = Object.freeze({
  background: 0x080a11,
});

/**
 * Calcula o zoom inicial para que a área visível fique próxima de 960x540
 * pixels do mundo, respeitando os limites mínimo e máximo.
 *
 * @param {number} width Largura do viewport em pixels CSS.
 * @param {number} height Altura do viewport em pixels CSS.
 * @returns {number} Zoom recomendado.
 */
export function computeDefaultZoom(width, height) {
  const safeWidth = Math.max(1, width);
  const safeHeight = Math.max(1, height);
  const ideal = Math.min(
    safeWidth / CAMERA_CONFIG.targetViewWidth,
    safeHeight / CAMERA_CONFIG.targetViewHeight,
  );
  return clampZoom(ideal);
}

/**
 * Limita um valor de zoom ao intervalo permitido.
 *
 * @param {number} zoom Zoom desejado.
 * @returns {number} Zoom dentro de [minZoom, maxZoom].
 */
export function clampZoom(zoom) {
  return Math.min(CAMERA_CONFIG.maxZoom, Math.max(CAMERA_CONFIG.minZoom, zoom));
}
