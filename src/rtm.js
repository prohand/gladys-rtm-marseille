// -----------------------------------------------------------------------------
// RTM client: the public JSON API behind the timetables of rtm.fr.
//
// No account, no key. Every call is a plain HTTPS GET on api.rtm.fr:
//   - getLines/<metro|tram|bus>         the lines of one transport mode
//   - getRoutes/<lineRef>               the two directions of a line
//   - getStations/<routeRef>            the stops of one direction, in order
//   - getReelTime?lineRef&direction&pointRef
//                                       the next departures at one stop (SIRI)
//   - getAlertes/FR/All                 the traffic alerts of the network
//
// The catalog (lines, directions, stops) changes a few times a year: it is
// cached in memory for a day. The departures are never cached here.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { dateFormatter } from './dateFormatter.js';

const logger = createLogger({ name: 'rtm' });

export const RTM_API_URL = 'https://api.rtm.fr/front';

// The transport modes of the network, as getLines names them.
export const TRANSPORT_MODES = ['metro', 'tram', 'bus'];

const REQUEST_TIMEOUT_MS = 10_000;
const CATALOG_TTL_MS = 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
// A departure announced a little in the past is a vehicle still at the stop.
const DEPARTED_GRACE_MS = 60 * 1000;

const catalogCache = new Map();

/** Forget the cached catalog (tests, or a manual "check my stops"). */
export function clearCatalogCache() {
  catalogCache.clear();
}

async function getJson(path) {
  const url = `${RTM_API_URL}/${path}`;
  logger.debug(`GET ${url}`);
  const response = await fetch(url, {
    headers: { accept: 'application/json', 'user-agent': 'gladys-rtm-marseille' },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`RTM API HTTP ${response.status} on ${path.split('?')[0]}`);
  }
  return response.json();
}

async function cached(key, loader) {
  const hit = catalogCache.get(key);
  if (hit && Date.now() - hit.at < CATALOG_TTL_MS) {
    return hit.value;
  }
  const value = await loader();
  catalogCache.set(key, { at: Date.now(), value });
  return value;
}

/**
 * Every line of the network: `[{ ref, code, name, mode, color }]`.
 * `ref` is the stable RTM id (`RTM:LNE:116`), `code` the public one (`M1`).
 */
export function fetchLines() {
  return cached('lines', async () => {
    const lists = await Promise.all(
      TRANSPORT_MODES.map(async (mode) => {
        const body = await getJson(`getLines/${mode}`);
        return Object.values(body?.data ?? {}).map((line) => ({
          ref: String(line.id),
          code: String(line.PublicCode ?? '').trim(),
          name: String(line.name ?? '').trim(),
          mode,
          color: line.color ?? null,
        }));
      }),
    );
    return lists.flat();
  });
}

/** The directions of a line: `[{ ref, direction, destination }]`. */
export function fetchRoutes(lineRef) {
  return cached(`routes:${lineRef}`, async () => {
    const body = await getJson(`getRoutes/${encodeURIComponent(lineRef)}`);
    return Object.values(body?.data ?? {}).map((route) => ({
      ref: String(route.refNEtex),
      direction: String(route.DirectionRef),
      destination: String(route.DirectionStations ?? '').trim(),
    }));
  });
}

/** The stops of one direction, in travel order: `[{ ref, name }]`. */
export function fetchStops(routeRef) {
  return cached(`stops:${routeRef}`, async () => {
    const body = await getJson(`getStations/${encodeURIComponent(routeRef)}`);
    return (Array.isArray(body?.data) ? body.data : []).map((stop) => ({
      ref: String(stop.StopRef ?? stop.refNEtex),
      name: String(stop.Name ?? '').trim(),
    }));
  });
}

/**
 * The next departures of one line, in one direction, at one stop — sorted,
 * departed vehicles dropped. See parseDepartures for the shape.
 */
export async function fetchDepartures({ lineRef, direction, stopRef }) {
  const query = new URLSearchParams({ lineRef, direction, pointRef: stopRef });
  return parseDepartures(await getJson(`getReelTime?${query}`));
}

// "Europe/Paris" offset of an instant, as `+01:00`: only needed when the API
// answer carries no usable `dateReturn` (it always did so far).
function parisOffset(instant) {
  const name = dateFormatter('en-US', {
    timeZone: 'Europe/Paris',
    timeZoneName: 'longOffset',
  })
    .formatToParts(instant)
    .find((part) => part.type === 'timeZoneName').value;
  return name === 'GMT' ? '+00:00' : name.slice(3);
}

function parisDate(instant) {
  // en-CA formats as YYYY-MM-DD.
  return dateFormatter('en-CA', { timeZone: 'Europe/Paris' }).format(instant);
}

/**
 * The reference instant of an answer: its date (Marseille calendar day), its
 * UTC offset and the instant itself. RTM gives the departure hours as local
 * wall-clock times ("12:24:10"), so they only mean something next to it.
 */
function referenceOf(dateReturn) {
  const match = /^(\d{4}-\d{2}-\d{2})T[\d:.]+(Z|[+-]\d{2}:\d{2})$/.exec(dateReturn ?? '');
  if (match) {
    return { date: match[1], offset: match[2], at: Date.parse(dateReturn) };
  }
  const now = new Date();
  return { date: parisDate(now), offset: parisOffset(now), at: now.getTime() };
}

// "9:05" or "09:05:00" → "09:05:00"; anything else → null.
function normalizeHour(raw) {
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(String(raw ?? '').trim());
  if (!match) {
    return null;
  }
  return `${match[1].padStart(2, '0')}:${match[2]}:${match[3] ?? '00'}`;
}

/**
 * Turn a wall-clock hour of the answer into an instant. Around midnight the
 * hour ("HH:MM:SS") may belong to the next day (23:58 → "00:05") or, rarely, to the
 * previous one: the nearest candidate to the reference wins.
 */
export function departureInstant(hour, reference) {
  if (!hour) {
    return null;
  }
  let at = Date.parse(`${reference.date}T${hour}${reference.offset}`);
  if (Number.isNaN(at)) {
    return null;
  }
  if (at - reference.at < -DAY_MS / 2) {
    at += DAY_MS;
  } else if (at - reference.at > DAY_MS / 2) {
    at -= DAY_MS;
  }
  return at;
}

/**
 * Parse a getReelTime answer into `[{ at, time, destination, line, realTime }]`:
 * `at` in epoch milliseconds, `time` the "HH:MM" shown at the stop,
 * `realTime` false for a timetable (not monitored) departure.
 */
export function parseDepartures(body) {
  const reference = referenceOf(body?.dateReturn);
  const list = Array.isArray(body?.data?.temps_reel) ? body.data.temps_reel : [];
  return list
    .map((item) => {
      const hour = normalizeHour(item?.DepartureTime?.Hour);
      const at = departureInstant(hour, reference);
      if (at === null) {
        return null;
      }
      return {
        at,
        time: hour.slice(0, 5),
        destination: String(item.DestinationName ?? '').trim(),
        line: String(item.PublishedLineName ?? '').trim(),
        realTime: item?.DepartureTime?.Monitored === true,
      };
    })
    .filter((departure) => departure && departure.at >= reference.at - DEPARTED_GRACE_MS)
    .sort((a, b) => a.at - b.at);
}

/** Plain text of an alert body (RTM sends HTML). */
export function stripHtml(html) {
  return String(html ?? '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}

/**
 * The traffic alerts of the day: `[{ id, title, period, category, lines, text }]`,
 * `lines` being the public codes of the affected lines (`['B4', 'B5']`).
 */
export async function fetchAlerts() {
  const body = await getJson('getAlertes/FR/All');
  const list = Array.isArray(body?.data?.AlertesToday) ? body.data.AlertesToday : [];
  return list.map((alert) => ({
    id: String(alert.ItemIdentifier ?? alert.InfoMessageIdentifier ?? alert.MessageA),
    title: String(alert.MessageA ?? '').trim(),
    period: String(alert.MessageC ?? '').trim(),
    category: String(alert.InfoChannelRef ?? '').trim(),
    lines: [
      ...new Set(
        (Array.isArray(alert.AffectedLine) ? alert.AffectedLine : [])
          .map((line) => String(line.PublicCode ?? '').trim())
          .filter(Boolean),
      ),
    ],
    text: stripHtml(alert.MessageD),
  }));
}
