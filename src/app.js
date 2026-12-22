// -----------------------------------------------------------------------------
// SDK wiring: every handler of the integration, registered on the Gladys
// client it receives — the real one in index.js, the SDK's fake Gladys in the
// tests. Handlers are registered here, BEFORE connect().
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { normalizeConfig, parseStopEntries, watchedLineCodes } from './config.js';
import { resolveWatches } from './catalog.js';
import { createDepartureBoard } from './board.js';
import { ALERT_CHECK_INTERVAL_MS, createAlertWatcher } from './alerts.js';
import { buildDiscoveredDevices, createPoller } from './devices/index.js';
import { watchFromDevice } from './devices/stop.js';
import { ACTIONS } from './actions.js';
import { SCENE_ACTIONS } from './scenes.js';
import { WIDGETS, refreshWidgets } from './widgets.js';
import { text } from './i18n.js';

const logger = createLogger({ name: 'rtm-marseille' });

// The widget countdowns move every minute: one nudge per 20 s at most, the
// core drops anything above 1 per 10 s anyway.
const WIDGET_NUDGE_MIN_INTERVAL_MS = 20 * 1000;

/**
 * Register the handlers of the integration on `gladys`.
 * Returns `{ stop }`, to call on shutdown.
 */
export function createApp(gladys) {
  let config = normalizeConfig();
  const board = createDepartureBoard();
  const alerts = createAlertWatcher();
  let alertTimer = null;
  let rtmReachable = null;
  let lastWidgetNudge = 0;

  // Report whether RTM answers, in the Configuration screen — only on change.
  async function setReachable(reachable) {
    if (reachable === rtmReachable) {
      return;
    }
    rtmReachable = reachable;
    await gladys
      .setConnectionStatus(reachable, reachable ? undefined : text('unreachable'))
      .catch((err) => logger.error('setConnectionStatus failed', err));
  }

  async function withRtm(work) {
    try {
      const result = await work();
      await setReachable(true);
      return result;
    } catch (err) {
      await setReachable(false);
      throw err;
    }
  }

  // Resolve the configured stops and publish them in the Discovery tab.
  async function discover() {
    const entries = parseStopEntries(config.stops);
    const result = await withRtm(() => resolveWatches(entries));
    for (const problem of result.problems) {
      logger.warn(`Stop entry not found (${problem.reason}): ${JSON.stringify(problem.entry)}`);
    }
    await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, result.watches));
    logger.info(`${result.watches.length} stop(s) published for discovery`);
    return result;
  }

  // Read the departures of one stop device now (options: see board.refresh).
  async function refreshDevice(device, options) {
    const watch = watchFromDevice(gladys, device);
    if (!watch) {
      throw new Error(`Not a stop of this integration: ${device?.external_id}`);
    }
    const departures = await withRtm(() => board.refresh(gladys, watch, config, options));
    return { watch, departures };
  }

  async function checkAlerts() {
    const lines = watchedLineCodes(config);
    if (lines.length === 0) {
      return;
    }
    try {
      const before = alerts.active.map((alert) => alert.id).join();
      await withRtm(() => alerts.check(gladys, lines));
      if (alerts.active.map((alert) => alert.id).join() !== before) {
        refreshWidgets(gladys);
      }
    } catch (err) {
      logger.error('Traffic alerts check failed', err);
    }
  }

  function startAlertTimer() {
    stopAlertTimer();
    alertTimer = setInterval(checkAlerts, ALERT_CHECK_INTERVAL_MS);
    alertTimer.unref?.();
  }

  function stopAlertTimer() {
    if (alertTimer) {
      clearInterval(alertTimer);
      alertTimer = null;
    }
  }

  function nudgeWidgets() {
    const now = Date.now();
    if (now - lastWidgetNudge >= WIDGET_NUDGE_MIN_INTERVAL_MS) {
      lastWidgetNudge = now;
      refreshWidgets(gladys);
    }
  }

  // What the actions, scene actions and widgets work with.
  const ctx = {
    gladys,
    get config() {
      return config;
    },
    board,
    alerts,
    discover,
    refreshDevice,
  };

  // --- Discovery: the user opens the Discovery tab -------------------------
  gladys.onScanRequest(async () => {
    logger.info('onScanRequest -> resolving the configured stops');
    await discover();
  });

  // --- Polling: Gladys asks to refresh a stop ------------------------------
  const pollDevice = createPoller((device) => refreshDevice(device));
  gladys.onPoll(async (device) => {
    if (await pollDevice(device, config)) {
      nudgeWidgets();
    }
  });

  // A new stop shows its departures at once; a deleted one is forgotten.
  gladys.onDeviceCreated(async (device) => {
    if (watchFromDevice(gladys, device)) {
      await refreshDevice(device).catch((err) =>
        logger.warn(`First read of ${device.external_id} failed: ${err.message}`),
      );
      nudgeWidgets();
    }
  });
  gladys.onDeviceDeleted(async (device) => {
    board.forget(device.external_id);
    pollDevice.forget(device.external_id);
    refreshWidgets(gladys);
  });

  // --- Manifest actions, scene actions, widgets ----------------------------
  for (const [key, handler] of Object.entries(ACTIONS)) {
    gladys.onAction(key, (fields) => handler(ctx, fields));
  }
  for (const [key, handler] of Object.entries(SCENE_ACTIONS)) {
    gladys.onSceneAction(key, (fields) => handler(ctx, fields));
  }
  for (const [key, widget] of Object.entries(WIDGETS)) {
    gladys.onWidgetGet(key, (request) => widget.get(ctx, request));
    gladys.onWidgetAction(key, (actionKey, params, { settings }) =>
      widget.action(ctx, { actionKey, params, settings }),
    );
  }

  // --- Configuration saved by the user -------------------------------------
  gladys.onConfigUpdated(async (newConfig) => {
    logger.info('onConfigUpdated -> new configuration received');
    config = normalizeConfig(newConfig);
    await discover().catch((err) => logger.error('Stop discovery failed', err));
    await checkAlerts();
    refreshWidgets(gladys);
  });

  // --- Connection lifecycle ------------------------------------------------
  // Nobody awaits this listener: an error escaping it would stop the container.
  // When Gladys refuses the read, the SDK still holds the configuration it read
  // just before emitting 'connected'.
  const onConnected = async () => {
    config = normalizeConfig(await gladys.getConfig().catch(() => gladys.config));
    // Re-send the RTM status on every connection, whatever it was before.
    rtmReachable = null;
    // A failure here (RTM down) is reported by the connection status; the
    // polls and the next scan retry.
    await discover().catch((err) => logger.error('Stop discovery failed', err));
    await checkAlerts();
    startAlertTimer();
    refreshWidgets(gladys);
  };
  gladys.on('connected', () =>
    onConnected().catch((err) => logger.error(`Start failed: ${err.message}`)),
  );

  gladys.on('disconnected', () => {
    stopAlertTimer();
  });

  return {
    stop: stopAlertTimer,
  };
}
