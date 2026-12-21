import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CAMERA_CONFIG,
  clampZoom,
  computeDefaultZoom,
} from '../js/config/cameraConfig.js';

test('zoom inicial respeita os limites e acompanha o tamanho da tela', () => {
  assert.equal(computeDefaultZoom(960, 540), 1);
  assert.equal(computeDefaultZoom(1920, 1080), 2);
  assert.equal(computeDefaultZoom(800, 600), CAMERA_CONFIG.minZoom);
  assert.equal(computeDefaultZoom(10000, 10000), CAMERA_CONFIG.maxZoom);
  assert.ok(computeDefaultZoom(1280, 720) > 1);
  assert.ok(computeDefaultZoom(1600, 900) > computeDefaultZoom(1280, 720));
  assert.equal(clampZoom(0.2), CAMERA_CONFIG.minZoom);
  assert.equal(clampZoom(99), CAMERA_CONFIG.maxZoom);
  assert.equal(clampZoom(1.5), 1.5);
  assert.ok(Number.isFinite(computeDefaultZoom(0, 0)));
});
