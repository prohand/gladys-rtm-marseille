// -----------------------------------------------------------------------------
// Dashboard widget `next_departures` (manifest `widgets`), registered by
// index.js with `gladys.onWidgetGet` / `gladys.onWidgetAction`.
//
// It shows the next departures of the watched stops (one row each, orange
// when a vehicle is closer than the "departure soon" threshold), the traffic
// alerts of their lines, and a Refresh button. With a stop chosen in the
// widget settings, it also shows that stop's two countdowns as live tiles.
//
// The countdowns move every minute: the content lives 30 s in the core cache,
// and index.js nudges it after the polls (requestWidgetRefresh).
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { minutesUntil } from './board.js';
import { FEATURE, isStopDevice, watchFromDevice, watchLabel } from './devices/stop.js';
import { formatMinutes, pick, text } from './i18n.js';

const logger = createLogger({ name: 'widgets' });

// Widget key, as declared in the manifest `widgets` field.
export const NEXT_DEPARTURES_WIDGET = 'next_departures';

// Keys of the `button` actions the content declares.
const ACTIONS = { REFRESH: 'refresh' };

// Content budget of the core: 1 status list of 10 rows, 8 cards.
const MAX_ROWS = 10;
const MAX_ALERTS = 8;
const TTL_SECONDS = 30;

function truncate(value, max) {
  const string = String(value ?? '');
  return string.length <= max ? string : `${string.slice(0, max - 1)}…`;
}

/** The stop devices the widget shows: the chosen one, or all of them. */
function shownDevices(ctx, settings) {
  const devices = ctx.gladys.devices.filter((device) =>
    isStopDevice(ctx.gladys, device.external_id),
  );
  if (settings?.device) {
    return devices.filter((device) => device.external_id === settings.device);
  }
  return devices.slice(0, MAX_ROWS);
}

// A stop not read for two refresh intervals (just created, or Gladys has not
// polled it yet) is read now, so the widget never shows an empty row.
async function freshEntries(ctx, devices) {
  const maxAge = 2 * ctx.config.poll_frequency * 1000;
  await Promise.allSettled(
    devices
      .filter((device) => {
        const entry = ctx.board.get(device.external_id);
        return !entry || Date.now() - entry.fetchedAt > maxAge;
      })
      .map((device) =>
        ctx.refreshDevice(device).catch((err) => {
          logger.warn(`Widget read failed for ${device.external_id}: ${err.message}`);
        }),
      ),
  );
}

function stopRow(ctx, device, language, now) {
  const watch = watchFromDevice(ctx.gladys, device);
  const entry = ctx.board.get(device.external_id);
  const label = truncate(watchLabel(watch), 40);
  if (!entry) {
    return {
      label,
      icon: 'clock',
      value: pick(text('unreachable'), language).slice(0, 40),
      color: WIDGET_COLORS.DANGER,
    };
  }
  const minutes = entry.departures.slice(0, 3).map((departure) => minutesUntil(departure.at, now));
  if (minutes.length === 0) {
    return {
      label,
      icon: 'clock',
      value: pick(text('noDeparture'), language),
      color: WIDGET_COLORS.NEUTRAL,
    };
  }
  return {
    label,
    icon: 'clock',
    value: truncate(minutes.map((m) => formatMinutes(m, language)).join(' · '), 40),
    color: minutes[0] <= ctx.config.alert_minutes ? WIDGET_COLORS.WARNING : WIDGET_COLORS.SUCCESS,
  };
}

function alertCards(alerts, lineCodes) {
  const shown = alerts.filter((alert) => alert.lines.some((code) => lineCodes.has(code)));
  if (shown.length === 0) {
    return [];
  }
  return [
    {
      type: 'card-list',
      display: 'list',
      items: shown.slice(0, MAX_ALERTS).map((alert) => ({
        title: truncate(alert.title, 60),
        subtitle: truncate(alert.period, 60),
        badge: { text: truncate(alert.lines.join(' '), 16), color: WIDGET_COLORS.WARNING },
        description: truncate(alert.text || alert.title, 2000),
      })),
    },
  ];
}

export const WIDGETS = {
  [NEXT_DEPARTURES_WIDGET]: {
    async get(ctx, { settings, language }) {
      logger.debug(`onWidgetGet <- ${NEXT_DEPARTURES_WIDGET}`);
      const devices = shownDevices(ctx, settings);
      if (devices.length === 0) {
        return {
          ttl_seconds: TTL_SECONDS,
          components: [{ type: 'text', variant: 'body', text: text('noStop') }],
        };
      }
      await freshEntries(ctx, devices);
      const now = Date.now();
      const components = [];

      // One chosen stop: its name and its two countdowns as LIVE tiles, which
      // follow the published states with no reload.
      if (settings?.device) {
        const [device] = devices;
        components.push(
          { type: 'text', variant: 'heading', text: truncate(device.name, 40) },
          {
            type: 'value',
            label: text('nextDeparture'),
            icon: 'clock',
            device_feature: `${device.external_id}:${FEATURE.NEXT}`,
          },
          {
            type: 'value',
            label: text('followingDeparture'),
            icon: 'clock',
            device_feature: `${device.external_id}:${FEATURE.FOLLOWING}`,
          },
        );
      }

      components.push({
        type: 'status',
        items: devices.map((device) => stopRow(ctx, device, language, now)),
      });

      const lineCodes = new Set(
        devices.map((device) => watchFromDevice(ctx.gladys, device).lineCode).filter(Boolean),
      );
      components.push(...alertCards(ctx.alerts.active, lineCodes));

      // `params` are declared here and sent back as-is: the handler never
      // receives user input (a dashboard can hang on a public wall).
      components.push({
        type: 'button',
        label: text('refresh'),
        icon: 'refresh-cw',
        style: 'secondary',
        action: { key: ACTIONS.REFRESH },
      });

      return { ttl_seconds: TTL_SECONDS, components };
    },

    // After a successful action the core drops the cached content and every
    // open dashboard refetches it: no nudge needed.
    async action(ctx, { actionKey, settings }) {
      logger.info(`onWidgetAction <- ${NEXT_DEPARTURES_WIDGET}.${actionKey}`);
      if (actionKey !== ACTIONS.REFRESH) {
        // Throwing acks the action as failed: the message reaches the user.
        throw new Error(`Unknown widget action: ${actionKey}`);
      }
      const results = await Promise.allSettled(
        shownDevices(ctx, settings).map((device) => ctx.refreshDevice(device)),
      );
      const failed = results.find((result) => result.status === 'rejected');
      if (failed) {
        throw failed.reason;
      }
      return text('refreshed');
    },
  },
};

/**
 * Freshness nudge: ask the core to re-pull every widget NOW instead of
 * waiting for the content TTL (rate-limited core-side to 1 per 10 s per
 * widget, dropped silently while disconnected).
 */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
