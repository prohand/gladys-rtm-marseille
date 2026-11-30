// -----------------------------------------------------------------------------
// Manifest actions: the buttons of the Configuration screen (`actions` field of
// gladys-assistant-integration.json). index.js registers each entry with
// `gladys.onAction(key, ...)`; the resolved message is shown under the button,
// a thrown error too.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { parseStopEntries } from './config.js';
import { describeLine } from './catalog.js';
import { watchLabel } from './devices/stop.js';
import { checkStopsMessage, lineStopsMessage, text } from './i18n.js';

const logger = createLogger({ name: 'actions' });

export const ACTIONS = {
  // Resolve the configured stops against RTM and publish them, saying what
  // was found and which entries RTM does not know.
  async check_stops(ctx) {
    const entries = parseStopEntries(ctx.config.stops);
    if (entries.length === 0) {
      return text('noEntry');
    }
    logger.info(`Action check_stops <- ${entries.length} entries`);
    const { watches, problems } = await ctx.discover();
    return checkStopsMessage(watches.map(watchLabel), problems);
  },

  // List the directions and stops of a line, to write the entries right.
  async find_stops(_ctx, fields) {
    logger.info(`Action find_stops <- ${fields.line}`);
    return lineStopsMessage(await describeLine(fields.line), fields.line);
  },
};
