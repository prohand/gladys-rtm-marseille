# RTM Marseille

Die nächsten Abfahrten von Metro, Tram und Bus des RTM-Netzes (Marseille) in Gladys: die Minuten bis zum nächsten Fahrzeug an Ihren Haltestellen, die Verkehrsmeldungen Ihrer Linien, Szenen-Auslöser und ein Dashboard-Widget.

Die Daten stammen von der öffentlichen RTM-Website (Echtzeit, wenn die RTM sie liefert, sonst Fahrplan). Es ist kein Konto nötig, die Integration braucht aber Internetzugang.

## Installation

1. In Gladys **Integrationen** öffnen, dann den Store der externen Integrationen.
2. Nach **RTM Marseille** suchen und auf **Installieren** klicken.
3. Warten, bis der Container gestartet ist: die Integration erscheint in der Liste.

## Konfiguration

Den Tab **Konfiguration** der Integration öffnen:

- **Verfolgte Haltestellen**: `Linie:Haltestelle`-Paare, durch Kommas getrennt, z. B. `M1:Vieux-Port, T2:Arenc, B1:Castellane, 82:Rond-Point du Prado`. Groß-/Kleinschreibung und Akzente sind egal, ein Teil des Namens genügt (`T2:Arenc` findet „Arenc Euroméditerranée“).
- **Schwelle „Abfahrt bald“** (standardmäßig 5 Minuten): darunter wird der Auslöser „Abfahrt bald“ ausgelöst und die Haltestelle im Widget orange.
- **Aktualisierungsintervall** (standardmäßig 60 Sekunden, mindestens 30).

Haltestellenname unklar? Die Schaltfläche **Haltestellen einer Linie anzeigen** listet die Haltestellen jeder Richtung einer Linie (`M1`, `T2`, `B1`, `82`…). Die Schaltfläche **Haltestellen prüfen** zeigt, was gefunden wurde und was nicht.

Speichern, dann den Tab **Erkennung** öffnen: jede Haltestelle erscheint **einmal pro Richtung**, z. B. „M1 Vieux-Port → La Fourragère“ und „M1 Vieux-Port → La Rose“. Die gewünschten hinzufügen. Die Richtung, die an der Haltestelle endet (Endhaltestelle), wird nicht angeboten: dort fährt kein Fahrzeug ab.

## Verwendung

Jede hinzugefügte Haltestelle hat drei Werte:

- **Next departure**: Minuten bis zur nächsten Abfahrt;
- **Following departure**: Minuten bis zur darauffolgenden Abfahrt;
- **Next departure time**: Zeit der nächsten Abfahrt (`12:24`), oder `-`, wenn keine angekündigt ist (nachts). Die Minuten behalten dann ihren letzten Wert.

## Szenen und Dashboards

**Szenen-Auslöser**

- **Abfahrt bald**: ein Fahrzeug fährt in weniger Minuten als der eingestellten Schwelle von einer verfolgten Haltestelle ab. Einmal pro Fahrzeug. Filter: die Haltestelle. Variablen: Linie, Haltestelle, Fahrtziel, Minuten bis zur Abfahrt, Abfahrtszeit, Echtzeitdaten oder nicht.
- **Verkehrsmeldung**: die RTM meldet eine neue Störung (Bauarbeiten, Demonstration, Vorfall…) auf einer verfolgten Linie. Filter: die Linie (`M1`…). Variablen: Linie, Titel, Zeitraum, Kategorie, Details. Beim Start bereits laufende Meldungen werden nicht erneut ausgelöst.

**Szenen-Aktion**

- **Nächste Abfahrten abrufen**: liest sofort die Abfahrten einer Haltestelle und gibt sie an die folgenden Aktionen der Szene weiter — Abfahrt angekündigt (ja/nein), Minuten und Zeit der nächsten und der darauffolgenden, Linie, Haltestelle, Fahrtziel. Zum Beispiel für die Ansage „nächste Metro in 4 Minuten“, wenn Sie das Haus verlassen.

**Widget „Nächste Abfahrten“**

Eine Zeile pro Haltestelle mit den nächsten drei Abfahrten (orange unter der Schwelle), die Verkehrsmeldungen der angezeigten Linien und eine Schaltfläche **Aktualisieren**. Wird in den Widget-Einstellungen eine Haltestelle gewählt, erscheinen ihre beiden Countdowns zusätzlich groß und live.

## Hilfe

Eine Frage oder ein Problem? Im [Forum der Gladys-Community](https://community.gladysassistant.com) fragen oder ein Issue im [GitHub-Repository](https://github.com/prohand/gladys-rtm-marseille/issues) eröffnen.

Diese Integration wird von der RTM weder entwickelt noch unterstützt.
