// -----------------------------------------------------------------------------
// Texts shown by the code (action messages, widget content), in the four
// languages of the manifest. Gladys picks the user's language from a
// multi-language object; `pick` does it where a plain string is needed.
// -----------------------------------------------------------------------------

export const LANGUAGES = ['en', 'fr', 'de', 'es'];

/** One language of a multi-language object, English as the fallback. */
export function pick(message, language) {
  return message[language] ?? message.en;
}

/** Build a multi-language object from a function of the language. */
export function each(build) {
  return Object.fromEntries(LANGUAGES.map((language) => [language, build(language)]));
}

const TEXTS = {
  noDeparture: { en: 'No departure', fr: 'Aucun passage', de: 'Keine Abfahrt', es: 'Sin salidas' },
  now: { en: 'now', fr: 'à quai', de: 'jetzt', es: 'ahora' },
  refresh: { en: 'Refresh', fr: 'Actualiser', de: 'Aktualisieren', es: 'Actualizar' },
  refreshed: {
    en: 'Departures refreshed.',
    fr: 'Passages actualisés.',
    de: 'Abfahrten aktualisiert.',
    es: 'Salidas actualizadas.',
  },
  nextDeparture: {
    en: 'Next departure',
    fr: 'Prochain passage',
    de: 'Nächste Abfahrt',
    es: 'Próxima salida',
  },
  followingDeparture: { en: 'Following', fr: 'Suivant', de: 'Danach', es: 'Siguiente' },
  noStop: {
    en: 'No stop yet: list your stops in the configuration, then add them from the Discovery tab.',
    fr: "Aucun arrêt : listez vos arrêts dans la configuration, puis ajoutez-les depuis l'onglet Découverte.",
    de: 'Noch keine Haltestelle: Haltestellen in der Konfiguration eintragen und im Tab „Erkennung“ hinzufügen.',
    es: 'Aún no hay paradas: indíquelas en la configuración y añádalas desde la pestaña Descubrimiento.',
  },
  unreachable: {
    en: 'RTM does not answer, retrying.',
    fr: 'RTM ne répond pas, nouvel essai en cours.',
    de: 'RTM antwortet nicht, neuer Versuch läuft.',
    es: 'RTM no responde, reintentando.',
  },
  noEntry: {
    en: 'Fill in the stops to watch first, e.g. "M1:Vieux-Port, T2:Arenc", then save.',
    fr: 'Renseignez d\'abord les arrêts à suivre, par ex. "M1:Vieux-Port, T2:Arenc", puis enregistrez.',
    de: 'Zuerst die Haltestellen eintragen, z. B. "M1:Vieux-Port, T2:Arenc", dann speichern.',
    es: 'Indique primero las paradas, p. ej. "M1:Vieux-Port, T2:Arenc", y guarde.',
  },
};

export function text(key) {
  return TEXTS[key];
}

/** "3 min", or "now" for a vehicle at the stop. */
export function formatMinutes(minutes, language) {
  return minutes <= 0 ? pick(TEXTS.now, language) : `${minutes} min`;
}

const PROBLEMS = {
  missing_stop: (entry) => ({
    en: `"${entry.line}": add the stop name, e.g. ${entry.line}:Vieux-Port.`,
    fr: `« ${entry.line} » : ajoutez le nom de l'arrêt, par ex. ${entry.line}:Vieux-Port.`,
    de: `„${entry.line}“: Haltestellennamen ergänzen, z. B. ${entry.line}:Vieux-Port.`,
    es: `"${entry.line}": añada el nombre de la parada, p. ej. ${entry.line}:Vieux-Port.`,
  }),
  unknown_line: (entry) => ({
    en: `Unknown line "${entry.line}".`,
    fr: `Ligne « ${entry.line} » inconnue.`,
    de: `Unbekannte Linie „${entry.line}“.`,
    es: `Línea "${entry.line}" desconocida.`,
  }),
  terminus_only: (entry) => ({
    en: `"${entry.stop}" is the terminus of line ${entry.line}: no departure from it.`,
    fr: `« ${entry.stop} » est le terminus de la ligne ${entry.line} : aucun départ.`,
    de: `„${entry.stop}“ ist die Endhaltestelle der Linie ${entry.line}: keine Abfahrt.`,
    es: `"${entry.stop}" es la terminal de la línea ${entry.line}: no hay salidas.`,
  }),
  unknown_stop: (entry) => ({
    en: `No stop "${entry.stop}" on line ${entry.line}.`,
    fr: `Pas d'arrêt « ${entry.stop} » sur la ligne ${entry.line}.`,
    de: `Keine Haltestelle „${entry.stop}“ auf Linie ${entry.line}.`,
    es: `No hay parada "${entry.stop}" en la línea ${entry.line}.`,
  }),
};

/** Message of the check_stops action: what was found, what was not. */
export function checkStopsMessage(labels, problems) {
  return each((language) => {
    const found = {
      en: `${labels.length} stop(s) found: ${labels.join('; ')}. Add them from the Discovery tab.`,
      fr: `${labels.length} arrêt(s) trouvé(s) : ${labels.join(' ; ')}. Ajoutez-les depuis l'onglet Découverte.`,
      de: `${labels.length} Haltestelle(n) gefunden: ${labels.join('; ')}. Im Tab „Erkennung“ hinzufügen.`,
      es: `${labels.length} parada(s) encontrada(s): ${labels.join('; ')}. Añádalas desde la pestaña Descubrimiento.`,
    };
    const none = {
      en: 'No stop found.',
      fr: 'Aucun arrêt trouvé.',
      de: 'Keine Haltestelle gefunden.',
      es: 'No se encontró ninguna parada.',
    };
    const parts = [pick(labels.length > 0 ? found : none, language)];
    for (const problem of problems) {
      parts.push(pick(PROBLEMS[problem.reason](problem.entry), language));
    }
    return parts.join(' ');
  });
}

/** Message of the find_stops action: the stops of each direction of a line. */
export function lineStopsMessage(description, code) {
  if (!description) {
    return PROBLEMS.unknown_line({ line: String(code ?? '').toUpperCase() });
  }
  const { line, directions } = description;
  return each((language) => {
    const towards = { en: 'Towards', fr: 'Vers', de: 'Richtung', es: 'Hacia' };
    const parts = directions.map(
      (direction) =>
        `${pick(towards, language)} ${direction.destination}: ${direction.stops.join(', ')}.`,
    );
    return [`${line.code} (${line.name}).`, ...parts].join(' ');
  });
}
