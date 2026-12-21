/**
 * Controlador da câmera principal (adaptador fino sobre a câmera do Phaser).
 *
 * Responsabilidades:
 * - limitar a câmera aos arredores do mapa;
 * - acompanhar o sprite do herói com interpolação suave (lerp do Phaser 4.3);
 * - aplicar zoom com limites e recentralizar sob demanda.
 */

import {
  CAMERA_CONFIG,
  clampZoom,
  computeDefaultZoom,
} from '../config/cameraConfig.js';

export class CameraController {
  /**
   * @param {Phaser.Scene} scene Cena dona da câmera.
   * @param {{x: number, y: number}} target Objeto com posição do herói (ex.: sprite).
   * @param {{x: number, y: number, width: number, height: number}} bounds Limites do mundo.
   * @param {(zoom: number) => void} [onZoomChanged] Callback opcional para a UI.
   */
  constructor(scene, target, bounds, onZoomChanged = null) {
    this.scene = scene;
    this.camera = scene.cameras.main;
    this.target = target;
    this.bounds = bounds;
    this.onZoomChanged = onZoomChanged;
    this._zoomTween = null;
    this._targetZoom = null;
  }

  /**
   * Configura limites, zoom inicial e acompanhamento suave.
   *
   * @param {number} viewportWidth Largura atual do viewport em pixels CSS.
   * @param {number} viewportHeight Altura atual do viewport em pixels CSS.
   */
  initialize(viewportWidth, viewportHeight) {
    const camera = this.camera;
    camera.setBounds(
      this.bounds.x,
      this.bounds.y,
      this.bounds.width,
      this.bounds.height,
    );
    const initialZoom = computeDefaultZoom(viewportWidth, viewportHeight);
    this._targetZoom = initialZoom;
    camera.setZoom(initialZoom);
    camera.startFollow(
      this.target,
      true,
      CAMERA_CONFIG.followLerp,
      CAMERA_CONFIG.followLerp,
    );
    camera.centerOn(this.target.x, this.target.y);
    this._notifyZoom(initialZoom);
  }

  /** @returns {number} Zoom atual da câmera. */
  getZoom() {
    return this.camera.zoom;
  }

  /**
   * Aplica um novo zoom respeitando os limites, com transição curta.
   *
   * @param {number} nextZoom Zoom desejado.
   */
  setZoom(nextZoom) {
    const clamped = clampZoom(nextZoom);
    this._targetZoom = clamped;
    if (this._zoomTween) {
      this._zoomTween.stop();
      this._zoomTween = null;
    }
    if (Math.abs(clamped - this.camera.zoom) < 1e-4) {
      this.camera.setZoom(clamped);
      this._notifyZoom(clamped);
      return;
    }
    this._zoomTween = this.scene.tweens.add({
      targets: this.camera,
      zoom: clamped,
      duration: 160,
      ease: 'Quad.easeOut',
      onUpdate: () => this._notifyZoom(this.camera.zoom),
      onComplete: () => {
        this.camera.setZoom(clamped);
        this._zoomTween = null;
        this._notifyZoom(clamped);
      },
    });
  }

  /**
   * Aproxima (passos positivos) ou afasta (passos negativos) a câmera.
   *
   * @param {number} steps Quantidade de incrementos de zoom.
   */
  zoomBySteps(steps) {
    const base = this._targetZoom ?? this.camera.zoom;
    this.setZoom(base + steps * CAMERA_CONFIG.zoomStep);
  }

  /** Recentraliza a câmera no herói imediatamente. */
  recenter() {
    this.camera.centerOn(this.target.x, this.target.y);
  }

  /**
   * Reage ao redimensionamento do viewport, mantendo o zoom dentro dos limites.
   */
  handleResize() {
    this.setZoom(this._targetZoom ?? this.camera.zoom);
  }

  /** @private */
  _notifyZoom(zoom) {
    if (this.onZoomChanged) this.onZoomChanged(zoom);
  }

  /** Libera tweens pendentes. */
  destroy() {
    if (this._zoomTween) {
      this._zoomTween.stop();
      this._zoomTween = null;
    }
  }
}
