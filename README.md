# TECHSHAN-HOME

A self-hosted responsive home dashboard built with Svelte, Vite, Fastify, and shared Zod contracts.

## Screenshots

Captured from the running container image.

![Dashboard overview](docs/screenshots/dashboard.jpg)

*Desktop dashboard: live clock, JMA + Open-Meteo weather, calendar panel, and the photo stage.*

![Connection details popover](docs/screenshots/connection-popover.jpg)

*The top-bar connection indicator reads live device network state: browser connectivity, Network Information API estimates, and a dashboard-server health probe.*

![Settings drawer](docs/screenshots/settings.jpg)

*Settings drawer for shared weather, Google Calendar, Immich, and **brand name/logo**.*

<p>
  <img src="docs/screenshots/mobile.jpg" alt="TECHSHAN-HOME on a phone" width="320" />
</p>

*The same dashboard on a phone.*

![UPS / inverter dashboard](docs/screenshots/ups-page.jpg)

*UPS / inverter dashboard — live power flow, battery, history, outage log and controls.*

## Current implementation

The dashboard follows the photo-first reference with a live local clock, responsive weather and calendar panels, an Immich photo stage, and a Settings drawer. Weather uses Open-Meteo forecasts globally. For Japan, current temperature, humidity, and recent rainfall come from the nearest Japan Meteorological Agency (JMA) observation station, and rain outlook comes from the JMA local forecast. Google Calendar supports read-only OAuth, calendar selection, and a shared event cache. Immich supports server URL and API-key setup in Settings, encrypted key storage, album selection, and a same-origin thumbnail slideshow. **Branding settings let you set a custom dashboard name and upload a logo (PNG/JPEG/WebP, up to 2 MB) shared across every screen.** The server refreshes weather and Immich photo metadata every 10 minutes and calendar events every 5 minutes. Device location uses BigDataCloud in the browser to label the forecast with a city name.

Swagger UI is available at `/api/docs/` when the API server is running. It publishes the generated OpenAPI document at `/api/docs/json` and `/api/docs/yaml`.

Full user authentication, setup protection, and SQLite storage remain planned work from `system-design.md`. Do not expose this early dashboard publicly until authentication and authorization have been implemented.

## UPS / Inverter Dashboard

The dashboard monitors and controls a UPS/inverter connected to the host through [Network UPS Tools (NUT)](https://networkupstools.org/). A dedicated UPS page shows live state refreshed every second, and a compact widget on the home dashboard shows the headline status (state, battery, load) at a glance.

![UPS widget on the home dashboard](docs/screenshots/ups-home-widget.jpg)

*The UPS mini widget on the home dashboard.*

### Features

- **Live status and power flow** — a grid → inverter → load diagram with the battery bank, showing whether the load is running on mains or on battery and what the inverter is doing.
- **Readings** — input and output voltage, output frequency, and load in percent, watts, and VA.
- **Battery** — charge ring with battery voltage, estimated runtime, and state (charging, discharging).
- **History** — input/output voltage and load charts stored on the server, with 24H / 7D / 30D ranges.
- **Outage log and stats** — every mains failure with duration and battery drop, plus totals (outages, backup time). Mains sags are also detected from the driver's latching fault-voltage value.
- **Events** — an activity log of state changes, alarms, and every control sent.
- **Status flags** — bypass active, AVR trim/boost, battery test running, shutdown pending, and device alarms, surfaced from the UPS status bits.
- **Controls with verified feedback** — beeper toggle, battery test, load on/off, and guarded shutdown actions (return on mains, stay off, cancel pending shutdown). Commands on this class of hardware are fire-and-forget, so the UI confirms each action by watching the device status change rather than trusting the command result.
- **Automation** — a weekly scheduled battery self-test, plus shutdown and restart timers.
- **UPS settings (dashboard)** — low-battery threshold, an auto-shutdown toggle, and the battery voltage low/high values used for the charge estimate.
- **Device settings (stored on the UPS itself)** — shutdown delay (`ups.delay.shutdown`), restart delay (`ups.delay.start`), and driver debug level, written to the device through NUT `SET VAR` and read back to confirm.

The dashboard never shuts the host down itself: the host's NUT `upsmon` service performs the actual safe server shutdown on low battery, and the dashboard only reports that it is armed.

### Connecting to the UPS

Open **Settings → UPS Connection** and choose how the dashboard reaches NUT:

- **This server (USB)** — the `upsd` running on the same host as the dashboard (in the container it reaches the host through `host.docker.internal`).
- **Network / Remote** — any NUT server reachable over the network. Enter host, port (default 3493), and the UPS name, or use **Detect** to list the UPS names the server offers (`LIST UPS`). **Test connection** performs a real login and returns a live status summary before anything is saved; **Save & connect** switches the live connection without restarting the container.

![UPS Connection settings](docs/screenshots/ups-connection-settings.jpg)

*Settings → UPS Connection: local USB or any network NUT server, with detect and test before saving.*

The motivating setup is a dashboard in one home watching a UPS in another: run the dashboard in Japan and point it at the NUT server in a family home in Nepal over Tailscale or another VPN — no port forwarding, nothing exposed publicly. The password is encrypted at rest with AES-256-GCM alongside the other dashboard secrets, and the API only ever reports whether a password is set, never the password itself. If nothing is saved in Settings, the connection falls back to the `NUT_HOST`, `NUT_PORT`, `NUT_UPS`, `NUT_USER`, and `NUT_PASSWORD` environment variables.

### Setup

1. Install NUT 2.8 or newer on the host and configure the UPS in `ups.conf` (for Voltronic/Megatec units, the `nutdrv_qx` driver with the `voltronic-qs` protocol).
2. Create an `upsd` user for the dashboard with permission to read variables and send the instant commands you want to allow.
3. Make `upsd` reachable from the container: listen on all interfaces (`LISTEN 0.0.0.0 3493` in `upsd.conf`) and let the Compose service reach the host through `host.docker.internal` (already mapped in `compose.yaml`).
4. Start the stack with `docker compose up --build -d` as usual, then confirm the endpoint under **Settings → UPS Connection**.

### API

All UPS endpoints live under `/api/v1/ups/`:

| Endpoint | Purpose |
| --- | --- |
| `GET /status` | Live status snapshot |
| `GET /history` | Stored voltage/load history (`range` is `24h`, `7d`, or `30d`) |
| `GET /events` | Event log, outage records, and outage statistics |
| `POST /controls/:command` | Send an instant command (beeper, battery test, load, shutdown) |
| `GET` / `PUT /settings` | Dashboard UPS settings |
| `GET` / `PUT /device-settings` | Settings stored on the UPS itself (NUT variables) |
| `GET` / `PUT /automation` | Battery self-test schedule and automation state |
| `POST` / `DELETE /timers` | Start or cancel a shutdown/restart timer |
| `GET` / `PUT /connection` | Active NUT connection settings |
| `POST /connection/test` | Test a candidate connection without saving it |
| `POST /connection/detect` | List UPS names on a server (`LIST UPS`) |

### Notes for Voltronic / Megatec QS UPS owners (e.g. Prolink PRO3000SFCU)

Verified on a real Prolink PRO3000SFCU (3000 VA, 48 V external battery bank) by probing the device directly — several of these points contradict forum posts and vendor marketing:

- These units speak **only the QS protocol** via `nutdrv_qx` (`voltronic-qs`). Dozens of other commands from the wider Voltronic family (QPI, QPIGS, PI18, Modbus, …) are echoed back with no payload. There is no settings protocol; the vendor's ViewPower software offers monitoring only.
- **Load is a whole percent only** — 1% is about 30 W on a 3000 VA unit, so a router and a small server read as 0%. There is no finer load or current data available from the device. The dashboard shows "<30 W" instead of a misleading 0 W at 0% with the output active.
- The QS reply does carry a **latching fault voltage** (the worst mains sag seen) and status bits for bypass, AVR trim/boost, battery test, and shutdown-pending; the dashboard surfaces all of them.
- **`instcmd: FAILED` in the NUT log is misleading**: for beeper and battery-test commands it is a `nutdrv_qx` USB read-timeout quirk — the command *did* execute. Verify by watching the status change, not the return code; the dashboard's controls do exactly that.
- **Battery charge % is a linear estimate** between `battery.voltage.low` and `battery.voltage.high`; the driver defaults (41.6 V / 52.0 V) are guesses. Calibrate with real discharge data via the dashboard's UPS Settings. There is no temperature sensor — the device reports it as `--.-`.
- Driver tuning that helped responsiveness: `pollinterval = 1` and `pollfreq = 2` in `ups.conf`.
- **All outlets on the PRO3000SFCU are backup outlets.** There is no bypass outlet and no software bypass mode: `load.off` and the shutdown commands cut the output rather than passing mains through.
- NUT 2.8.6 adds a `cypress_drain_quirk` for this USB chip family (draining stale bytes held by the USB bridge). On 2.8.1 we observed no stale-data events.

## Development

Requires Node.js 24 or newer and Corepack. Install dependencies and start the web and API development servers:

```sh
corepack pnpm install
corepack pnpm dev
```

Run type checks, unit tests, and production builds:

```sh
corepack pnpm check
corepack pnpm test
corepack pnpm build
```

Run the whole CI pipeline locally (install, type check, tests, build, and the
container image build when Docker is installed):

```sh
corepack pnpm run ci
```

The Vite UI runs at `http://127.0.0.1:5173` and proxies `/api` requests to Fastify at `http://127.0.0.1:3000`.

### Google Calendar local setup

1. In Google Cloud, create a project, enable the Google Calendar API, configure the OAuth consent screen, and create an OAuth client with application type **Web application**.
2. Open TECHSHAN-HOME Settings and copy the displayed authorized redirect URI into the Google Cloud OAuth client.
3. Paste the OAuth client ID and secret into Google Calendar Settings and save. The server creates and protects its encryption key automatically.
4. Choose **Connect Google Calendar**, authorize the owner account, and select which calendars should appear.

The integration requests `calendar.calendarlist.readonly` and `calendar.events.readonly`. OAuth client settings and refresh tokens are encrypted with AES-256-GCM and stored in the ignored `data/` directory. Google Cloud still requires project and consent-screen setup outside the app. If the consent screen is in Testing mode, add the account as a test user; Google may expire test-mode refresh tokens. See [Google's web-server OAuth guide](https://developers.google.com/identity/protocols/oauth2/web-server) for the current consent and client setup requirements.

### Immich local setup

1. Create a read-only Immich API key with album and asset read permissions.
2. In TECHSHAN-HOME Settings, enter the Immich server URL and API key, then choose **Test connection**.
3. Select one or more albums and save the selection. The slideshow rotates through selected photos every 10 seconds.

The server encrypts the API key and writes it, its generated encryption key, album selection, and photo metadata cache in the ignored `data/` directory. The browser requests thumbnails from TECHSHAN-HOME; the Immich URL and API key remain server-side. Immich metadata refreshes every ten minutes. The local-only dashboard does not yet provide sign-in, so keep it on a trusted network until authentication is implemented. See the [Immich API documentation](https://api.immich.app/) for current endpoints and API-key permissions.

## Container

`docker compose up --build -d` builds the single-container app. Port 3000 is bound to localhost for an existing reverse proxy to route. The Compose file uses no `.env` file.
