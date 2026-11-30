// -----------------------------------------------------------------------------
// A fake RTM API for the tests: answers like api.rtm.fr (shapes copied from
// real answers, trimmed), so the tests never touch the network.
//
//   const rtm = mockRtm(t);            // replaces globalThis.fetch for this test
//   rtm.departures['116-1-00002285'] = ['12:24:10', '12:27:10'];
//   rtm.now = '2026-11-30T12:22:44+01:00';
// -----------------------------------------------------------------------------

import { clearCatalogCache } from '../src/rtm.js';

const LINES = {
  metro: {
    'RTM:LNE:116': {
      id: 'RTM:LNE:116',
      PublicCode: 'M1',
      name: 'La Rose - La Fourragère',
      color: '#009FE3',
      sqliType: 'metro',
    },
  },
  tram: {
    'RTM:LNE:47': {
      id: 'RTM:LNE:47',
      PublicCode: 'T2',
      name: 'Arenc Euroméditerranée - La Blancarde',
      color: '#F4E718',
      sqliType: 'tram',
    },
  },
  bus: {
    'RTM:LNE:139': {
      id: 'RTM:LNE:139',
      PublicCode: 'B1',
      name: 'Castellane - Campus de Luminy',
      color: '#00A0E0',
      sqliType: 'bus',
    },
  },
};

const ROUTES = {
  'RTM:LNE:116': [
    { ref: 'RTM:RTE:9000116RTMA', direction: '1', destination: 'La Fourragère' },
    { ref: 'RTM:RTE:9000116RTMR', direction: '2', destination: 'La Rose' },
  ],
  'RTM:LNE:47': [
    { ref: 'RTM:RTE:9000047RTMA', direction: '1', destination: 'La Blancarde' },
    { ref: 'RTM:RTE:9000047RTMR', direction: '2', destination: 'Arenc Le Silo' },
  ],
  'RTM:LNE:139': [
    { ref: 'RTM:RTE:9000139RTMA', direction: '1', destination: 'Campus de Luminy' },
    { ref: 'RTM:RTE:9000139RTMR', direction: '2', destination: 'Castellane' },
  ],
};

const M1_STOPS = [
  ['00002275', 'La Rose'],
  ['00002283', 'Saint-Charles'],
  ['00002285', 'Vieux-Port'],
  ['00002287', 'Castellane'],
  ['00003493', 'La Fourragère'],
];

const STOPS = {
  'RTM:RTE:9000116RTMA': M1_STOPS,
  'RTM:RTE:9000116RTMR': [...M1_STOPS].reverse(),
  'RTM:RTE:9000047RTMA': [
    ['00001001', 'Arenc Le Silo'],
    ['00001002', 'Euroméditerranée Gantès'],
    ['00001003', 'La Blancarde'],
  ],
  'RTM:RTE:9000047RTMR': [
    ['00001003', 'La Blancarde'],
    ['00001012', 'Euroméditerranée Gantès'],
    ['00001001', 'Arenc Le Silo'],
  ],
  'RTM:RTE:9000139RTMA': [
    ['00003773', 'Castellane'],
    ['00001494', 'Prado Dupré'],
    ['00003780', 'Campus de Luminy'],
  ],
  'RTM:RTE:9000139RTMR': [
    ['00003780', 'Campus de Luminy'],
    ['00001495', 'Prado Dupré'],
    ['00003774', 'Castellane'],
  ],
};

export const SAMPLE_ALERT = {
  ItemIdentifier: 'd2285217412601608135-3',
  InfoChannelRef: 'Perturbation',
  MessageA: 'Bus B1 : travaux boulevard Michelet',
  MessageC: 'Du lundi 30 novembre au vendredi 4 décembre, de 21h00 à 06h00',
  MessageD: '<p>Les arrêts <b>Prado Dupré</b> ne sont pas desservis.<br>Merci.</p>',
  AffectedLine: [{ PublicCode: 'B1', Line: 'RTM:LNE:139' }],
};

// The `dateReturn` RTM stamps its answers with: the (mocked) current time in
// Marseille, winter time like `now`.
function parisNow() {
  return `${new Date(Date.now() + 3600 * 1000).toISOString().slice(0, 19)}+01:00`;
}

function json(body) {
  return { ok: true, status: 200, json: async () => body };
}

/**
 * Replace `fetch` for one test with a fake api.rtm.fr. Returns the knobs:
 * `now` (where startApp freezes the clock), `departures` (platform id →
 * hours), `alerts` (raw AlertesToday), `down` (every call fails), `calls`.
 */
export function mockRtm(t) {
  clearCatalogCache();
  const rtm = {
    now: '2026-11-30T12:22:44+01:00',
    departures: {},
    alerts: [],
    down: false,
    calls: [],
  };
  t.mock.method(globalThis, 'fetch', async (input) => {
    const url = new URL(String(input));
    rtm.calls.push(url.pathname + url.search);
    if (rtm.down) {
      throw new Error('getaddrinfo ENOTFOUND api.rtm.fr');
    }
    const path = decodeURIComponent(url.pathname.replace(/^\/front\//, ''));
    let match;
    if ((match = /^getLines\/(\w+)$/.exec(path))) {
      return json({ data: LINES[match[1]] ?? {}, returnCode: 200 });
    }
    if ((match = /^getRoutes\/(.+)$/.exec(path))) {
      const routes = Object.fromEntries(
        (ROUTES[match[1]] ?? []).map((route) => [
          route.ref,
          {
            refNEtex: route.ref,
            DirectionRef: route.direction,
            DirectionStations: route.destination,
            lineRef: match[1],
          },
        ]),
      );
      return json({ data: routes, returnCode: 200 });
    }
    if ((match = /^getStations\/(.+)$/.exec(path))) {
      const stops = (STOPS[match[1]] ?? []).map(([id, name]) => ({
        StopRef: `RTM:PNT:${id}`,
        refNEtex: `RTM:PNT:${id}`,
        Name: name,
      }));
      return json({ data: stops, returnCode: 200 });
    }
    if (path === 'getReelTime') {
      const line = url.searchParams.get('lineRef').split(':').pop();
      const stop = url.searchParams.get('pointRef').split(':').pop();
      const key = `${line}-${url.searchParams.get('direction')}-${stop}`;
      const temps = (rtm.departures[key] ?? []).map((hour) => ({
        DepartureTime: { Hour: hour, Monitored: true },
        ReelHour: true,
        PublishedLineName: 'M1',
        DestinationName: 'La Fourragère',
      }));
      return json({ data: { temps_reel: temps }, returnCode: 200, dateReturn: parisNow() });
    }
    if (path === 'getAlertes/FR/All') {
      return json({ data: { AlertesToday: rtm.alerts, AlertesComing: [] }, returnCode: 200 });
    }
    return { ok: false, status: 404, json: async () => ({}) };
  });
  return rtm;
}

/** The Date.now() matching a `dateReturn`, to freeze the clock on it. */
export function instant(iso) {
  return Date.parse(iso);
}

/**
 * Start the integration on the SDK's fake Gladys with a fake RTM: connects
 * (which publishes the discovered stops) and creates them as the user would
 * when `create` is true, after setting the `departures` RTM announces
 * (platform id → hours, read as soon as a stop is created). The clock (and the alert timer) is frozen on
 * `rtm.now`: move it with `t.mock.timers.tick(ms)`.
 */
export async function startApp(t, { config = {}, create = true, departures = {} } = {}) {
  const rtm = mockRtm(t);
  Object.assign(rtm.departures, departures);
  t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: instant(rtm.now) });
  const { createFakeGladys } = await import('@gladysassistant/integration-sdk/testing');
  const { createApp } = await import('../src/app.js');
  const gladys = createFakeGladys({ config: { stops: 'M1:Vieux-Port', ...config } });
  const app = createApp(gladys);
  await gladys.connect();
  t.after(() => gladys.disconnect());
  if (create) {
    for (const device of gladys.fake.discoveredDevices) {
      await gladys.fake.deviceCreated(device);
    }
  }
  return { gladys, rtm, app };
}

/** The platform id of a device external id ("…:rtm-stop:116-1-00002285" → "116-1-00002285"). */
export function platformIdOf(externalId) {
  return externalId.split(':').pop();
}
