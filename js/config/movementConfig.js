/**
 * Parâmetros de movimentação do herói (Etapa 1).
 * O movimento é por células ortogonais; cada passo tem duração fixa.
 */

export const MOVEMENT_CONFIG = Object.freeze({
  /** Duração de um passo entre células vizinhas, em segundos. */
  stepDurationSeconds: 0.24,
  /** Frames por segundo das animações do herói. */
  idleFrameRate: 4,
  walkFrameRate: 11,
});
