/**
 * Manifesto único de recursos carregados pelo BootScene.
 * Todos os caminhos são relativos à raiz do projeto (onde fica o index.html).
 */

import { HERO_FRAME_HEIGHT, HERO_FRAME_WIDTH } from "./gridConfig.js";
import { ENEMY_ANIMATION_STATES, ENEMY_TYPES } from "./enemyConfig.js";
import { enemyTextureKey } from "./animations.js";

const image = (key, url) => Object.freeze({ key, type: "image", url });
const sheet = (key, url, frameWidth, frameHeight) =>
  Object.freeze({ key, type: "spritesheet", url, frameWidth, frameHeight });

/** Sheets de todos os tipos de inimigo: `<tipo>_<estado>.png`. */
const enemySheets = Object.values(ENEMY_TYPES).flatMap((definition) =>
  ENEMY_ANIMATION_STATES.map((state) => {
    const key = enemyTextureKey(definition.id, state);
    return sheet(
      key,
      `assets/characters/${key}.png`,
      definition.frameWidth,
      definition.frameHeight,
    );
  }),
);

/** Trilhos 01..15 da amostra Gridwright (peças 64x64 ou 64x32). */
const railImages = Array.from({ length: 15 }, (_, index) => {
  const number = String(index + 1).padStart(2, "0");
  return image(`prop_rail_${number}`, `assets/objects/rail_${number}.png`);
});

export const ASSET_MANIFEST = Object.freeze([
  // Fundo
  image("bg_abyss", "assets/fx/bg_abyss.png"),

  // Pisos e decalques
  image("floor_0", "assets/tiles/floor_0.png"),
  image("floor_1", "assets/tiles/floor_1.png"),
  image("floor_2", "assets/tiles/floor_2.png"),
  image("floor_3", "assets/tiles/floor_3.png"),
  image("floor_4", "assets/tiles/floor_4.png"),
  image("floor_5", "assets/tiles/floor_5.png"),
  image("decal_moss", "assets/tiles/decal_moss.png"),
  image("decal_crack", "assets/tiles/decal_crack.png"),
  image("decal_puddle", "assets/tiles/decal_puddle.png"),
  image("decal_rubble", "assets/tiles/decal_rubble.png"),
  image("decal_bones", "assets/tiles/decal_bones.png"),
  image("decal_exit_sigil", "assets/tiles/decal_exit_sigil.png"),
  sheet("decal_cave_water", "assets/tiles/cavewater.png", 64, 64),

  // Paredes
  image("wall_block_0", "assets/tiles/wall_block_0.png"),
  image("wall_block_1", "assets/tiles/wall_block_1.png"),
  image("wall_block_2", "assets/tiles/wall_block_2.png"),
  image("wall_gate", "assets/tiles/wall_gate.png"),
  image("wall_portal", "assets/tiles/wall_portal.png"),
  image("wall_porta_0", "assets/tiles/wall_porta_0.png"),
  image("wall_porta_1", "assets/tiles/wall_porta_1.png"),

  // Objetos de cenário
  image("prop_barrel", "assets/objects/barrel.png"),
  image("prop_crate", "assets/objects/crate.png"),
  image("prop_pillar", "assets/objects/pillar.png"),
  image("prop_pillar_broken", "assets/objects/pillar_broken.png"),
  image("prop_table", "assets/objects/table.png"),
  image("prop_bench", "assets/objects/bench.png"),
  image("prop_keg_rack", "assets/objects/keg_rack.png"),
  image("torch_sconce", "assets/objects/torch_sconce.png"),

  // Objetos da amostra Gridwright (trilhos, natureza, mina, baú, água e lanterna)
  ...railImages,
  image("prop_minecart_gold", "assets/objects/minecart_gold.png"),
  image("prop_chest_wood", "assets/objects/chest_wood.png"),
  image("prop_stalagmite_large", "assets/objects/stalagmite_large.png"),
  image("prop_crystals_violet", "assets/objects/crystals_violet.png"),
  image("prop_mushrooms_glowing", "assets/objects/mushrooms_glowing.png"),
  sheet("prop_lantern", "assets/objects/lantern.png", 64, 128),

  // Efeitos e marcadores
  image("fx_tile_cursor", "assets/fx/tile_cursor.png"),
  image("fx_target_marker", "assets/fx/target_marker.png"),
  image("fx_path_dot", "assets/fx/path_dot.png"),
  image("fx_blocked_marker", "assets/fx/blocked_marker.png"),
  image("fx_portal_glow", "assets/fx/portal_glow.png"),
  image("fx_torch_glow", "assets/fx/torch_glow.png"),
  image("fx_dust_speck", "assets/fx/dust_speck.png"),
  sheet("fx_torch_flame", "assets/fx/torch_flame.png", 12, 18),
  image("fx_hit_spark", "assets/fx/hit_spark.png"),
  image("fx_enemy_bar_bg", "assets/fx/enemy_bar_bg.png"),
  image("fx_enemy_bar_fill", "assets/fx/enemy_bar_fill.png"),

  // Herói (4 direções x estados)
  sheet(
    "hero_idle",
    "assets/characters/hero_idle.png",
    HERO_FRAME_WIDTH,
    HERO_FRAME_HEIGHT,
  ),
  sheet(
    "hero_walk",
    "assets/characters/hero_walk.png",
    HERO_FRAME_WIDTH,
    HERO_FRAME_HEIGHT,
  ),
  sheet(
    "hero_attack",
    "assets/characters/hero_attack.png",
    HERO_FRAME_WIDTH,
    HERO_FRAME_HEIGHT,
  ),
  sheet(
    "hero_kneel",
    "assets/characters/hero_kneel.png",
    HERO_FRAME_WIDTH,
    HERO_FRAME_HEIGHT,
  ),
  sheet(
    "hero_death",
    "assets/characters/hero_death.png",
    HERO_FRAME_WIDTH,
    HERO_FRAME_HEIGHT,
  ),

  // Inimigos (4 direções x estados, por tipo)
  ...enemySheets,
]);
