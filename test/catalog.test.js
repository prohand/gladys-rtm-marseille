import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeLine, matchStops, normalizeName, resolveWatches } from '../src/catalog.js';
import { checkStopsMessage } from '../src/i18n.js';
import { mockRtm } from './fixtures.js';

test('normalizeName ignores case, accents and punctuation', () => {
  assert.equal(normalizeName('  La Fourragère '), 'la fourragere');
  assert.equal(normalizeName('Vieux-Port'), normalizeName('vieux port'));
});

test('matchStops prefers the exact name over the names containing it', () => {
  const stops = [{ name: 'Castellane' }, { name: 'Castellane Prado' }, { name: 'Baille' }];
  assert.deepEqual(matchStops(stops, 'castellane'), [{ name: 'Castellane' }]);
  assert.deepEqual(matchStops(stops, 'prado'), [{ name: 'Castellane Prado' }]);
  assert.deepEqual(matchStops(stops, '  '), []);
});

test('resolveWatches gives one watch per direction serving the stop', async (t) => {
  mockRtm(t);
  const { watches, problems } = await resolveWatches([{ line: 'M1', stop: 'vieux port' }]);
  assert.deepEqual(problems, []);
  assert.deepEqual(
    watches.map((w) => [w.lineCode, w.stopName, w.direction, w.destination, w.stopRef]),
    [
      ['M1', 'Vieux-Port', '1', 'La Fourragère', 'RTM:PNT:00002285'],
      ['M1', 'Vieux-Port', '2', 'La Rose', 'RTM:PNT:00002285'],
    ],
  );
  assert.equal(watches[0].mode, 'metro');
  assert.equal(watches[0].lineRef, 'RTM:LNE:116');
});

test('resolveWatches leaves out the direction ending at the stop (no departure)', async (t) => {
  mockRtm(t);
  // B1 starts at Castellane towards Luminy, and ends there coming back.
  const { watches, problems } = await resolveWatches([{ line: 'b1', stop: 'Castellane' }]);
  assert.deepEqual(
    watches.map((w) => [w.stopRef, w.destination]),
    [['RTM:PNT:00003773', 'Campus de Luminy']],
  );
  assert.deepEqual(problems, []);
});

test('every problem has a message in the four languages', () => {
  const entry = { line: 'M1', stop: 'La Fourragère' };
  const reasons = ['missing_stop', 'unknown_line', 'unknown_stop', 'terminus_only'];
  const message = checkStopsMessage(
    [],
    reasons.map((reason) => ({ entry, reason })),
  );
  assert.deepEqual(Object.keys(message), ['en', 'fr', 'de', 'es']);
  assert.match(message.en, /terminus of line M1/);
  assert.match(message.es, /terminal de la línea M1/);
});

test('resolveWatches reports the entries RTM does not know, keeps the others', async (t) => {
  mockRtm(t);
  const { watches, problems } = await resolveWatches([
    { line: 'M9', stop: 'Vieux-Port' },
    { line: 'M1', stop: 'Gare du Nord' },
    { line: 'T2', stop: '' },
    { line: 'T2', stop: 'Arenc' },
  ]);
  assert.deepEqual(
    problems.map((p) => p.reason),
    ['unknown_line', 'unknown_stop', 'missing_stop'],
  );
  assert.equal(watches.length, 1, 'Arenc Le Silo, towards La Blancarde only');
});

test('resolveWatches throws when RTM does not answer', async (t) => {
  const rtm = mockRtm(t);
  rtm.down = true;
  await assert.rejects(resolveWatches([{ line: 'M1', stop: 'Vieux-Port' }]), /ENOTFOUND/);
});

test('describeLine lists the stops of each direction', async (t) => {
  mockRtm(t);
  const description = await describeLine('m1');
  assert.equal(description.line.code, 'M1');
  assert.deepEqual(
    description.directions.map((d) => d.destination),
    ['La Fourragère', 'La Rose'],
  );
  assert.equal(description.directions[0].stops[0], 'La Rose');
  assert.equal(await describeLine('Z9'), null);
});
