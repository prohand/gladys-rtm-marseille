// -----------------------------------------------------------------------------
// From what the user typed ("M1:Vieux-Port") to the RTM ids of the stops.
//
// A line has two directions, and RTM lists the stops of each one: an entry
// becomes one watch per direction serving a stop of that name. The match
// ignores case, accents and punctuation ("vieux port" finds "Vieux-Port"); an
// exact name wins over the names that only contain it ("Castellane" does not
// also pick "Castellane Prado"). The last stop of a direction is its terminus:
// vehicles arrive there, none departs, so that direction is left out.
// -----------------------------------------------------------------------------

import { fetchLines, fetchRoutes, fetchStops } from './rtm.js';
import { platformIdOf } from './devices/stop.js';

/** Comparable form of a stop name: lower case, no accent, no punctuation. */
export function normalizeName(name) {
  return String(name ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** The stops of a list matching a query, exact names first. */
export function matchStops(stops, query) {
  const wanted = normalizeName(query);
  if (!wanted) {
    return [];
  }
  const exact = stops.filter((stop) => normalizeName(stop.name) === wanted);
  if (exact.length > 0) {
    return exact;
  }
  return stops.filter((stop) => normalizeName(stop.name).includes(wanted));
}

/** The line of a public code ("m1" → M1), or undefined. */
export async function findLine(code) {
  const wanted = String(code ?? '')
    .trim()
    .toUpperCase();
  const lines = await fetchLines();
  return lines.find((line) => line.code.toUpperCase() === wanted);
}

/**
 * Resolve the parsed `stops` entries into watches. Never throws for a typo:
 * the entries RTM does not know are listed in `problems` (`{ entry, reason }`,
 * reason `missing_stop` | `unknown_line` | `unknown_stop` | `terminus_only`),
 * so one bad entry does not hide the others. A network failure does throw.
 */
export async function resolveWatches(entries) {
  const watches = [];
  const problems = [];
  const seen = new Set();
  for (const entry of entries) {
    if (!entry.stop) {
      problems.push({ entry, reason: 'missing_stop' });
      continue;
    }
    const line = await findLine(entry.line);
    if (!line) {
      problems.push({ entry, reason: 'unknown_line' });
      continue;
    }
    let found = 0;
    let terminus = 0;
    for (const route of await fetchRoutes(line.ref)) {
      const stops = await fetchStops(route.ref);
      for (const stop of matchStops(stops, entry.stop)) {
        if (stop === stops.at(-1)) {
          terminus += 1;
          continue;
        }
        const watch = {
          lineRef: line.ref,
          lineCode: line.code,
          mode: line.mode,
          direction: route.direction,
          destination: route.destination,
          stopRef: stop.ref,
          stopName: stop.name,
        };
        const platformId = platformIdOf(watch);
        if (platformId && !seen.has(platformId)) {
          seen.add(platformId);
          watches.push(watch);
          found += 1;
        }
      }
    }
    if (found === 0) {
      problems.push({ entry, reason: terminus > 0 ? 'terminus_only' : 'unknown_stop' });
    }
  }
  return { watches, problems };
}

/**
 * The directions and stops of a line, to help the user write the entries:
 * `{ line, directions: [{ destination, stops: [names] }] }`, or null for an
 * unknown line.
 */
export async function describeLine(code) {
  const line = await findLine(code);
  if (!line) {
    return null;
  }
  const directions = [];
  for (const route of await fetchRoutes(line.ref)) {
    const stops = await fetchStops(route.ref);
    directions.push({ destination: route.destination, stops: stops.map((stop) => stop.name) });
  }
  return { line, directions };
}
