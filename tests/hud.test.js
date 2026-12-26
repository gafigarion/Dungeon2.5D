import test from 'node:test';
import assert from 'node:assert/strict';

import {
  describeWaitButton,
  formatCell,
  formatDirection,
  formatItemBonuses,
  formatItemSummary,
} from '../js/ui/hud.js';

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

test('formatItemBonuses e formatItemSummary exibem atributos em português', () => {
  assert.equal(formatItemBonuses({ atk: 0, def: 0, eva: 0 }), 'Sem bônus');
  assert.equal(formatItemBonuses(null), 'Sem bônus');
  assert.equal(
    formatItemBonuses({ atk: 1, def: 2, eva: -1 }),
    'ATK +1 · DEF +2 · EVA −1%',
  );
  assert.equal(formatItemBonuses({ eva: 3 }), 'EVA +3%');
  assert.equal(formatItemBonuses({ def: Number.NaN }), 'Sem bônus');
  assert.equal(
    formatItemSummary({ name: 'Peitoral', bonuses: { atk: 0, def: 5, eva: -4 } }),
    'Peitoral — DEF +5 · EVA −4%',
  );
  assert.equal(formatItemSummary('Poção'), 'Poção');
  assert.equal(formatItemSummary(null), 'Item');
});

test('describeWaitButton cobre fase do herói, turno dos inimigos, espera agendada e bloqueios', () => {
  assert.deepEqual(describeWaitButton(), {
    state: 'hero',
    pending: false,
    tag: '1 turno',
    title: 'Esperar um turno (inimigos se movem, sem ataques)',
  });

  assert.deepEqual(describeWaitButton({ phase: 'enemies' }), {
    state: 'enemies',
    pending: false,
    tag: 'inimigos',
    title: 'Turno dos inimigos — clique para agendar uma espera',
  });

  const pending = describeWaitButton({ phase: 'enemies', pending: true });
  assert.equal(pending.state, 'enemies');
  assert.equal(pending.pending, true);
  assert.equal(pending.tag, 'agendada');
  assert.match(pending.title, /Espera agendada/);

  const pendingHero = describeWaitButton({ phase: 'hero', pending: true });
  assert.equal(pendingHero.state, 'hero');
  assert.equal(pendingHero.pending, true);
  assert.equal(pendingHero.tag, 'agendada');

  for (const state of [
    describeWaitButton({ phase: 'hero', disabled: true, pending: true }),
    describeWaitButton({ phase: 'enemies', disabled: true }),
  ]) {
    assert.equal(state.state, 'disabled');
    assert.equal(state.pending, false);
    assert.equal(state.tag, '—');
    assert.match(state.title, /indisponível/);
  }
});
