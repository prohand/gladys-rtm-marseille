import { test } from 'node:test';
import assert from 'node:assert/strict';
import { platformIdOf, startApp } from './fixtures.js';
import { FEATURE } from '../src/devices/stop.js';

const M1_TO_LA_ROSE = '116-2-00002285';

function stopDevice(gladys, platformId = M1_TO_LA_ROSE) {
  return gladys.fake.devices.find((device) => platformIdOf(device.external_id) === platformId);
}

test('get_next_departures reads the stop now and returns the declared outputs', async (t) => {
  const { gladys, rtm } = await startApp(t);
  rtm.departures[M1_TO_LA_ROSE] = ['12:26:00', '12:31:30'];
  const device = stopDevice(gladys);
  const ack = await gladys.fake.sceneAction('get_next_departures', { device: device.external_id });
  assert.equal(ack.success, true);
  assert.deepEqual(ack.data.outputs, {
    found: true,
    line: 'M1',
    stop: 'Vieux-Port',
    destination: 'La Fourragère', // what the vehicle displays (fixture)
    next_minutes: 3,
    next_time: '12:26',
    following_minutes: 8,
    following_time: '12:31',
  });
  // The read also refreshes the device.
  assert.equal(gladys.fake.lastState(`${device.external_id}:${FEATURE.NEXT}`), 3);
  // A received action never fires a trigger: a scene bound to it would loop.
  assert.equal(gladys.fake.sceneEvents.length, 0);
});

test('get_next_departures says found: false when nothing is announced', async (t) => {
  const { gladys } = await startApp(t);
  const device = stopDevice(gladys);
  const ack = await gladys.fake.sceneAction('get_next_departures', { device: device.external_id });
  assert.deepEqual(ack.data.outputs, {
    found: false,
    line: 'M1',
    stop: 'Vieux-Port',
    destination: 'La Rose',
  });
});

test('get_next_departures fails the action (only) for an unknown device', async (t) => {
  const { gladys } = await startApp(t);
  const ack = await gladys.fake.sceneAction('get_next_departures', { device: 'ext:nope:x' });
  assert.equal(ack.success, false);
  assert.match(ack.error, /Not a stop of this integration/);
});

test('get_next_departures fails when RTM does not answer', async (t) => {
  const { gladys, rtm } = await startApp(t);
  rtm.down = true;
  const ack = await gladys.fake.sceneAction('get_next_departures', {
    device: stopDevice(gladys).external_id,
  });
  assert.equal(ack.success, false);
});
