import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildExpansionOptions,
  isExpansionPickable,
  pickableExpansionIds
} from '../../client/src/lib/sessionExpansions.js';


/******************************************************************************/


const games = [
  { id: 13, bggId: 342942, name: 'Ark Nova', owned: true },
  { id: 232, bggId: 368966, name: 'Ark Nova: Marine Worlds', owned: true },
  { id: 285, bggId: 368158, name: 'Ark Nova: Zoo Map Pack 1', owned: false },
  { id: 314, bggId: 391163, name: 'Forest Shuffle', owned: true },
  { id: 315, bggId: 412576, name: 'Forest Shuffle: Alpine', owned: true }
];


/******************************************************************************/


test('local expansion records resolve to games with their owned flag', () => {
  const options = buildExpansionOptions([
    { id: 232, bggId: 368966, name: 'Ark Nova: Marine Worlds' },
    { id: 285, bggId: 368158, name: 'Ark Nova: Zoo Map Pack 1' }
  ], games, { excludeId: 13 });

  assert.deepEqual(options, [
    { id: '232', name: 'Ark Nova: Marine Worlds', owned: true },
    { id: '285', name: 'Ark Nova: Zoo Map Pack 1', owned: false }
  ]);
});


test('BGG-only expansion records keep a null id and are not pickable', () => {
  const options = buildExpansionOptions([
    { id: null, bggId: 426338, name: 'Forest Shuffle: Cardinal Promo' }
  ], games, { excludeId: 314 });

  assert.deepEqual(options, [
    { id: null, name: 'Forest Shuffle: Cardinal Promo', owned: false }
  ]);
  assert.equal(isExpansionPickable(options[0]), false);
  assert.deepEqual(pickableExpansionIds(options), []);
});


test('a BGG-only record matching a local game resolves to that game', () => {
  const options = buildExpansionOptions([
    { id: null, bggId: 412576, name: 'Forest Shuffle: Alpine' }
  ], games, { excludeId: 314 });

  assert.deepEqual(options, [
    { id: '315', name: 'Forest Shuffle: Alpine', owned: true }
  ]);
  assert.equal(isExpansionPickable(options[0]), true);
});


test('the main game is left out and duplicate records are merged', () => {
  const options = buildExpansionOptions([
    { id: 13, bggId: 342942, name: 'Ark Nova' },
    { id: 232, bggId: 368966, name: 'Ark Nova: Marine Worlds' },
    { id: null, bggId: 368966, name: 'Marine Worlds' },
    { id: null, bggId: 426338, name: 'Promo Card' },
    { id: null, bggId: 426338, name: 'Promo Card' }
  ], games, { excludeId: 13 });

  assert.deepEqual(options, [
    { id: '232', name: 'Ark Nova: Marine Worlds', owned: true },
    { id: null, name: 'Promo Card', owned: false }
  ]);
});


test('saved selections stay visible even when the records omit them', () => {
  const options = buildExpansionOptions([
    { id: 232, bggId: 368966, name: 'Ark Nova: Marine Worlds' }
  ], games, { excludeId: 13, selected: ['232', '285'] });

  assert.deepEqual(options, [
    { id: '232', name: 'Ark Nova: Marine Worlds', owned: true },
    { id: '285', name: 'Ark Nova: Zoo Map Pack 1', owned: false }
  ]);
});


test('missing records and selected lists produce an empty option list', () => {
  assert.deepEqual(buildExpansionOptions(undefined, games, { excludeId: 13 }), []);
  assert.deepEqual(buildExpansionOptions([], games), []);
});


test('pickable ids are strings and leave out unavailable options', () => {
  const options = [
    { id: '232', name: 'Ark Nova: Marine Worlds', owned: true },
    { id: null, name: 'Promo Card', owned: false }
  ];

  assert.deepEqual(pickableExpansionIds(options), ['232']);
});


/******************************************************************************/
