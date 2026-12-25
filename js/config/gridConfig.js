/**
 * Configuração geométrica da grade isométrica 2:1.
 *
 * A "grade lógica" é um tabuleiro 2D comum (x para a direita, y para baixo).
 * A projeção isométrica converte cada célula em um losango de 64x32 pixels.
 */

export const TILE_WIDTH = 64;
export const TILE_HEIGHT = 32;
export const HALF_TILE_WIDTH = TILE_WIDTH / 2;
export const HALF_TILE_HEIGHT = TILE_HEIGHT / 2;

/** Altura visual das paredes (da base até o topo da capa), em pixels do mundo. */
export const WALL_HEIGHT = 56;
export const WALL_IMAGE_WIDTH = 64;
export const WALL_IMAGE_HEIGHT = 88;
/**
 * Origem vertical da imagem de parede (88px): o centro da base do bloco fica
 * em y=72, então posicionar o sprite com origem (0.5, 72/88) no centro da
 * célula faz a parede "levantar" a partir do piso.
 */
export const WALL_ORIGIN_Y = 72 / WALL_IMAGE_HEIGHT;

export const HERO_FRAME_WIDTH = 64;
export const HERO_FRAME_HEIGHT = 80;
/** Ponto de contato dos pés do herói dentro do quadro de 80px. */
export const HERO_ORIGIN_Y = 74 / HERO_FRAME_HEIGHT;

/** Origem do sistema de coordenadas do mundo (centro do losango da célula 0,0). */
export const WORLD_ORIGIN = Object.freeze({ x: 0, y: 0 });

/** Resolução usada para ordenar desenhos por profundidade (maior = mais à frente). */
export const DEPTH_STEP = 10;

/**
 * Camadas de profundidade. Objetos "do chão" (piso, decalques) ficam em
 * profundidades fixas negativas; tudo que tem volume usa (x + y) * DEPTH_STEP
 * + camada, garantindo o desenho correto em isométrico.
 */
export const DEPTH_LAYERS = Object.freeze({
  BACKGROUND: -2000,
  FLOOR: -1000,
  DECAL: -900,
  /** Trilhos e outros desenhos planos sobre o piso (acima dos decalques). */
  FLOOR_OVERLAY: -880,
  CURSOR: 0.5,
  PATH_DOT: 1.4,
  TARGET_MARKER: 1.8,
  WALL: 3,
  TORCH_GLOW: 3.2,
  TORCH_SCONCE: 3.4,
  TORCH_FLAME: 3.5,
  LANTERN: 3.45,
  PORTAL_GLOW: 3.6,
  PROP: 4,
  /** Inimigos ficam logo atrás do herói na mesma célula lógica. */
  ENEMY: 4.8,
  HERO: 5,
  BLOCKED_MARKER: 100000,
});
