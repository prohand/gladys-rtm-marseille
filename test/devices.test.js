import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { buildDiscoveredDevices, createPoller } from '../src/devices/index.js';
import {
  FEATURE,
  buildDevice,
  isStopDevice,
  platformIdOf,
  watchFromDevice,
  watchLabel,
} from '../src/devices/stop.js';
import { normalizeConfig } from '../src/config.js';

const gladys = createFakeGladys();

const WATCH = {
  lineRef: 'RTM:LNE:116',
  lineCode: 'M1',
  mode: 'metro',
  direction: '1',
  destination: 'La Fourragère',
  stopRef: 'RTM:PNT:00002285',
  stopName: 'Vieux-Port',
};
const OTHER_WAY = { ...WATCH, direction: '2', destination: 'La Rose' };

test('Gladys accepts the discovery payload', async () => {
  // The SDK fake checks the payload like the host API does: external_id
  // prefix, known category/type/unit, poll_frequency, and the NOT NULL
  // columns of every feature. A refusal is a 400 for the WHOLE list.
  const fresh = createFakeGladys();
  await fresh.publishDiscoveredDevices(buildDiscoveredDevices(fresh, [WATCH, OTHER_WAY]));
  assert.equal(fresh.fake.discoveredDevices.length, 2);
});

test('every feature carries the columns Gladys needs to create it', () => {
  // Gladys stores these columns NOT NULL: a missing one fails only when the
  // user clicks "Add" (HTTP 422) on a core that does not check publications.
  const device = buildDevice(gladys, WATCH);
  for (const feature of device.features) {
    const where = `${device.name} / ${feature.name ?? feature.external_id}`;
    assert.ok(typeof feature.name === 'string' && feature.name.length > 0, `${where}: name`);
    assert.ok(Number.isFinite(feature.min), `${where}: min must be a finite number`);
    assert.ok(Number.isFinite(feature.max), `${where}: max must be a finite number`);
    assert.ok(feature.min <= feature.max, `${where}: min must not exceed max`);
    assert.equal(feature.read_only, true, `${where}: read_only`);
    assert.equal(typeof feature.has_feedback, 'boolean', `${where}: has_feedback`);
  }
});

test('a stop device shows two countdowns in minutes and the next time', () => {
  const device = buildDevice(gladys, WATCH);
  assert.equal(device.name, 'M1 Vieux-Port → La Fourragère');
  const byKey = Object.fromEntries(
    device.features.map((feature) => [feature.external_id.split(':').pop(), feature]),
  );
  assert.deepEqual(Object.keys(byKey), [FEATURE.NEXT, FEATURE.FOLLOWING, FEATURE.NEXT_TIME]);
  assert.equal(byKey[FEATURE.NEXT].category, DEVICE_FEATURE_CATEGORIES.DURATION);
  assert.equal(byKey[FEATURE.NEXT].unit, DEVICE_FEATURE_UNITS.MINUTES);
  assert.equal(byKey[FEATURE.NEXT_TIME].category, DEVICE_FEATURE_CATEGORIES.TEXT);
  assert.equal(device.poll_frequency, DEVICE_POLL_FREQUENCIES.EVERY_30_SECONDS);
  assert.equal(device.should_poll, true, 'the older cores poll only with should_poll');
});

test('the external id is built from the RTM ids, never from a label', () => {
  // External ids are forever: Gladys keys the device, its history and the
  // scenes on them.
  assert.equal(platformIdOf(WATCH), '116-1-00002285');
  assert.equal(
    buildDevice(gladys, WATCH).external_id,
    'ext:test-integration:rtm-stop:116-1-00002285',
  );
  assert.equal(platformIdOf({ ...WATCH, stopName: 'Renamed' }), '116-1-00002285');
  assert.equal(platformIdOf({ ...WATCH, lineRef: 'SNCF:LNE:1' }), null, 'unexpected id shape');
});

test('both directions of a stop are two devices', () => {
  const ids = buildDiscoveredDevices(gladys, [WATCH, OTHER_WAY]).map((d) => d.external_id);
  assert.equal(new Set(ids).size, 2);
});

test('watchFromDevice reads the RTM ids back from a created device', () => {
  const device = buildDevice(gladys, WATCH);
  const watch = watchFromDevice(gladys, device);
  assert.equal(watch.externalId, device.external_id);
  for (const key of ['lineRef', 'direction', 'stopRef', 'lineCode', 'stopName', 'destination']) {
    assert.equal(watch[key], WATCH[key], key);
  }
  assert.equal(watchLabel(watch), device.name);
  // Without its params (an older device), the ids are still there.
  const bare = watchFromDevice(gladys, { external_id: device.external_id });
  assert.equal(bare.stopRef, WATCH.stopRef);
});

test('watchFromDevice ignores the devices that are not stops', () => {
  assert.equal(watchFromDevice(gladys, { external_id: 'ext:other:rtm-stop:1-1-1' }), null);
  assert.equal(watchFromDevice(gladys, { external_id: gladys.externalId('rtm-stop:junk') }), null);
  assert.equal(watchFromDevice(gladys, undefined), null);
  assert.equal(isStopDevice(gladys, 'nope'), false);
});

test('the poller reads a stop at the refresh interval of the config', async (t) => {
  t.mock.timers.enable({ apis: ['Date'] });
  const reads = [];
  const pollDevice = createPoller(async (device) => reads.push(device.external_id));
  const device = { external_id: 'ext:test-integration:rtm-stop:116-1-00002285' };
  const everyTwoMinutes = normalizeConfig({ poll_frequency: 120 });

  assert.equal(await pollDevice(device, everyTwoMinutes), true, 'the first poll reads');
  for (let tick = 1; tick < 4; tick += 1) {
    t.mock.timers.tick(DEVICE_POLL_FREQUENCIES.EVERY_30_SECONDS);
    assert.equal(await pollDevice(device, everyTwoMinutes), false, `skipped at ${tick * 30} s`);
  }
  // Gladys' tick may land a little early: the read is still due.
  t.mock.timers.tick(DEVICE_POLL_FREQUENCIES.EVERY_30_SECONDS - 50);
  assert.equal(await pollDevice(device, everyTwoMinutes), true, 'read again at 2 min');
  assert.equal(reads.length, 2);
});

test('the poller retries a failed read at the next poll', async (t) => {
  t.mock.timers.enable({ apis: ['Date'] });
  let fail = true;
  const pollDevice = createPoller(async () => {
    if (fail) {
      throw new Error('network down');
    }
  });
  const device = { external_id: 'ext:test-integration:rtm-stop:116-1-00002285' };
  const config = normalizeConfig();
  await assert.rejects(pollDevice(device, config), /network down/);
  fail = false;
  t.mock.timers.tick(DEVICE_POLL_FREQUENCIES.EVERY_30_SECONDS);
  assert.equal(await pollDevice(device, config), true, 'not delayed by the failure');
});
