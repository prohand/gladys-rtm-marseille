// -----------------------------------------------------------------------------
// Device registry.
//
// The integration has one device type, the watched stop (./stop.js): one
// device per (line, direction, stop) the user listed. This module builds the
// discovery payload and paces the polls.
// -----------------------------------------------------------------------------

import { DEVICE_POLL_FREQUENCIES } from '@gladysassistant/integration-sdk';
import { DEPARTURE_SOON_TRIGGER, buildDevice } from './stop.js';
import { TRAFFIC_ALERT_TRIGGER } from '../alerts.js';

// Every scene trigger key the integration fires: each one must be declared in
// the manifest `scene_triggers` field, or the core answers 404 (see the tests).
export const SCENE_TRIGGER_KEYS = [DEPARTURE_SOON_TRIGGER, TRAFFIC_ALERT_TRIGGER];

/** The discovery payload for Gladys: one device per watch. */
export function buildDiscoveredDevices(gladys, watches) {
  return watches.map((watch) => buildDevice(gladys, watch));
}

// Gladys' poll ticks drift by a few milliseconds: a read due within the next
// quarter of a poll period runs now, so a 60 s interval does not slip to 90 s.
const POLL_TOLERANCE_MS = DEVICE_POLL_FREQUENCIES.EVERY_30_SECONDS / 4;

/**
 * Create the `onPoll` pacer: run `read(device)` at the refresh interval the
 * user chose (`poll_frequency` config, in seconds).
 *
 * Gladys polls the stops every 30 s (the pace is read once, when the device
 * is created); the slower interval of the config is applied here by skipping
 * the polls in between, so the user can change it at any time.
 *
 * Resolves `true` when the device was read, `false` when the poll was
 * skipped. A read that throws is retried at the next poll.
 */
export function createPoller(read) {
  const lastReads = new Map();
  const pollDevice = async function pollDevice(device, config) {
    const now = Date.now();
    const lastRead = lastReads.get(device.external_id);
    if (
      lastRead !== undefined &&
      now - lastRead < config.poll_frequency * 1000 - POLL_TOLERANCE_MS
    ) {
      return false;
    }
    await read(device);
    lastReads.set(device.external_id, now);
    return true;
  };
  pollDevice.forget = (externalId) => lastReads.delete(externalId);
  return pollDevice;
}
