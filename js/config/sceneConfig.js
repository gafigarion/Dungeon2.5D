/**
 * Constantes de posicionamento visual da cena (tochas, portal, áreas de clique).
 * Mantidas separadas dos dados do mapa para facilitar ajustes de arte.
 */

import { HALF_TILE_HEIGHT, HALF_TILE_WIDTH } from "./gridConfig.js";

export const TORCH_LAYOUT = Object.freeze({
  /** Deslocamento horizontal do ponto da face da parede (face esquerda/direita). */
  faceOffsetX: 16,
  /** Altura do ponto da face em relação ao centro da célula da parede. */
  faceOffsetY: -28.4,
  /** Suporte de parede (16x24): origem e ajuste fino. */
  sconceOriginX: 0.5,
  sconceOriginY: 0.86,
  sconceOffsetY: 0,
  /** Chama animada (12x18): origem e ajuste fino acima do suporte. */
  flameOriginX: 0.5,
  flameOriginY: 0.94,
  flameOffsetY: -15,
  /** Brilho aditivo (112x64) centralizado um pouco acima do suporte. */
  glowOffsetY: -18,
  glowOriginX: 0.5,
  glowOriginY: 0.5,
  glowAlpha: 0.34,
  glowScale: 0.9,
});

export const PORTAL_LAYOUT = Object.freeze({
  /** Brilho (80x48) centralizado na parede do portal. */
  glowOffsetX: 0,
  glowOffsetY: -26,
  glowOriginX: 0.5,
  glowOriginY: 0.5,
  glowAlpha: 0.6,
  glowScale: 1,
  pulseDurationMs: 1800,
  pulseMinAlpha: 0.32,
});

/**
 * Silhueta de clique da parede em coordenadas relativas ao centro da célula
 * (imagem 64x88 com origem vertical 72/88). O hexágono acompanha o topo e a
 * base em losango da arte: os cantos transparentes do retângulo da imagem não
 * capturam cliques de pisos vizinhos.
 */
export const WALL_PICK_POLYGON = Object.freeze([
  Object.freeze({ x: 0, y: -72 }),
  Object.freeze({ x: 32, y: -56 }),
  Object.freeze({ x: 32, y: 1 }),
  Object.freeze({ x: 0, y: 16 }),
  Object.freeze({ x: -32, y: 1 }),
  Object.freeze({ x: -32, y: -56 }),
]);

// Sombra dos nossos objetos
export const PROP_SHADOWS = Object.freeze({
  barrel: Object.freeze({ offsetY: 2, width: 17, height: 7, alpha: 0.34 }),
  crate: Object.freeze({ offsetY: 3, width: 40, height: 15, alpha: 0.34 }),
  pillar: Object.freeze({ offsetY: 3, width: 38, height: 15, alpha: 0.36 }),
  pillar_broken: Object.freeze({
    offsetY: 3,
    width: 36,
    height: 14,
    alpha: 0.32,
  }),
  //Alterada Sombra da mesa
  table: Object.freeze({
    offsetX: 8,
    offsetY: 9,
    width: 48,
    height: 14,
    alpha: 0.25,
  }),
  bench: Object.freeze({
    offsetX: 16,
    offsetY: 16,
    width: 82,
    height: 24,
    alpha: 0.28,
  }),
  keg_rack: Object.freeze({
    offsetY: 4,
    width: 46,
    height: 16,
    alpha: 0.34,
  }),
  minecart_gold: Object.freeze({
    offsetY: 2,
    width: 42,
    height: 15,
    alpha: 0.34,
  }),
  chest_wood: Object.freeze({ offsetY: 2, width: 36, height: 13, alpha: 0.34 }),
  stalagmite_large: Object.freeze({
    offsetY: 2,
    width: 34,
    height: 13,
    alpha: 0.36,
  }),
  crystals_violet: Object.freeze({
    offsetY: 2,
    width: 42,
    height: 15,
    alpha: 0.34,
  }),
  glowing_mushrooms: Object.freeze({
    offsetY: 1,
    width: 26,
    height: 10,
    alpha: 0.3,
  }),
});

/**
 * Lanterna de parede do pacote Gridwright (64x128, âncora 2x [32, 96]).
 * O deslocamento vertical positivo assenta a lanterna na face da parede do
 * projeto, que é mais alta que a parede de referência do pacote.
 */
export const LANTERN_LAYOUT = Object.freeze({
  originX: 0.5,
  originY: 96 / 128,
  offsetY: 12,
  animation: "prop_lantern_burn",
});

export const HERO_SHADOW = Object.freeze({
  offsetY: 1,
  width: 34,
  height: 13,
  alpha: 0.38,
  depthOffset: -0.1,
});

/**
 * Regras de "transparência de oclusão": quando uma parede alta à frente do
 * herói cobre parte da silhueta dele, ela fica translúcida para manter o
 * personagem legível (paredes atrás do herói não são afetadas).
 */
export const CELL_OCCLUSION = Object.freeze({
  /** Retângulo da silhueta do herói em relação ao centro da célula. */
  heroHalfWidth: 17,
  heroTop: 60,
  heroBottom: 4,
  /** Retângulo aproximado do corpo da parede em relação ao centro da célula. */
  wallHalfWidth: 28,
  wallTop: 70,
  wallBottom: 12,
  /** Opacidade mínima da parede quando está ocultando o herói. */
  fadedAlpha: 0.26,
  /** Velocidade da transição (quanto maior, mais rápida). */
  transitionSpeed: 14,
});

export const MARKER_CONFIG = Object.freeze({
  targetScale: 1,
  targetPulseScale: 1.12,
  targetPulseDurationMs: 900,
  cursorAlpha: 0.85,
  blockedDurationMs: 420,
  pathDotAlpha: 0.85,
  maxPathDots: 80,
});

export const AMBIENCE_CONFIG = Object.freeze({
  dustCount: 18,
  dustAlphaMin: 0.12,
  dustAlphaMax: 0.4,
  dustFloatDistance: 28,
  dustFloatDurationMinMs: 4200,
  dustFloatDurationMaxMs: 7800,
  dustDepth: 5000,
});

/**
 * Campo de visão do herói (efeito puramente visual): a vinheta em DOM escurece
 * progressivamente o cenário conforme a distância do herói, acompanhando câmera
 * e zoom. Os raios são medidos em passos ortogonais da grade e convertidos para
 * pixels do mundo pela projeção isométrica.
 */
export const HERO_FIELD_OF_VIEW = Object.freeze({
  /** Raio totalmente claro ao redor do herói, em células. */
  innerRadiusCells: 3.0,
  /** Raio intermediário da penumbra, em células. */
  midRadiusCells: 5.0,
  /** Raio em que a escuridão atinge a opacidade máxima, em células. */
  outerRadiusCells: 8.0,
  /** Opacidade da penumbra no raio intermediário (0..1). */
  midOpacity: 0.32,
  /** Opacidade máxima nas bordas (0..1). */
  maxOpacity: 0.74,
  /** Ajuste vertical do centro do clarão em relação aos pés do sprite (px do mundo). */
  focusOffsetY: -28,
  /** Distância no mundo de um passo ortogonal da grade (ex.: (1,0) → (32, 16)). */
  worldPixelsPerCell: Math.hypot(HALF_TILE_WIDTH, HALF_TILE_HEIGHT),
});

/**
 * Aparência da visão restrita à sala (estilo Stoneshard). Células nunca
 * reveladas ficam ocultas (mostrando o fundo escuro); células já exploradas
 * continuam visíveis, porém escurecidas e com tom azulado (memória do mapa).
 * Inimigos só aparecem quando estão na parte atualmente visível.
 */
export const FOG_OF_WAR_CONFIG = Object.freeze({
  /** Tinta multiplicativa aplicada a pisos, paredes, props e decalques em memória. */
  exploredTint: 0x4a5370,
  /** Opacidade de paredes/props/decalques na memória do mapa (0..1). */
  exploredAlpha: 0.94,
  /** Opacidade relativa das sombras de props na memória do mapa (0..1). */
  exploredShadowAlpha: 0.45,
});
