# RTM Marseille

The next metro, tram and bus departures of the RTM network (Marseille) in Gladys: the minutes before the next vehicle at your stops, the traffic alerts of your lines, scene triggers and a dashboard widget.

The data comes from the public RTM website (real time when RTM provides it, timetables otherwise). No account is needed, but the integration needs internet access.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **RTM Marseille** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

Open the **Configuration** tab of the integration:

- **Stops to watch**: `line:stop` pairs separated by commas, e.g. `M1:Vieux-Port, T2:Arenc, B1:Castellane, 82:Rond-Point du Prado`. Case and accents do not matter, and part of the name is enough (`T2:Arenc` finds "Arenc Euroméditerranée").
- **"Departure soon" threshold** (5 minutes by default): below it, the "Departure soon" trigger fires and the stop turns orange in the widget.
- **Refresh interval** (60 seconds by default, 30 at least).

Not sure of a stop name? The **List the stops of a line** button shows the stops of each direction of a line (`M1`, `T2`, `B1`, `82`...). The **Check the stops** button tells what was found and what was not.

Save, then open the **Discovery** tab: every stop shows up **once per direction**, e.g. "M1 Vieux-Port → La Fourragère" and "M1 Vieux-Port → La Rose". Add the ones you need. The direction ending at the stop (its terminus) is not offered: no vehicle leaves from there.

## Usage

Every added stop has three values:

- **Next departure**: minutes before the next departure;
- **Following departure**: minutes before the one after;
- **Next departure time**: time of the next departure (`12:24`), or `-` when none is announced (at night). The minutes then keep their last value.

## Scenes and dashboards

**Scene triggers**

- **Departure soon**: a vehicle leaves a watched stop in fewer minutes than the configured threshold. Fired once per vehicle. Filter: the stop. Variables: line, stop, destination, minutes before departure, departure time, real-time data or not.
- **Traffic alert**: RTM publishes a new disruption (works, demonstration, incident...) on a watched line. Filter: the line (`M1`...). Variables: line, title, period, category, details. The alerts already running when the integration starts are not fired again.

**Scene action**

- **Get the next departures**: reads the departures of a stop right away and hands them to the following actions of the scene — departure announced (yes/no), minutes and time of the next and following ones, line, stop, destination. For instance to say "next metro in 4 minutes" when you leave home.

**"Next departures" widget**

One row per stop with the next three departures (orange below the threshold), the traffic alerts of the shown lines and a **Refresh** button. Pick a stop in the widget settings to also show its two countdowns as large live tiles.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/prohand/gladys-rtm-marseille/issues).

This integration is neither developed nor endorsed by RTM.
