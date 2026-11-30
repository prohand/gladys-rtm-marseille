# RTM Marseille

Next metro, tram and bus departures in Marseille

_Prochains passages des métros, trams et bus RTM à Marseille, dans Gladys Assistant._

One device per watched stop and direction (minutes before the next two departures), traffic
alerts, scene triggers and actions, and a dashboard widget. Data from the public RTM website: no
account needed. Not affiliated with RTM.

An external integration for [Gladys Assistant](https://gladysassistant.com), built with the official SDK [`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js) (`^0.16.1`), from the [official JavaScript template](https://github.com/GladysAssistant/integration-template-js).

## Install

From Gladys: **Integrations** → external integrations store → **RTM Marseille** → **Install**.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

## Develop

```bash
npm install
npm test
npm run lint
npm run format:check
```

Edit in the browser: https://github.dev/prohand/gladys-rtm-marseille · Open in a codespace: https://codespaces.new/prohand/gladys-rtm-marseille

The Docker image is published by the **Release** workflow as `ghcr.io/prohand/gladys-rtm-marseille:1.0.0`. SDK reference: [SDK README](https://github.com/GladysAssistant/integration-sdk-js#readme). Manifest and release process: [template README](https://github.com/GladysAssistant/integration-template-js#readme).

## License

[Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0)
