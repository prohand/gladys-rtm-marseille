// -----------------------------------------------------------------------------
// Device type: STOP
//
// One device per watched (line, direction, stop): "M1 Vieux-Port → La
// Fourragère". The departures of a stop depend on the line and on the
// direction, so the three together identify the device — exactly what RTM
// asks for to give the next departures.
//
// Features (all read-only, refreshed by polling):
//   - next-departure        minutes before the next departure
//   - following-departure   minutes before the one after
//   - next-departure-time   "HH:MM" of the next departure, "-" when none
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';

export const DEVICE_TYPE = 'rtm-stop';

// Feature keys: part of the external ids, so they are forever.
export const FEATURE = {
  NEXT: 'next-departure',
  FOLLOWING: 'following-departure',
  NEXT_TIME: 'next-departure-time',
};

// Text published on the time feature when no departure is announced.
export const NO_DEPARTURE_TEXT = '-';

// Scene trigger fired by the stops (see src/board.js).
export const DEPARTURE_SOON_TRIGGER = 'departure_soon';

// A departure is at most a day away: the range of the minutes features.
const MAX_MINUTES = 24 * 60;

// RTM ids are "RTM:LNE:116" (line) and "RTM:PNT:00002285" (stop point); the
// direction is "1" or "2". The platform id keeps their stable tails:
// "116-1-00002285". It is part of the external ids: never change its format.
const LINE_REF = /^RTM:LNE:([A-Za-z0-9]+)$/;
const STOP_REF = /^RTM:PNT:([A-Za-z0-9]+)$/;
const DIRECTION = /^[0-9]+$/;
const PLATFORM_ID = /^([A-Za-z0-9]+)-([0-9]+)-([A-Za-z0-9]+)$/;

/**
 * Platform id of a watch, or null when RTM gave ids of an unexpected shape
 * (the device is then skipped rather than published with an unstable id).
 */
export function platformIdOf(watch) {
  const line = LINE_REF.exec(watch.lineRef);
  const stop = STOP_REF.exec(watch.stopRef);
  if (!line || !stop || !DIRECTION.test(watch.direction)) {
    return null;
  }
  return `${line[1]}-${watch.direction}-${stop[1]}`;
}

function parsePlatformId(platformId) {
  const match = PLATFORM_ID.exec(platformId);
  if (!match) {
    return null;
  }
  return {
    lineRef: `RTM:LNE:${match[1]}`,
    direction: match[2],
    stopRef: `RTM:PNT:${match[3]}`,
  };
}

export function externalIdsOf(gladys, watch) {
  return gladys.externalIds(DEVICE_TYPE, platformIdOf(watch));
}

/** Whether an external id is one of the stop devices of this integration. */
export function isStopDevice(gladys, externalId) {
  return typeof externalId === 'string' && externalId.startsWith(stopIdPrefix(gladys));
}

function stopIdPrefix(gladys) {
  return gladys.externalIds(DEVICE_TYPE, '').device;
}

/** Name of a watch, as shown in Gladys: "M1 Vieux-Port → La Fourragère". */
export function watchLabel(watch) {
  const head = [watch.lineCode, watch.stopName].filter(Boolean).join(' ');
  return watch.destination ? `${head} → ${watch.destination}` : head;
}

function feature(ids, key, name, extra) {
  return {
    name,
    external_id: ids.feature(key),
    read_only: true,
    has_feedback: false,
    // A departure countdown has no history worth keeping.
    keep_history: false,
    ...extra,
  };
}

function minutesFeature(ids, key, name) {
  return feature(ids, key, name, {
    category: DEVICE_FEATURE_CATEGORIES.DURATION,
    type: DEVICE_FEATURE_TYPES.DURATION.INTEGER,
    unit: DEVICE_FEATURE_UNITS.MINUTES,
    min: 0,
    max: MAX_MINUTES,
  });
}

/** The discovery payload of one watch. */
export function buildDevice(gladys, watch) {
  const ids = externalIdsOf(gladys, watch);
  return {
    name: watchLabel(watch),
    external_id: ids.device,
    // Gladys polls every 30 s; the user's refresh interval is applied by the
    // poll dispatcher (createPoller in ./index.js).
    should_poll: true,
    poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_30_SECONDS,
    // Kept on the device so the poll, the scene action and the widget can
    // name it without asking RTM again.
    params: [
      { name: 'line', value: watch.lineCode },
      { name: 'stop', value: watch.stopName },
      { name: 'destination', value: watch.destination },
      { name: 'mode', value: watch.mode ?? '' },
    ],
    features: [
      minutesFeature(ids, FEATURE.NEXT, 'Next departure'),
      minutesFeature(ids, FEATURE.FOLLOWING, 'Following departure'),
      feature(ids, FEATURE.NEXT_TIME, 'Next departure time', {
        category: DEVICE_FEATURE_CATEGORIES.TEXT,
        type: DEVICE_FEATURE_TYPES.TEXT.TEXT,
        min: 0,
        max: 0,
      }),
    ],
  };
}

/**
 * The watch behind a Gladys device (`{ external_id, params?, name? }`), or
 * null when the device is not a stop of this integration. The RTM ids come
 * from the external id itself; the labels from the params published with it.
 */
export function watchFromDevice(gladys, device) {
  if (!device || !isStopDevice(gladys, device.external_id)) {
    return null;
  }
  const refs = parsePlatformId(device.external_id.slice(stopIdPrefix(gladys).length));
  if (!refs) {
    return null;
  }
  const params = Object.fromEntries((device.params ?? []).map((p) => [p.name, p.value]));
  return {
    ...refs,
    externalId: device.external_id,
    lineCode: params.line ?? '',
    stopName: params.stop ?? device.name ?? '',
    destination: params.destination ?? '',
    mode: params.mode ?? '',
  };
}
