/**
 * Manifesto único de recursos carregados pelo BootScene.
 * Todos os caminhos são relativos à raiz do projeto (onde fica o index.html).
 */

import { HERO_FRAME_HEIGHT, HERO_FRAME_WIDTH } from './gridConfig.js';
import { ENEMY_TYPES } from './enemyConfig.js';

const image = (key, url) => Object.freeze({ key, type: 'image', url });
const sheet = (key, url, frameWidth, frameHeight) =>
  Object.freeze({ key, type: 'spritesheet', url, frameWidth, frameHeight });

export const ASSET_MANIFEST = Object.freeze([
  // Fundo
  image('bg_abyss', 'assets/fx/bg_abyss.png'),

  // Pisos e decalques
  image('floor_0', 'assets/tiles/floor_0.png'),
  image('floor_1', 'assets/tiles/floor_1.png'),
  image('floor_2', 'assets/tiles/floor_2.png'),
  image('floor_3', 'assets/tiles/floor_3.png'),
  image('floor_4', 'assets/tiles/floor_4.png'),
  image('floor_5', 'assets/tiles/floor_5.png'),
  image('decal_moss', 'assets/tiles/decal_moss.png'),
  image('decal_crack', 'assets/tiles/decal_crack.png'),
  image('decal_puddle', 'assets/tiles/decal_puddle.png'),
  image('decal_rubble', 'assets/tiles/decal_rubble.png'),
  image('decal_bones', 'assets/tiles/decal_bones.png'),
  image('decal_exit_sigil', 'assets/tiles/decal_exit_sigil.png'),

  // Paredes
  image('wall_block_0', 'assets/tiles/wall_block_0.png'),
  image('wall_block_1', 'assets/tiles/wall_block_1.png'),
  image('wall_block_2', 'assets/tiles/wall_block_2.png'),
  image('wall_gate', 'assets/tiles/wall_gate.png'),
  image('wall_portal', 'assets/tiles/wall_portal.png'),

  // Objetos de cenário
  image('prop_barrel', 'assets/objects/barrel.png'),
  image('prop_crate', 'assets/objects/crate.png'),
  image('prop_pillar', 'assets/objects/pillar.png'),
  image('prop_pillar_broken', 'assets/objects/pillar_broken.png'),
  image('prop_table', 'assets/objects/table.png'),
  image('torch_sconce', 'assets/objects/torch_sconce.png'),

  // Efeitos e marcadores
  image('fx_tile_cursor', 'assets/fx/tile_cursor.png'),
  image('fx_target_marker', 'assets/fx/target_marker.png'),
  image('fx_path_dot', 'assets/fx/path_dot.png'),
  image('fx_blocked_marker', 'assets/fx/blocked_marker.png'),
  image('fx_portal_glow', 'assets/fx/portal_glow.png'),
  image('fx_torch_glow', 'assets/fx/torch_glow.png'),
  image('fx_dust_speck', 'assets/fx/dust_speck.png'),
  sheet('fx_torch_flame', 'assets/fx/torch_flame.png', 12, 18),
  image('fx_hit_spark', 'assets/fx/hit_spark.png'),
  image('fx_enemy_bar_bg', 'assets/fx/enemy_bar_bg.png'),
  image('fx_enemy_bar_fill', 'assets/fx/enemy_bar_fill.png'),

  // Herói (4 direções x estados)
  sheet('hero_idle', 'assets/characters/hero_idle.png', HERO_FRAME_WIDTH, HERO_FRAME_HEIGHT),
  sheet('hero_walk', 'assets/characters/hero_walk.png', HERO_FRAME_WIDTH, HERO_FRAME_HEIGHT),
  sheet('hero_attack', 'assets/characters/hero_attack.png', HERO_FRAME_WIDTH, HERO_FRAME_HEIGHT),

  // Esqueleto (4 direções x estados)
  sheet('skeleton_idle', 'assets/characters/skeleton_idle.png', ENEMY_TYPES.skeleton.frameWidth, ENEMY_TYPES.skeleton.frameHeight),
  sheet('skeleton_walk', 'assets/characters/skeleton_walk.png', ENEMY_TYPES.skeleton.frameWidth, ENEMY_TYPES.skeleton.frameHeight),
  sheet('skeleton_attack', 'assets/characters/skeleton_attack.png', ENEMY_TYPES.skeleton.frameWidth, ENEMY_TYPES.skeleton.frameHeight),
  sheet('skeleton_death', 'assets/characters/skeleton_death.png', ENEMY_TYPES.skeleton.frameWidth, ENEMY_TYPES.skeleton.frameHeight),
]);
