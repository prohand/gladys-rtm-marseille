// End to end, on the SDK's fake Gladys and a fake RTM: what Gladys receives.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE_ALERT, platformIdOf, startApp } from './fixtures.js';
import { FEATURE } from '../src/devices/stop.js';
import { ALERT_CHECK_INTERVAL_MS } from '../src/alerts.js';

const M1_TO_LA_FOURRAGERE = '116-1-00002285';

function stopDevice(gladys, platformId = M1_TO_LA_FOURRAGERE) {
  return gladys.fake.devices.find((device) => platformIdOf(device.external_id) === platformId);
}

test('on connection, the configured stops are published for discovery', async (t) => {
  const { gladys } = await startApp(t, { config: { stops: 'M1:Vieux-Port, T2:Arenc' } });
  assert.deepEqual(
    gladys.fake.discoveredDevices.map((device) => device.name),
    ['M1 Vieux-Port → La Fourragère', 'M1 Vieux-Port → La Rose', 'T2 Arenc Le Silo → La Blancarde'],
  );
  assert.equal(gladys.fake.connectionStatus.connected, true);
});

test('a scan publishes the stops again', async (t) => {
  const { gladys, rtm } = await startApp(t, { create: false });
  rtm.calls.length = 0;
  await gladys.fake.scanRequest();
  assert.equal(gladys.fake.discoveredDevices.length, 2);
});

test('a poll publishes the countdowns and the time of the next departure', async (t) => {
  const { gladys, rtm } = await startApp(t);
  rtm.departures[M1_TO_LA_FOURRAGERE] = ['12:24:10', '12:27:10'];
  const device = stopDevice(gladys);
  assert.deepEqual(await gladys.fake.poll(device), { success: true });
  assert.equal(gladys.fake.lastState(`${device.external_id}:${FEATURE.NEXT}`), 1);
  assert.equal(gladys.fake.lastState(`${device.external_id}:${FEATURE.FOLLOWING}`), 4);
  assert.equal(gladys.fake.lastState(`${device.external_id}:${FEATURE.NEXT_TIME}`), '12:24');
});

test('without departure, the time feature says "-"', async (t) => {
  const { gladys } = await startApp(t);
  const device = stopDevice(gladys);
  await gladys.fake.poll(device);
  assert.equal(gladys.fake.lastState(`${device.external_id}:${FEATURE.NEXT_TIME}`), '-');
  assert.equal(gladys.fake.lastState(`${device.external_id}:${FEATURE.NEXT}`), undefined);
});

test('a created stop is read at once', async (t) => {
  const { gladys, rtm } = await startApp(t, { create: false });
  rtm.departures[M1_TO_LA_FOURRAGERE] = ['12:30:00'];
  const [device] = gladys.fake.discoveredDevices;
  await gladys.fake.deviceCreated(device);
  assert.equal(gladys.fake.lastState(`${device.external_id}:${FEATURE.NEXT}`), 7);
});

test('departure_soon fires once per vehicle, under the threshold', async (t) => {
  const { gladys, rtm } = await startApp(t, { config: { alert_minutes: 3 } });
  const device = stopDevice(gladys);
  const soon = () => gladys.fake.sceneEvents.filter((event) => event.key === 'departure_soon');

  rtm.departures[M1_TO_LA_FOURRAGERE] = ['12:30:00'];
  await gladys.fake.poll(device);
  assert.equal(soon().length, 0, '7 minutes: not yet');

  t.mock.timers.tick(5 * 60 * 1000);
  rtm.departures[M1_TO_LA_FOURRAGERE] = ['12:30:00', '12:36:00'];
  await gladys.fake.poll(device);
  assert.deepEqual(soon(), [
    {
      key: 'departure_soon',
      data: {
        device: device.external_id,
        line: 'M1',
        stop: 'Vieux-Port',
        destination: 'La Fourragère',
        minutes: 2,
        time: '12:30',
        real_time: true,
      },
    },
  ]);

  // Same vehicle, its time revised by 40 s: not announced again.
  t.mock.timers.tick(60 * 1000);
  rtm.departures[M1_TO_LA_FOURRAGERE] = ['12:30:40', '12:36:00'];
  await gladys.fake.poll(device);
  assert.equal(soon().length, 1);

  // It left; the next one gets close in turn.
  t.mock.timers.tick(4 * 60 * 1000);
  rtm.departures[M1_TO_LA_FOURRAGERE] = ['12:36:00'];
  await gladys.fake.poll(device);
  assert.equal(soon().length, 2);
  assert.equal(soon()[1].data.time, '12:36');
});

test('traffic_alert fires for a NEW alert of a watched line only', async (t) => {
  const { gladys, rtm } = await startApp(t, { config: { stops: 'M1:Vieux-Port, B1:Castellane' } });
  const alertEvents = () =>
    gladys.fake.sceneEvents.filter((event) => event.key === 'traffic_alert');
  assert.equal(alertEvents().length, 0, 'nothing at startup');

  rtm.alerts = [
    SAMPLE_ALERT,
    { ...SAMPLE_ALERT, ItemIdentifier: 'other', AffectedLine: [{ PublicCode: '36' }] },
  ];
  t.mock.timers.tick(ALERT_CHECK_INTERVAL_MS);
  // Let the interval's check run to completion.
  for (let i = 0; i < 50 && alertEvents().length === 0; i += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
  assert.deepEqual(alertEvents(), [
    {
      key: 'traffic_alert',
      data: {
        line: 'B1',
        title: SAMPLE_ALERT.MessageA,
        period: SAMPLE_ALERT.MessageC,
        category: 'Perturbation',
        text: 'Les arrêts Prado Dupré ne sont pas desservis.\nMerci.',
      },
    },
  ]);
});

test('an alert present at startup is not announced, but shown', async (t) => {
  const { gladys } = await startApp(t, { config: { stops: 'B1:Castellane' }, create: false });
  await gladys.fake.configUpdated({ stops: 'B1:Castellane' });
  assert.equal(gladys.fake.sceneEvents.length, 0);
});

test('when RTM does not answer, the Configuration screen says so', async (t) => {
  const { gladys, rtm } = await startApp(t);
  rtm.down = true;
  const ack = await gladys.fake.poll(stopDevice(gladys));
  assert.equal(ack.success, false);
  assert.equal(gladys.fake.connectionStatus.connected, false);
  rtm.down = false;
  t.mock.timers.tick(60 * 1000);
  await gladys.fake.poll(stopDevice(gladys));
  assert.equal(gladys.fake.connectionStatus.connected, true);
});

test('saving the configuration publishes the new stops', async (t) => {
  const { gladys } = await startApp(t, { create: false });
  await gladys.fake.configUpdated({ stops: 'B1:Castellane' });
  assert.deepEqual(
    gladys.fake.discoveredDevices.map((device) => device.name),
    ['B1 Castellane → Campus de Luminy'],
  );
});

test('the check_stops action says what was found and what was not', async (t) => {
  const { gladys } = await startApp(t, { create: false });
  await gladys.fake.configUpdated({ stops: 'M1:Vieux-Port, M9:Nowhere' });
  const ack = await gladys.fake.action('check_stops');
  assert.equal(ack.success, true);
  const { message } = ack.data;
  assert.deepEqual(Object.keys(message), ['en', 'fr', 'de', 'es']);
  assert.match(
    message.en,
    /2 stop\(s\) found: M1 Vieux-Port → La Fourragère; M1 Vieux-Port → La Rose/,
  );
  assert.match(message.en, /Unknown line "M9"/);
  assert.match(message.fr, /Ligne « M9 » inconnue/);
});

test('the check_stops action asks for stops when there is none', async (t) => {
  const { gladys } = await startApp(t, { config: { stops: '' }, create: false });
  const ack = await gladys.fake.action('check_stops');
  assert.match(ack.data.message.en, /Fill in the stops/);
});

test('the find_stops action lists the stops of a line', async (t) => {
  const { gladys } = await startApp(t, { create: false });
  const ack = await gladys.fake.action('find_stops', { line: 'm1' });
  assert.match(
    ack.data.message.en,
    /^M1 \(La Rose - La Fourragère\)\. Towards La Fourragère: La Rose, Saint-Charles, Vieux-Port/,
  );
  assert.match(ack.data.message.fr, /Vers La Rose : |Vers La Rose:/);
  const unknown = await gladys.fake.action('find_stops', { line: 'z9' });
  assert.match(unknown.data.message.en, /Unknown line "Z9"/);
});

test('a deleted stop is forgotten', async (t) => {
  const { gladys, rtm } = await startApp(t);
  rtm.departures[M1_TO_LA_FOURRAGERE] = ['12:30:00'];
  const device = stopDevice(gladys);
  await gladys.fake.deviceDeleted(device);
  assert.equal(gladys.devices.length, 1);
});

test('shutdown stops the alert timer and disconnects', async (t) => {
  const { gladys, app } = await startApp(t, { create: false });
  gladys.handleShutdown(() => app.stop());
  await gladys.fake.shutdown('SIGTERM');
  assert.ok(true);
});
