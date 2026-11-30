import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  fetchAlerts,
  fetchDepartures,
  fetchLines,
  parseDepartures,
  stripHtml,
} from '../src/rtm.js';
import { SAMPLE_ALERT, instant, mockRtm } from './fixtures.js';

const answer = (dateReturn, hours) => ({
  dateReturn,
  data: {
    temps_reel: hours.map((hour, index) => ({
      DepartureTime: { Hour: hour, Monitored: index === 0 },
      ReelHour: true,
      PublishedLineName: 'M1',
      DestinationName: 'La Fourragère',
    })),
  },
});

test('parseDepartures turns the local hours into sorted instants', () => {
  const departures = parseDepartures(answer('2026-11-30T12:22:44+01:00', ['12:27:10', '12:24:10']));
  assert.deepEqual(
    departures.map((d) => d.at),
    [instant('2026-11-30T12:24:10+01:00'), instant('2026-11-30T12:27:10+01:00')],
  );
  assert.equal(departures[0].time, '12:24');
  assert.equal(departures[0].destination, 'La Fourragère');
  assert.equal(departures[0].line, 'M1');
  assert.equal(departures[0].realTime, false, 'the 12:27 one is the monitored one');
  assert.equal(departures[1].realTime, true);
});

test('parseDepartures puts a departure after midnight on the next day', () => {
  const [departure] = parseDepartures(answer('2026-11-30T23:58:00+01:00', ['00:05:00']));
  assert.equal(departure.at, instant('2026-12-01T00:05:00+01:00'));
});

test('parseDepartures drops the vehicles already gone, keeps the one at the stop', () => {
  const departures = parseDepartures(
    answer('2026-11-30T12:22:44+01:00', ['12:20:00', '12:22:10', '12:25:00']),
  );
  assert.deepEqual(
    departures.map((d) => d.time),
    ['12:22', '12:25'],
  );
});

test('parseDepartures accepts a short hour and survives an empty answer', () => {
  const [departure] = parseDepartures(answer('2026-07-01T08:00:00+02:00', ['8:05']));
  assert.equal(departure.at, instant('2026-07-01T08:05:00+02:00'));
  assert.equal(departure.time, '08:05');
  assert.deepEqual(parseDepartures({ data: { temps_reel: [] } }), []);
  assert.deepEqual(parseDepartures(undefined), []);
  assert.deepEqual(parseDepartures(answer('2026-07-01T08:00:00+02:00', ['soon'])), []);
});

test('fetchDepartures asks RTM for one line, direction and stop', async (t) => {
  const rtm = mockRtm(t);
  t.mock.timers.enable({ apis: ['Date'], now: instant(rtm.now) });
  rtm.departures['116-1-00002285'] = ['12:24:10'];
  const departures = await fetchDepartures({
    lineRef: 'RTM:LNE:116',
    direction: '1',
    stopRef: 'RTM:PNT:00002285',
  });
  assert.equal(departures.length, 1);
  assert.match(rtm.calls.at(-1), /getReelTime\?lineRef=RTM%3ALNE%3A116&direction=1&pointRef=/);
});

test('the catalog is read once, then served from the cache', async (t) => {
  const rtm = mockRtm(t);
  const lines = await fetchLines();
  assert.deepEqual(
    lines.map((line) => `${line.mode}:${line.code}`),
    ['metro:M1', 'tram:T2', 'bus:B1'],
  );
  const calls = rtm.calls.length;
  await fetchLines();
  assert.equal(rtm.calls.length, calls, 'no new request');
});

test('an HTTP error of RTM is thrown', async (t) => {
  mockRtm(t);
  globalThis.fetch.mock.mockImplementation(async () => ({ ok: false, status: 502 }));
  await assert.rejects(fetchAlerts(), /RTM API HTTP 502/);
});

test('fetchAlerts keeps the title, the period, the lines and a plain text', async (t) => {
  const rtm = mockRtm(t);
  rtm.alerts = [SAMPLE_ALERT];
  const [alert] = await fetchAlerts();
  assert.equal(alert.id, SAMPLE_ALERT.ItemIdentifier);
  assert.equal(alert.title, SAMPLE_ALERT.MessageA);
  assert.equal(alert.period, SAMPLE_ALERT.MessageC);
  assert.equal(alert.category, 'Perturbation');
  assert.deepEqual(alert.lines, ['B1']);
  assert.equal(alert.text, 'Les arrêts Prado Dupré ne sont pas desservis.\nMerci.');
});

test('stripHtml removes the tags and decodes the common entities', () => {
  assert.equal(stripHtml('<p>A &amp; B<br/>C&nbsp;D</p>'), 'A & B\nC D');
  assert.equal(stripHtml(undefined), '');
});
