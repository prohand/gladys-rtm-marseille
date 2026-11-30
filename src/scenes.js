// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`), registered by index.js with
// `gladys.onSceneAction(key, ...)`.
//
// `get_next_departures` reads the departures of a stop NOW and hands them to
// the following actions of the scene: "when I leave home, tell me in how many
// minutes the metro passes". `fields` arrive resolved and validated by the
// core; the `device` field is the external id of the chosen stop.
//
// Scene TRIGGERS go the other way: see src/board.js (departure_soon) and
// src/alerts.js (traffic_alert). No action here ever fires one: a scene bound
// to it would loop through the integration.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { minutesUntil } from './board.js';

const logger = createLogger({ name: 'scenes' });

export const SCENE_ACTIONS = {
  async get_next_departures(ctx, fields) {
    logger.info(`Scene action get_next_departures <- ${fields.device}`);
    const device = ctx.gladys.devices.find((candidate) => candidate.external_id === fields.device);
    const { watch, departures } = await ctx.refreshDevice(
      device ?? { external_id: fields.device },
      {
        announce: false,
      },
    );
    const [next, following] = departures;
    const now = Date.now();
    // Outputs are scalars; a missing departure leaves its keys out (null for
    // the scene), and `found` lets the scene author test for it.
    return {
      found: Boolean(next),
      line: watch.lineCode,
      stop: watch.stopName,
      destination: next?.destination || watch.destination,
      ...(next && { next_minutes: minutesUntil(next.at, now), next_time: next.time }),
      ...(following && {
        following_minutes: minutesUntil(following.at, now),
        following_time: following.time,
      }),
    };
  },
};
