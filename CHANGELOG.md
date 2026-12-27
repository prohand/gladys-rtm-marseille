# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.2] - 2026-12-27

### Fixed

- Memory growth: the date formatters are now reused instead of being created again for every date, which could fill the memory of the container over time.

## [1.1.1] - 2026-12-22

### Fixed

- An error of Gladys right after the connection (restart, too many requests) no
  longer stops the integration.

## [1.1.0] - 2026-11-30

### Added

- First version of the RTM Marseille integration, created from the Gladys JavaScript template.
- Stops to watch as `line:stop` pairs (`M1:Vieux-Port, T2:Arenc`), published in the Discovery tab
  as one device per line, direction and stop.
- Minutes before the next and the following departure, and the time of the next one, read from
  the public RTM API (real time when available).
- "Departure soon" and "Traffic alert" scene triggers, "Get the next departures" scene action and
  "Next departures" dashboard widget.
- "Check the stops" and "List the stops of a line" buttons in the Configuration screen.
- Documentation in English, French, German and Spanish, and a cover image.

### Changed

- `@gladysassistant/integration-sdk` checked at its latest version (0.16.1).

### Removed

- The example devices, weather driver and widget of the template.

[Unreleased]: https://github.com/prohand/gladys-rtm-marseille/compare/v1.1.2...HEAD
[1.1.2]: https://github.com/prohand/gladys-rtm-marseille/compare/v1.1.1...v1.1.2
[1.1.1]: https://github.com/prohand/gladys-rtm-marseille/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/prohand/gladys-rtm-marseille/releases/tag/v1.1.0
