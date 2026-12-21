import test from 'node:test';
import assert from 'node:assert/strict';

import { formatCell, formatDirection } from '../js/ui/hud.js';

test('formatCell exibe coordenadas em base 1', () => {
  assert.equal(formatCell({ x: 0, y: 0 }), '(1, 1)');
  assert.equal(formatCell({ x: 4, y: 15 }), '(5, 16)');
  assert.equal(formatCell({ x: 24, y: 18 }), '(25, 19)');
});

test('formatDirection traduz as direções e trata valores desconhecidos', () => {
  assert.equal(formatDirection('se'), 'Sudeste');
  assert.equal(formatDirection('sw'), 'Sudoeste');
  assert.equal(formatDirection('ne'), 'Nordeste');
  assert.equal(formatDirection('nw'), 'Noroeste');
  assert.equal(formatDirection('x'), '—');
});
