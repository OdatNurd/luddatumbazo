import test from 'node:test';
import assert from 'node:assert/strict';

import {
  formatBytes,
  formatEta,
  formatRate,
  uploadProgress
} from '../../client/src/lib/uploadProgress.js';


/******************************************************************************/


test('progress reports percent, speed and time left for a measured body', () => {
  const state = uploadProgress({ loaded: 500, total: 1000, elapsedMs: 1000 });

  assert.equal(state.loaded, 500);
  assert.equal(state.total, 1000);
  assert.equal(state.percent, 50);
  assert.equal(state.speed, 500);
  assert.equal(state.remaining, 500);
  assert.equal(state.eta, 1);
});


test('progress handles an unknown total and the completed send', () => {
  const unknown = uploadProgress({ loaded: 300, total: null, elapsedMs: 1000 });
  assert.equal(unknown.total, null);
  assert.equal(unknown.percent, 0);
  assert.equal(unknown.remaining, null);
  assert.equal(unknown.eta, null);

  const complete = uploadProgress({ loaded: 1000, total: 1000, elapsedMs: 2000 });
  assert.equal(complete.percent, 100);
  assert.equal(complete.remaining, 0);
  assert.equal(complete.eta, 0);
});


test('progress clamps extra bytes and ignores missing measurements', () => {
  const over = uploadProgress({ loaded: 1200, total: 1000, elapsedMs: 1000 });
  assert.equal(over.percent, 100);
  assert.equal(over.remaining, 0);

  const empty = uploadProgress({ loaded: 0, total: 1000, elapsedMs: 0 });
  assert.equal(empty.percent, 0);
  assert.equal(empty.speed, 0);
  assert.equal(empty.eta, null);
});


test('byte counts and transfer rates use readable units', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(1024), '1 KB');
  assert.equal(formatBytes(1536), '1.5 KB');
  assert.equal(formatBytes(10240), '10 KB');
  assert.equal(formatBytes(1048576), '1 MB');
  assert.equal(formatBytes(1048575), '1 MB');
  assert.equal(formatBytes(1024 * 1024 * 1024 - 1), '1 GB');
  assert.equal(formatBytes(-1), '');
  assert.equal(formatBytes(undefined), '');

  assert.equal(formatRate(0), '');
  assert.equal(formatRate(1536), '1.5 KB/s');
});


test('time-left text switches from seconds to minutes and hours', () => {
  assert.equal(formatEta(null), '');
  assert.equal(formatEta(0), 'Finishing upload…');
  assert.equal(formatEta(0.4), 'Less than 1 second left');
  assert.equal(formatEta(1.2), 'About 2 seconds left');
  assert.equal(formatEta(12.2), 'About 13 seconds left');
  assert.equal(formatEta(61.2), 'About 1 min 2 sec left');
  assert.equal(formatEta(120), 'About 2 minutes left');
  assert.equal(formatEta(3600), 'About 1 hour left');
  assert.equal(formatEta(3660), 'About 1 hr 1 min left');
});


/******************************************************************************/
