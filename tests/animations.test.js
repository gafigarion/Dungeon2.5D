import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';

import { ASSET_MANIFEST } from '../js/config/assets.js';
import {
  HERO_ATTACK_FRAME_COUNT,
  HERO_ATTACK_FRAME_RATE,
  HERO_DEATH_FRAME_COUNT,
  HERO_DEATH_FRAME_RATE,
  HERO_IDLE_FRAME_COUNT,
  HERO_KNEEL_FRAME_COUNT,
  HERO_KNEEL_FRAME_RATE,
  HERO_WALK_FRAME_COUNT,
  SKELETON_ATTACK_FRAME_COUNT,
  SKELETON_DEATH_FRAME_COUNT,
  SKELETON_IDLE_FRAME_COUNT,
  SKELETON_WALK_FRAME_COUNT,
  buildAnimationDefinitions,
  enemyAnimationKey,
  enemyTextureKey,
  heroAnimationKey,
  skeletonAnimationKey,
} from '../js/config/animations.js';
import { ENEMY_ANIMATION_STATES, ENEMY_TYPES } from '../js/config/enemyConfig.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIRECTIONS = ['se', 'sw', 'ne', 'nw'];

/** Decodifica um PNG RGBA8 sem interlace (IHDR + IDAT), só para inspeção de quadros. */
function decodeRgbaPng(relativePath) {
  const buffer = readFileSync(resolve(ROOT, relativePath));
  let offset = 8;
  let width = 0;
  let height = 0;
  const chunks = [];
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      assert.equal(data[8], 8, 'bit depth');
      assert.equal(data[9], 6, 'color type RGBA');
      assert.equal(data[12], 0, 'sem entrelaçamento');
    } else if (type === 'IDAT') {
      chunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + length;
  }

  const raw = inflateSync(Buffer.concat(chunks));
  const stride = width * 4;
  const pixels = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x += 1) {
      const left = x >= 4 ? pixels[y * stride + x - 4] : 0;
      const up = y > 0 ? pixels[(y - 1) * stride + x] : 0;
      const corner = x >= 4 && y > 0 ? pixels[(y - 1) * stride + x - 4] : 0;
      let value = line[x];
      if (filter === 1) value += left;
      else if (filter === 2) value += up;
      else if (filter === 3) value += (left + up) >> 1;
      else if (filter === 4) {
        const estimate = left + up - corner;
        const deltaLeft = Math.abs(estimate - left);
        const deltaUp = Math.abs(estimate - up);
        const deltaCorner = Math.abs(estimate - corner);
        value += deltaLeft <= deltaUp && deltaLeft <= deltaCorner ? left : deltaUp <= deltaCorner ? up : corner;
      }
      pixels[y * stride + x] = value & 0xff;
    }
  }
  return { width, height, pixels, stride };
}

/** Retângulo visível (alfa >= 24) de um quadro 64×80 da spritesheet. */
function frameBounds(image, column, row, frameWidth = 64, frameHeight = 80) {
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  let bottom = -Infinity;
  for (let y = 0; y < frameHeight; y += 1) {
    for (let x = 0; x < frameWidth; x += 1) {
      const globalX = column * frameWidth + x;
      const globalY = row * frameHeight + y;
      if (image.pixels[globalY * image.stride + globalX * 4 + 3] >= 24) {
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
  }
  return Number.isFinite(left) ? { left, right, top, bottom } : null;
}

test('manifesto de recursos não tem chaves duplicadas, usa caminhos relativos e os arquivos existem', () => {
  const keys = ASSET_MANIFEST.map((asset) => asset.key);
  assert.equal(new Set(keys).size, keys.length);
  for (const asset of ASSET_MANIFEST) {
    assert.match(asset.url, /^assets\/[a-z0-9_/-]+\.png$/);
    assert.ok(asset.type === 'image' || asset.type === 'spritesheet');
    if (asset.type === 'spritesheet') {
      assert.ok(asset.frameWidth > 0 && asset.frameHeight > 0);
    }
    assert.equal(
      existsSync(resolve(ROOT, asset.url)),
      true,
      `arquivo ausente para "${asset.key}": ${asset.url}`,
    );
  }

  for (const key of [
    'hero_idle',
    'hero_walk',
    'hero_attack',
    'hero_kneel',
    'hero_death',
    'skeleton_idle',
    'skeleton_walk',
    'skeleton_attack',
    'skeleton_death',
    'fx_hit_spark',
    'fx_enemy_bar_bg',
    'fx_enemy_bar_fill',
    'prop_rail_01',
    'prop_rail_15',
    'prop_barrel',
    'prop_table',
    'prop_bench',
    'prop_keg_rack',
    'prop_minecart_gold',
    'prop_chest_wood',
    'prop_stalagmite_large',
    'prop_crystals_violet',
    'prop_mushrooms_glowing',
    'decal_cave_water',
    'prop_lantern',
  ]) {
    assert.ok(keys.includes(key), `chave ausente no manifesto: ${key}`);
  }

  // Spritesheets animadas do pacote Gridwright: 4 quadros na horizontal.
  // A água virou decalque de piso (sheet 64x64) e a lanterna continua como prop.
  for (const [key, width, height] of [
    ['decal_cave_water', 256, 64],
    ['prop_lantern', 256, 128],
  ]) {
    const asset = ASSET_MANIFEST.find((item) => item.key === key);
    assert.ok(asset && asset.type === 'spritesheet', `sheet ausente: ${key}`);
    const buffer = readFileSync(resolve(ROOT, asset.url));
    assert.equal(buffer.readUInt32BE(16), width, `${key}: largura`);
    assert.equal(buffer.readUInt32BE(20), height, `${key}: altura`);
    assert.equal(asset.frameWidth, 64);
    assert.equal(asset.frameHeight, height);
  }

  // Todo tipo de inimigo tem os quatro estados registrados no manifesto.
  for (const definition of Object.values(ENEMY_TYPES)) {
    for (const state of ENEMY_ANIMATION_STATES) {
      const texture = enemyTextureKey(definition.id, state);
      assert.ok(keys.includes(texture), `textura ausente no manifesto: ${texture}`);
    }
  }
});

test('spritesheets de inimigos têm a largura e a altura dos quadros declarados', () => {
  const manifestByKey = new Map(ASSET_MANIFEST.map((asset) => [asset.key, asset]));

  for (const definition of Object.values(ENEMY_TYPES)) {
    for (const state of ENEMY_ANIMATION_STATES) {
      const texture = enemyTextureKey(definition.id, state);
      const asset = manifestByKey.get(texture);
      assert.ok(asset && asset.type === 'spritesheet', `sheet ausente: ${texture}`);
      const buffer = readFileSync(resolve(ROOT, asset.url));
      const width = buffer.readUInt32BE(16);
      const height = buffer.readUInt32BE(20);
      assert.equal(asset.frameWidth, definition.frameWidth);
      assert.equal(asset.frameHeight, definition.frameHeight);
      assert.equal(
        width,
        definition.frames[state] * definition.frameWidth,
        `${texture}: largura deve corresponder a ${definition.frames[state]} quadros`,
      );
      assert.equal(height, 4 * definition.frameHeight, `${texture}: quatro direções`);
    }
  }
});

test('animações do herói cobrem as quatro direções, os estados e as quedas', () => {
  const definitions = buildAnimationDefinitions();
  const byKey = new Map(definitions.map((definition) => [definition.key, definition]));
  const manifestKeys = new Set(ASSET_MANIFEST.map((asset) => asset.key));

  // estado: [textura, quadros, repeat, frameRate esperado (ou null = só > 0)]
  const heroStates = [
    ['idle', 'hero_idle', HERO_IDLE_FRAME_COUNT, -1, null],
    ['walk', 'hero_walk', HERO_WALK_FRAME_COUNT, -1, null],
    ['attack', 'hero_attack', HERO_ATTACK_FRAME_COUNT, 0, HERO_ATTACK_FRAME_RATE],
    ['kneel', 'hero_kneel', HERO_KNEEL_FRAME_COUNT, 0, HERO_KNEEL_FRAME_RATE],
    ['death', 'hero_death', HERO_DEATH_FRAME_COUNT, 0, HERO_DEATH_FRAME_RATE],
  ];

  for (const direction of DIRECTIONS) {
    for (const [state, texture, frameCount, repeat, frameRate] of heroStates) {
      const definition = byKey.get(heroAnimationKey(state, direction));
      assert.ok(definition, `${state} ${direction}`);
      assert.equal(definition.texture, texture);
      assert.equal(definition.end - definition.start + 1, frameCount);
      assert.equal(definition.repeat, repeat, `${state}: repetição`);
      if (frameRate === null) {
        assert.ok(definition.frameRate > 0, `${state}: frameRate`);
      } else {
        assert.equal(definition.frameRate, frameRate, `${state}: frameRate`);
      }
      assert.ok(manifestKeys.has(definition.texture));
    }
  }

  // Linhas diferentes não compartilham quadros.
  const starts = DIRECTIONS.map((d) => byKey.get(heroAnimationKey('walk', d)).start);
  assert.deepEqual(starts, [0, HERO_WALK_FRAME_COUNT, 2 * HERO_WALK_FRAME_COUNT, 3 * HERO_WALK_FRAME_COUNT]);
  const attackStarts = DIRECTIONS.map((d) => byKey.get(heroAnimationKey('attack', d)).start);
  assert.deepEqual(attackStarts, [
    0,
    HERO_ATTACK_FRAME_COUNT,
    2 * HERO_ATTACK_FRAME_COUNT,
    3 * HERO_ATTACK_FRAME_COUNT,
  ]);
  for (const [state, , frameCount] of heroStates) {
    const stateStarts = DIRECTIONS.map((d) => byKey.get(heroAnimationKey(state, d)).start);
    assert.deepEqual(
      stateStarts,
      [0, frameCount, 2 * frameCount, 3 * frameCount],
      `${state}: início de cada linha`,
    );
  }
});

test('spritesheets do herói seguem o padrão 64x80, quatro direções e mesma linha de pés', () => {
  const expectedColumns = {
    hero_idle: 4,
    hero_walk: 6,
    hero_attack: 4,
    hero_kneel: 6,
    hero_death: 6,
  };
  const baselines = new Set();
  let frameCount = 0;

  for (const [key, columns] of Object.entries(expectedColumns)) {
    const asset = ASSET_MANIFEST.find((item) => item.key === key);
    assert.ok(asset && asset.type === 'spritesheet', `spritesheet ausente: ${key}`);
    assert.equal(asset.frameWidth, 64);
    assert.equal(asset.frameHeight, 80);

    const image = decodeRgbaPng(asset.url);
    assert.equal(image.width, columns * 64, `${key}: largura (colunas)`);
    assert.equal(image.height, 4 * 80, `${key}: altura (quatro direções)`);

    for (let row = 0; row < 4; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const bounds = frameBounds(image, column, row);
        assert.ok(bounds, `${key}: quadro ${column} da linha ${row} está vazio`);
        assert.ok(bounds.top >= 0 && bounds.bottom < 80, `${key}: quadro fora do limite`);
        baselines.add(bounds.bottom);
        frameCount += 1;
      }
    }
  }

  assert.equal(frameCount, 4 * (4 + 6 + 4 + 6 + 6));
  assert.equal(baselines.size, 1, `linhas de pés divergentes: ${[...baselines].join(', ')}`);
  assert.equal([...baselines][0], 73, 'linha de pés deve ficar em y=73 (origem vertical 74/80)');
});

test('hero_death é o caminho inverso de hero_kneel (em pé → caído)', () => {
  const byKey = new Map(ASSET_MANIFEST.map((asset) => [asset.key, asset]));
  const kneel = decodeRgbaPng(byKey.get('hero_kneel').url);
  const death = decodeRgbaPng(byKey.get('hero_death').url);

  for (let row = 0; row < 4; row += 1) {
    for (let column = 0; column < 6; column += 1) {
      const mirrorColumn = 5 - column;
      const kneelOffset = (row * 80 * kneel.stride) + mirrorColumn * 64 * 4;
      const deathOffset = (row * 80 * death.stride) + column * 64 * 4;
      for (let y = 0; y < 80; y += 1) {
        const a = kneel.pixels.subarray(kneelOffset + y * kneel.stride, kneelOffset + y * kneel.stride + 64 * 4);
        const b = death.pixels.subarray(deathOffset + y * death.stride, deathOffset + y * death.stride + 64 * 4);
        assert.ok(a.equals(b), `linha ${row}, quadro ${column} deveria espelhar a coluna ${mirrorColumn}`);
      }
    }
  }
});

test('animações dos inimigos cobrem idle, walk, attack e death nas quatro direções', () => {
  const byKey = new Map(buildAnimationDefinitions().map((definition) => [definition.key, definition]));
  const manifestKeys = new Set(ASSET_MANIFEST.map((asset) => asset.key));
  const expectedRepeat = { idle: -1, walk: -1, attack: 0, death: 0 };

  for (const enemyConfig of Object.values(ENEMY_TYPES)) {
    for (const [row, direction] of DIRECTIONS.entries()) {
      for (const state of ENEMY_ANIMATION_STATES) {
        const frameCount = enemyConfig.frames[state];
        const definition = byKey.get(enemyAnimationKey(enemyConfig.id, state, direction));
        assert.ok(definition, `${enemyConfig.id}: ${state} ${direction}`);
        assert.equal(definition.texture, enemyTextureKey(enemyConfig.id, state));
        assert.equal(definition.start, row * frameCount);
        assert.equal(definition.end - definition.start + 1, frameCount);
        assert.equal(definition.repeat, expectedRepeat[state]);
        assert.equal(definition.frameRate, enemyConfig.animations[`${state}FrameRate`]);
        assert.ok(manifestKeys.has(definition.texture));
      }
    }
  }
});

test('animações do esqueleto mantêm os nomes e faixas históricas', () => {
  const byKey = new Map(buildAnimationDefinitions().map((definition) => [definition.key, definition]));
  const states = [
    ['idle', SKELETON_IDLE_FRAME_COUNT, -1],
    ['walk', SKELETON_WALK_FRAME_COUNT, -1],
    ['attack', SKELETON_ATTACK_FRAME_COUNT, 0],
    ['death', SKELETON_DEATH_FRAME_COUNT, 0],
  ];
  for (const direction of DIRECTIONS) {
    for (const [state, frameCount, repeat] of states) {
      const definition = byKey.get(skeletonAnimationKey(state, direction));
      assert.ok(definition, `${state} ${direction}`);
      assert.equal(definition.key, enemyAnimationKey('skeleton', state, direction));
      assert.equal(definition.texture, `skeleton_${state}`);
      assert.equal(definition.end - definition.start + 1, frameCount);
      assert.equal(definition.repeat, repeat);
    }
  }
});

test('tocha mantém a animação de chama e todas as animações usam texturas do manifesto', () => {
  const definitions = buildAnimationDefinitions();
  const byKey = new Map(definitions.map((definition) => [definition.key, definition]));
  const manifestKeys = new Set(ASSET_MANIFEST.map((asset) => asset.key));

  const torch = byKey.get('torch_flame_burn');
  assert.ok(torch);
  assert.deepEqual([torch.start, torch.end], [0, 3]);
  assert.equal(torch.texture, 'fx_torch_flame');

  for (const [key, texture] of [
    ['decal_cave_water_flow', 'decal_cave_water'],
    ['prop_lantern_burn', 'prop_lantern'],
  ]) {
    const animatedProp = byKey.get(key);
    assert.ok(animatedProp, `animação ausente: ${key}`);
    assert.equal(animatedProp.texture, texture);
    assert.deepEqual([animatedProp.start, animatedProp.end], [0, 3]);
    assert.equal(animatedProp.frameRate, 8);
    assert.equal(animatedProp.repeat, -1);
  }

  const keys = definitions.map((definition) => definition.key);
  assert.equal(new Set(keys).size, keys.length, 'chaves de animação únicas');
  for (const definition of definitions) {
    assert.ok(manifestKeys.has(definition.texture), `textura fora do manifesto: ${definition.texture}`);
    assert.ok(definition.start <= definition.end);
  }
});
