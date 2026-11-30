// -----------------------------------------------------------------------------
// Integration configuration.
//
// The configuration is filled in by the user in Gladys, from the `config_schema`
// declared in `gladys-assistant-integration.json`. The SDK fetches it for you
// (`gladys.getConfig()`) and notifies you of every change through
// `gladys.onConfigUpdated()`.
//
// This module only provides defaults and normalizes the received object, so the
// rest of the code never has to deal with `undefined`.
// -----------------------------------------------------------------------------

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest (`stops` has none: the user must fill it).
export const DEFAULT_CONFIG = {
  // The stops to watch, as "line:stop" entries separated by commas, e.g.
  // "M1:Vieux-Port, T2:Arenc". See parseStopEntries.
  stops: '',
  // "Departure soon" threshold of the `departure_soon` scene trigger, and of
  // the orange color in the widget, in minutes.
  alert_minutes: 5,
  // Seconds between two reads of the departures of a stop. Gladys polls the
  // stops every 30 s: slower intervals are applied by skipping polls (see
  // createPoller in src/devices/index.js).
  poll_frequency: 60,
};

const POLL_FREQUENCY_RANGE = [30, 600];
const ALERT_MINUTES_RANGE = [1, 60];

function clamp(value, [min, max], fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(number)));
}

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    stops: typeof raw.stops === 'string' ? raw.stops : DEFAULT_CONFIG.stops,
    // Force the types: config may arrive as strings from a form.
    alert_minutes: clamp(raw.alert_minutes, ALERT_MINUTES_RANGE, DEFAULT_CONFIG.alert_minutes),
    poll_frequency: clamp(raw.poll_frequency, POLL_FREQUENCY_RANGE, DEFAULT_CONFIG.poll_frequency),
  };
}

/**
 * Parse the `stops` field: entries separated by commas, semicolons or line
 * breaks, each one a public line code and a stop name, separated by a colon
 * or a space: "M1:Vieux-Port", "T2 Arenc", "B1 : Castellane".
 *
 * Returns `[{ line, stop }]` with the line code upper-cased; an entry without
 * a stop name keeps `stop: ''` so the caller can report it.
 */
export function parseStopEntries(text) {
  const seen = new Set();
  const entries = [];
  for (const raw of String(text ?? '').split(/[,;\n]+/)) {
    const entry = raw.trim();
    if (!entry) {
      continue;
    }
    const match = /^([^:\s]+)\s*(?::\s*|\s+)?(.*)$/.exec(entry);
    const line = match[1].toUpperCase();
    const stop = match[2].trim();
    const key = `${line}|${stop.toLowerCase()}`;
    if (!seen.has(key)) {
      seen.add(key);
      entries.push({ line, stop });
    }
  }
  return entries;
}

/** The public codes of the watched lines (`['M1', 'T2']`). */
export function watchedLineCodes(config) {
  return [...new Set(parseStopEntries(config.stops).map((entry) => entry.line))];
}
