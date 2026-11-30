import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { SAMPLE_ALERT, platformIdOf, startApp } from './fixtures.js';
import { NEXT_DEPARTURES_WIDGET, WIDGETS, refreshWidgets } from '../src/widgets.js';

const WIDGET = NEXT_DEPARTURES_WIDGET;
const M1_TO_LA_FOURRAGERE = '116-1-00002285';
const M1_TO_LA_ROSE = '116-2-00002285';

async function content(gladys, options) {
  const ack = await gladys.fake.widgetGet(WIDGET, options);
  assert.equal(ack.success, true, ack.error);
  // [] = nothing the core would drop, truncate or trim to the content budget.
  assert.deepEqual(validateWidgetContent(ack.data.content), []);
  return ack.data.content;
}

const byType = (components, type) => components.filter((component) => component.type === type);

test('the widget shows one row per stop, orange when a vehicle is close', async (t) => {
  const { gladys } = await startApp(t, {
    departures: {
      [M1_TO_LA_FOURRAGERE]: ['12:24:10', '12:27:10', '12:33:00'],
      [M1_TO_LA_ROSE]: ['12:40:00'],
    },
  });
  const { components } = await content(gladys);
  const [status] = byType(components, 'status');
  assert.deepEqual(
    status.items.map((item) => [item.label, item.value, item.color]),
    [
      ['M1 Vieux-Port → La Fourragère', '1 min · 4 min · 10 min', 'warning'],
      ['M1 Vieux-Port → La Rose', '17 min', 'success'],
    ],
  );
  assert.equal(byType(components, 'button').length, 1, 'the refresh button');
});

test('the widget speaks the language of the viewer', async (t) => {
  const { gladys } = await startApp(t, { departures: { [M1_TO_LA_FOURRAGERE]: ['12:22:30'] } });
  const { components } = await content(gladys, { language: 'fr' });
  const [status] = byType(components, 'status');
  assert.deepEqual(
    status.items.map((item) => item.value),
    ['à quai', 'Aucun passage'],
  );
});

test('a chosen stop also gets its live countdown tiles', async (t) => {
  const { gladys } = await startApp(t);
  const device = gladys.fake.devices.find(
    (candidate) => platformIdOf(candidate.external_id) === M1_TO_LA_ROSE,
  );
  const { components } = await content(gladys, { settings: { device: device.external_id } });
  const tiles = byType(components, 'value');
  assert.deepEqual(
    tiles.map((tile) => tile.device_feature),
    [`${device.external_id}:next-departure`, `${device.external_id}:following-departure`],
  );
  const published = new Set(device.features.map((feature) => feature.external_id));
  for (const tile of tiles) {
    assert.ok(published.has(tile.device_feature), `unknown feature ${tile.device_feature}`);
  }
  assert.equal(byType(components, 'status')[0].items.length, 1);
  assert.equal(byType(components, 'text')[0].text, 'M1 Vieux-Port → La Rose');
});

test('the traffic alerts of the shown lines become cards', async (t) => {
  const { gladys, rtm } = await startApp(t, { config: { stops: 'B1:Castellane' }, create: false });
  rtm.alerts = [SAMPLE_ALERT];
  await gladys.fake.configUpdated({ stops: 'B1:Castellane' });
  for (const device of gladys.fake.discoveredDevices) {
    await gladys.fake.deviceCreated(device);
  }
  const { components } = await content(gladys);
  const [cards] = byType(components, 'card-list');
  assert.equal(cards.items.length, 1);
  assert.equal(cards.items[0].title, SAMPLE_ALERT.MessageA);
  assert.equal(cards.items[0].badge.text, 'B1');
  assert.match(cards.items[0].description, /Prado Dupré/);
});

test('without any stop, the widget explains what to do', async (t) => {
  const { gladys } = await startApp(t, { config: { stops: '' } });
  const { components } = await content(gladys);
  assert.equal(components.length, 1);
  assert.match(components[0].text.en, /No stop yet/);
});

test('a stop RTM could not read shows a red row, not an error', async (t) => {
  const { gladys, rtm } = await startApp(t, { create: false });
  rtm.down = true;
  for (const device of gladys.fake.discoveredDevices) {
    await gladys.fake.deviceCreated(device);
  }
  const { components } = await content(gladys);
  assert.ok(byType(components, 'status')[0].items.every((item) => item.color === 'danger'));
});

test('the refresh button reads every shown stop and answers a short toast', async (t) => {
  const { gladys, rtm } = await startApp(t);
  const { components } = await content(gladys);
  const [button] = byType(components, 'button');
  rtm.departures[M1_TO_LA_ROSE] = ['12:30:00'];
  const ack = await gladys.fake.widgetAction(WIDGET, button.action.key, button.action.params);
  assert.equal(ack.success, true);
  assert.ok(ack.data.message.en.length <= 200);
  const device = gladys.fake.devices.find(
    (candidate) => platformIdOf(candidate.external_id) === M1_TO_LA_ROSE,
  );
  assert.equal(gladys.fake.lastState(`${device.external_id}:next-departure`), 7);
});

test('an unknown widget action fails, so the user sees the error', async (t) => {
  const { gladys } = await startApp(t);
  const ack = await gladys.fake.widgetAction(WIDGET, 'unknown');
  assert.equal(ack.success, false);
  assert.match(ack.error, /Unknown widget action/);
});

test('refreshWidgets nudges every widget', () => {
  const fresh = createFakeGladys();
  refreshWidgets(fresh);
  assert.deepEqual(fresh.fake.widgetRefreshes, Object.keys(WIDGETS));
});
