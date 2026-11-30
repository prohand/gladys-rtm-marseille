// -----------------------------------------------------------------------------
// Traffic alerts: RTM publishes its disruptions (works, demonstrations,
// incidents) with the lines they affect. The watcher reads them every few
// minutes, keeps those of the watched lines for the widget, and fires the
// `traffic_alert` scene trigger for every NEW one.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { fetchAlerts } from './rtm.js';

const logger = createLogger({ name: 'alerts' });

export const TRAFFIC_ALERT_TRIGGER = 'traffic_alert';

export const ALERT_CHECK_INTERVAL_MS = 5 * 60 * 1000;

// Scene event strings are capped at 1000 characters.
const MAX_EVENT_TEXT = 1000;

export function createAlertWatcher() {
  // Ids of the alerts already seen; null until the first read. The alerts
  // present at startup are not announced: they were, before the restart.
  let seen = null;
  let active = [];

  return {
    /** The current alerts of the watched lines (last read). */
    get active() {
      return active;
    },

    /**
     * Read the alerts, keep those of `lineCodes` and fire one event per new
     * (alert, watched line) pair, so a scene can filter on its line.
     */
    async check(gladys, lineCodes) {
      const watched = new Set(lineCodes.map((code) => code.toUpperCase()));
      const alerts = await fetchAlerts();
      active = alerts.filter((alert) =>
        alert.lines.some((code) => watched.has(code.toUpperCase())),
      );
      const known = seen;
      seen = new Set(alerts.map((alert) => alert.id));
      if (known === null) {
        return active;
      }
      for (const alert of active.filter((candidate) => !known.has(candidate.id))) {
        for (const line of alert.lines.filter((code) => watched.has(code.toUpperCase()))) {
          try {
            await gladys.publishSceneEvent(TRAFFIC_ALERT_TRIGGER, {
              line,
              title: alert.title.slice(0, MAX_EVENT_TEXT),
              period: alert.period.slice(0, MAX_EVENT_TEXT),
              category: alert.category.slice(0, MAX_EVENT_TEXT),
              text: alert.text.slice(0, MAX_EVENT_TEXT),
            });
          } catch (err) {
            logger.error(`${TRAFFIC_ALERT_TRIGGER} event refused`, err);
          }
        }
      }
      return active;
    },
  };
}
