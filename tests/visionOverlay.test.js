import test from 'node:test';
import assert from 'node:assert/strict';

import { HERO_FIELD_OF_VIEW } from '../js/config/sceneConfig.js';
import { HALF_TILE_HEIGHT, HALF_TILE_WIDTH } from '../js/config/gridConfig.js';
import { computeVisionOverlayLayout } from '../js/systems/visionOverlay.js';

const STEP_PX = Math.hypot(HALF_TILE_WIDTH, HALF_TILE_HEIGHT);

test('configuração do campo de visão mantém raios crescentes e opacidades válidas', () => {
  assert.equal(HERO_FIELD_OF_VIEW.worldPixelsPerCell, STEP_PX);
  assert.ok(HERO_FIELD_OF_VIEW.innerRadiusCells > 0);
  assert.ok(HERO_FIELD_OF_VIEW.midRadiusCells > HERO_FIELD_OF_VIEW.innerRadiusCells);
  assert.ok(HERO_FIELD_OF_VIEW.outerRadiusCells > HERO_FIELD_OF_VIEW.midRadiusCells);
  assert.ok(HERO_FIELD_OF_VIEW.midOpacity >= 0 && HERO_FIELD_OF_VIEW.midOpacity <= 1);
  assert.ok(HERO_FIELD_OF_VIEW.maxOpacity >= HERO_FIELD_OF_VIEW.midOpacity);
  assert.ok(HERO_FIELD_OF_VIEW.maxOpacity <= 1);
});

test('layout converte posição do herói de mundo para tela conforme câmera e zoom', () => {
  const layout = computeVisionOverlayLayout({
    heroWorldX: 120,
    heroWorldY: 80,
    viewX: 20,
    viewY: 10,
    zoom: 2,
  });
  assert.equal(layout.screenX, 200);
  assert.equal(
    layout.screenY,
    (80 + HERO_FIELD_OF_VIEW.focusOffsetY - 10) * 2,
  );
});

test('raios escalam com zoom e com a distância isométrica de um passo', () => {
  const zoom = 1.5;
  const layout = computeVisionOverlayLayout({
    heroWorldX: 0,
    heroWorldY: 0,
    viewX: 0,
    viewY: 0,
    zoom,
  });
  assert.equal(layout.innerRadiusPx, HERO_FIELD_OF_VIEW.innerRadiusCells * STEP_PX * zoom);
  assert.equal(layout.midRadiusPx, HERO_FIELD_OF_VIEW.midRadiusCells * STEP_PX * zoom);
  assert.equal(layout.outerRadiusPx, HERO_FIELD_OF_VIEW.outerRadiusCells * STEP_PX * zoom);
  assert.equal(layout.midOpacity, HERO_FIELD_OF_VIEW.midOpacity);
  assert.equal(layout.maxOpacity, HERO_FIELD_OF_VIEW.maxOpacity);
});

test('valores inválidos caem em padrões seguros sem gerar NaN', () => {
  const layout = computeVisionOverlayLayout({
    heroWorldX: Number.NaN,
    heroWorldY: Number.POSITIVE_INFINITY,
    viewX: 'x',
    viewY: undefined,
    zoom: 0,
  });
  assert.equal(layout.screenX, 0);
  assert.equal(layout.screenY, HERO_FIELD_OF_VIEW.focusOffsetY);
  assert.ok(Number.isFinite(layout.innerRadiusPx));
  assert.ok(Number.isFinite(layout.outerRadiusPx));
  assert.equal(layout.innerRadiusPx, HERO_FIELD_OF_VIEW.innerRadiusCells * STEP_PX);
});

test('respeita configuração personalizada e limita raios/opacidades', () => {
  const layout = computeVisionOverlayLayout({
    heroWorldX: 10,
    heroWorldY: 20,
    viewX: 0,
    viewY: 0,
    zoom: 1,
    config: {
      innerRadiusCells: -2,
      midRadiusCells: 1,
      outerRadiusCells: 2,
      midOpacity: 2,
      maxOpacity: -1,
      focusOffsetY: 5,
      worldPixelsPerCell: 10,
    },
  });
  assert.equal(layout.innerRadiusPx, 0);
  assert.equal(layout.midRadiusPx, 10);
  assert.equal(layout.outerRadiusPx, 20);
  assert.equal(layout.midOpacity, 1);
  assert.equal(layout.maxOpacity, 0);
  assert.equal(layout.screenY, 25);
});

test('câmera deslocada e zoom preservam a proporção entre mundo e tela', () => {
  const heroWorldX = -96;
  const heroWorldY = 144;
  const a = computeVisionOverlayLayout({
    heroWorldX,
    heroWorldY,
    viewX: -160,
    viewY: 40,
    zoom: 1,
  });
  const b = computeVisionOverlayLayout({
    heroWorldX,
    heroWorldY,
    viewX: -60,
    viewY: 90,
    zoom: 2,
  });
  assert.equal(a.screenX, (heroWorldX + 160) * 1);
  assert.equal(b.screenX, (heroWorldX + 60) * 2);
  assert.equal(b.outerRadiusPx, a.outerRadiusPx * 2);

  // Deslocar a câmera em (dx, dy) move o herói na tela por (-dx, -dy) * zoom.
  const panDx = 100;
  const panDy = 50;
  const panned = computeVisionOverlayLayout({
    heroWorldX,
    heroWorldY,
    viewX: -160 + panDx,
    viewY: 40 + panDy,
    zoom: 1,
  });
  assert.equal(panned.screenX, a.screenX - panDx);
  assert.equal(panned.screenY, a.screenY - panDy);

  // Inverso da câmera (tela → mundo) recupera o ponto do mundo do herói.
  const screenToWorld = (layout, viewX, viewY, zoom) => ({
    x: layout.screenX / zoom + viewX,
    y: layout.screenY / zoom + viewY - HERO_FIELD_OF_VIEW.focusOffsetY,
  });
  assert.deepEqual(screenToWorld(b, -60, 90, 2), { x: heroWorldX, y: heroWorldY });
  assert.deepEqual(screenToWorld(panned, -60, 90, 1), { x: heroWorldX, y: heroWorldY });
});
