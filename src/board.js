// -----------------------------------------------------------------------------
// Departure board: the live part of the integration.
//
// It reads the next departures of a watched stop, publishes them on the stop
// device, remembers them for the widget and the scene action, and fires the
// `departure_soon` scene trigger when a vehicle gets close.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { fetchDepartures } from './rtm.js';
import { DEPARTURE_SOON_TRIGGER, FEATURE, NO_DEPARTURE_TEXT } from './devices/stop.js';

const logger = createLogger({ name: 'board' });

// RTM revises the time of a vehicle as it runs: two departures this close
// are the same vehicle, announced once.
const SAME_VEHICLE_MS = 90 * 1000;

// An unchanged value is re-sent after this delay, so Gladys does not show the
// stop as silent.
const HEARTBEAT_MS = 10 * 60 * 1000;

/** Whole minutes left before an instant ("3 min"), never negative. */
export function minutesUntil(at, now = Date.now()) {
  return Math.max(0, Math.floor((at - now) / 60000));
}

export function createDepartureBoard() {
  // external_id → { watch, departures, fetchedAt }
  const entries = new Map();
  // external_id → instant of the last departure announced by departure_soon
  const announced = new Map();

  async function publish(gladys, watch, departures, now) {
    const [next, following] = departures;
    const id = watch.externalId;
    const states = [
      {
        device_feature_external_id: `${id}:${FEATURE.NEXT_TIME}`,
        text: next ? next.time : NO_DEPARTURE_TEXT,
      },
    ];
    // Gladys has no "no value" state: without a departure the minutes keep
    // their last value and the time feature says "-".
    if (next) {
      states.push({
        device_feature_external_id: `${id}:${FEATURE.NEXT}`,
        state: minutesUntil(next.at, now),
      });
    }
    if (following) {
      states.push({
        device_feature_external_id: `${id}:${FEATURE.FOLLOWING}`,
        state: minutesUntil(following.at, now),
      });
    }
    await gladys.publishChangedStates(states, { heartbeat: HEARTBEAT_MS });
  }

  async function announce(gladys, watch, departures, config, now) {
    const [next] = departures;
    if (!next) {
      return;
    }
    const minutes = minutesUntil(next.at, now);
    if (minutes > config.alert_minutes) {
      return;
    }
    const last = announced.get(watch.externalId);
    if (last !== undefined && next.at <= last + SAME_VEHICLE_MS) {
      return;
    }
    announced.set(watch.externalId, next.at);
    // One event per vehicle, never one per poll. `device` is the external id,
    // the value the trigger's `"source": "devices"` filter stores.
    await gladys.publishSceneEvent(DEPARTURE_SOON_TRIGGER, {
      device: watch.externalId,
      line: watch.lineCode || next.line,
      stop: watch.stopName,
      destination: next.destination || watch.destination,
      minutes,
      time: next.time,
      real_time: next.realTime,
    });
  }

  return {
    /**
     * Read the departures of a watch now, publish them and fire the trigger
     * — unless `announce` is false: a read asked by a scene never fires one,
     * a scene bound to it would loop through the integration. Resolves the
     * departures (`[{ at, time, destination, line, realTime }]`).
     */
    async refresh(gladys, watch, config, { announce: shouldAnnounce = true } = {}) {
      const departures = await fetchDepartures(watch);
      const now = Date.now();
      entries.set(watch.externalId, { watch, departures, fetchedAt: now });
      await publish(gladys, watch, departures, now);
      if (!shouldAnnounce) {
        return departures;
      }
      try {
        await announce(gladys, watch, departures, config, now);
      } catch (err) {
        // The states are published: a refused event must not fail the poll.
        logger.error(`${DEPARTURE_SOON_TRIGGER} event refused`, err);
      }
      return departures;
    },

    /** The last departures read for a device, or undefined. */
    get(externalId) {
      return entries.get(externalId);
    },

    /** Forget a device (deleted by the user). */
    forget(externalId) {
      entries.delete(externalId);
      announced.delete(externalId);
    },
  };
}
