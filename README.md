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

![A custom panel](docs/screenshots/panel-page.jpg)

*A custom panel — your own pages built from any of the dashboard widgets: here, exchange rates, the daily checklist, world clocks, headlines and the UPS summary.*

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

## Server, widgets and panels

Beyond the home dashboard and the UPS page, the app has grown a small home-panel toolkit: live server monitoring, a notification inbox fed by webhooks, a page of glanceable widgets, and custom panels you can arrange yourself. Everything below is stored on the server (in the `data/` volume) unless noted, so every screen shows the same thing.

### Server monitoring

![Server page](docs/screenshots/server-page.jpg)

*The Server page — host CPU and memory, history, disks, the app's own processes, Docker containers and webhook-pushed live values.*

The **Server** page (top-bar button, plus a summary widget for panels) shows:

- **Host** — CPU and memory for the whole host, load average, uptime and memory available, with a rolling 30-minute CPU/memory history sampled every 5 seconds.
- **Network** — the app container's own traffic. Honest label: the host's other traffic is not visible from inside the container.
- **Disks** — the filesystems visible to the app.
- **App processes** — the top processes inside the app's own container; the host's other processes are not visible from here.
- **Docker** — the host's containers via the mounted Docker socket, with guarded start/stop/restart. The dashboard's own container cannot be stopped or restarted from here.
- **Live values** — the latest values pushed in through the webhook endpoint (below), one tile per key.

### Notifications and webhooks

The top-bar bell is a shared notification inbox (unread badge, mark-read, clear-all). UPS mains-lost and mains-restored events post into it automatically, and any script or machine on the network can post with one curl:

```sh
# A notification in the inbox
curl -X POST http://localhost:3010/api/v1/hooks/notify \
  -H 'Content-Type: application/json' \
  -d '{"title":"Backup finished","body":"Nightly backup completed","level":"info"}'

# A live value tile on the Server page (the same key overwrites)
curl -X POST http://localhost:3010/api/v1/hooks/value \
  -H 'Content-Type: application/json' \
  -d '{"key":"greenhouse.temp","label":"Greenhouse","value":21.4,"unit":"°C"}'
```

An optional shared token can be set under **Settings → Webhooks**; once set, the two POST endpoints require it as an `x-webhook-token` header (or `?token=…`). Only the token's SHA-256 hash is stored, and the API never returns the token itself. While no token is set the endpoints are open — the Settings card says so plainly.

### Automation rules

Three per-screen rules live under **Settings → Automation** (stored in the browser's localStorage, all on by default):

- **Show the UPS page when mains fails** — jump to the UPS page once per outage, with a toast. If a drawer or modal is open the screen is not yanked away; only the toast shows.
- **Toast new alerts** — a new alert-level notification shows a toast; tapping it opens the inbox.
- **Warn when the battery runs low** — while on battery, warn once per outage when the charge drops below 30%.

### Widgets

The **Widgets** page collects small self-contained cards:

![Widgets page](docs/screenshots/widgets-page.jpg)

*The Widgets page — timers, planner, clocks, sky, air, rates and headlines.*

- **Timers** — Pomodoro, Quick timer, Stopwatch, Countdown.
- **Planner** — a Daily checklist (checks reset each morning) and a Sticky note, both stored on the server so every screen shares them.
- **Clocks & sky** — World clocks (zones stored on the server; the defaults are Tokyo and Kathmandu), a Word clock, Time progress (day/week/month/year bars), and Sun & moon (sunrise, sunset and moon phase from local solar/lunar math — no API key).
- **Info** — Air quality, Exchange rates (what ¥100 is worth in NPR, USD and EUR), and Headlines (an RSS feed — BBC News by default — plus a Hacker News tab).

Air quality and Sun & moon use the location from the weather settings; until a location is set they show a "set your location" state.

### Panels

**Panels** are custom pages you build from any of the 22 widgets (the widget pack above, the UPS and Server summaries, Live values, and the home dashboard's Clock, Weather and Calendar cards). Open Panels from the top bar, choose **Edit**, then add, remove, reorder and resize tiles (widths from a quarter row to the full row), and add, rename or delete pages. The layout is stored on the server, so a panel you arrange on your phone looks the same on the wall tablet.

### Wake-on-LAN

Save the devices you want to wake (name + MAC address) and tap **Wake**. The server builds the standard 102-byte magic packet and broadcasts it on UDP ports 9 and 7. One deployment note: a broadcast sent from inside the app's Docker bridge network never reaches the physical LAN (the host consumes its own subnet's directed broadcast), so wakes are sent from a short-lived helper container on the host network using the app's own image; the direct send remains as a fallback. Set `WOL_BROADCAST` to your LAN's directed broadcast (the Compose file uses `192.168.0.255`). Waking a real PC still needs Wake-on-LAN enabled in that PC's BIOS/NIC settings.

### AI sessions

A read-only view of the host's tmux sessions — which sessions exist, what each pane is running, when it was last active, and a tail of any pane's output. It is how the dashboard keeps an eye on long-running CLI agents on the server (the household's Antigravity CLI session and Muse's own `muse` session both appear here). The app reads the host's tmux socket, bind-mounted by Compose; it cannot type into or control the sessions. There is deliberately no quota display: no honest local source for agent quotas exists, so the widget shows live sessions only.

### Camera

One camera, shown as a live frame card that refreshes every few seconds. Configure it on the card with either an RTSP URL (`rtsp://…`, frames grabbed with ffmpeg) or an HTTP snapshot URL (fetched directly). The URL usually carries credentials, so it is treated like the UPS password: stored only in the data volume, used only server-side, and the API returns just a masked summary (scheme and host — path and credentials hidden).

### API

The endpoints added by these features:

| Endpoint | Purpose |
| --- | --- |
| `GET /api/v1/system/stats` | Host stats snapshot + 30-minute history (process list is container-scoped) |
| `GET /api/v1/system/docker` | Docker containers via the host socket |
| `POST /api/v1/system/docker/:id/action` | Start/stop/restart a container (the app's own container is guarded) |
| `POST /api/v1/hooks/notify` | Create a notification from any script |
| `POST /api/v1/hooks/value` | Push a live value tile |
| `GET /api/v1/hooks/values` | Current pushed values |
| `GET` / `PUT /api/v1/webhooks/settings` | Webhook token state (set/clear; only the hash is stored) |
| `GET /api/v1/notifications` | Notification inbox |
| `POST /api/v1/notifications/:id/read` | Mark one notification read |
| `POST /api/v1/notifications/read-all` | Mark all notifications read |
| `DELETE /api/v1/notifications` | Clear the inbox |
| `GET /api/v1/widgets/planner` | Checklist, note and widget preferences |
| `PUT /api/v1/widgets/planner/checklist` | Save the checklist |
| `PUT /api/v1/widgets/planner/note` | Save the sticky note |
| `PUT /api/v1/widgets/planner/prefs` | Save widget preferences (e.g. clock zones) |
| `GET /api/v1/widgets/air-quality` | Air quality for the weather location |
| `GET /api/v1/widgets/rates` | Exchange rates |
| `GET /api/v1/widgets/news` | Headlines (RSS / Hacker News) |
| `GET` / `PUT /api/v1/layout` | Panel layout document |
| `GET` / `POST /api/v1/wol/devices` | Wake-on-LAN devices |
| `DELETE /api/v1/wol/devices/:id` | Remove a WoL device |
| `POST /api/v1/wol/devices/:id/wake` | Send the magic packet |
| `GET /api/v1/ai/sessions` | Host tmux sessions |
| `GET /api/v1/ai/sessions/:session/pane` | Tail of one pane's output |
| `GET` / `PUT` / `DELETE /api/v1/camera/settings` | Camera settings (masked) |
| `GET /api/v1/camera/frame` | Latest camera frame (JPEG) |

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
