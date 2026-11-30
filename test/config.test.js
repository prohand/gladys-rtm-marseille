import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CONFIG,
  normalizeConfig,
  parseStopEntries,
  watchedLineCodes,
} from '../src/config.js';

test('normalizeConfig returns the defaults when called with no argument', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
});

test('normalizeConfig coerces numeric strings coming from a form', () => {
  const config = normalizeConfig({ alert_minutes: '8', poll_frequency: '120' });
  assert.equal(config.alert_minutes, 8);
  assert.equal(config.poll_frequency, 120);
});

test('normalizeConfig keeps the numbers in their range, defaults the junk', () => {
  const config = normalizeConfig({ alert_minutes: 500, poll_frequency: 5 });
  assert.equal(config.alert_minutes, 60);
  assert.equal(config.poll_frequency, 30);
  const junk = normalizeConfig({ alert_minutes: 'soon', stops: 42 });
  assert.equal(junk.alert_minutes, DEFAULT_CONFIG.alert_minutes);
  assert.equal(junk.stops, '');
});

test('parseStopEntries reads line:stop pairs, whatever the separators', () => {
  assert.deepEqual(
    parseStopEntries('M1:Vieux-Port, t2 Arenc;B1 : Castellane\n82:Rond-Point du Prado'),
    [
      { line: 'M1', stop: 'Vieux-Port' },
      { line: 'T2', stop: 'Arenc' },
      { line: 'B1', stop: 'Castellane' },
      { line: '82', stop: 'Rond-Point du Prado' },
    ],
  );
});

test('parseStopEntries keeps an entry without stop, drops blanks and duplicates', () => {
  assert.deepEqual(parseStopEntries(' M1 ,, m1:vieux-port, M1:Vieux-Port '), [
    { line: 'M1', stop: '' },
    { line: 'M1', stop: 'vieux-port' },
  ]);
  assert.deepEqual(parseStopEntries(''), []);
  assert.deepEqual(parseStopEntries(undefined), []);
});

test('watchedLineCodes lists each watched line once', () => {
  assert.deepEqual(
    watchedLineCodes(normalizeConfig({ stops: 'M1:Vieux-Port, m1:Castellane, T2:Arenc' })),
    ['M1', 'T2'],
  );
});
