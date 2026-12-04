# LAN / Multi-Device Setup

Run the whole Parking System on one computer and use it from other devices (phones, tablets,
other PCs) on the **same Wi-Fi / local network**. Admin and regular users share the same app,
backend, SQLite database and Socket.IO server.

> Security: this is for a trusted **private** network only. Do not forward ports on your router
> or allow these ports on the Public firewall profile. Authentication and ADMIN authorization are
> unchanged; CORS stays an explicit allow-list.

## Architecture

```
Device A (browser)  ─┐
Device B (browser)  ─┼─►  http://<LAN-IP>:5173   Vite dev server (0.0.0.0)
Device C (browser)  ─┘        │
                              ├─ /api/*       proxied ─┐
                              └─ /socket.io   proxied ─┤
                                                       ▼
                                       http://127.0.0.1:4000
                                       Express + Socket.IO (0.0.0.0)
                                                       │
                                                       ▼
                                                server/prisma/dev.db
```

Browsers talk only to the Vite origin they loaded the app from. Vite proxies REST and WebSocket
traffic to the backend on loopback, so no LAN IP is hardcoded in the frontend.

## Prerequisites

- Node.js 20+ and npm (already used by the project).
- The host computer and the other devices are on the **same** Wi-Fi/Ethernet network.
- Backend and frontend dependencies are installed (`npm run install:all`).
- `server/.env` exists with a long `JWT_SECRET` and a seeded database (`npm run db:init`).

## One-command start

From the project root:

```bat
run_all.bat
```

`run_all.bat` calls `scripts/run-lan.ps1`, which:

1. Reads the backend port from `server/.env` (`PORT`, default `4000`) and the frontend port from
   `client/vite.config.ts` (default `5173`).
2. Detects the active LAN IPv4 address (the interface that owns the default route).
3. Adds `http://<LAN-IP>:<frontend-port>` to `CLIENT_ORIGIN` **for the backend process only**
   (the value in `server/.env` is preserved and never written back).
4. Starts the backend and frontend in **separate PowerShell windows** so each log stays visible.
5. Waits for both services, then prints the local and LAN URLs.
6. Refuses to start if a required port is already in use, and exits with a clear error.

Example output:

```
Parking System - LAN development startup
Ports:   backend 4000, frontend 5173 (read from project config)

Services are up.

Local:
  Frontend: http://localhost:5173
  Backend:  http://localhost:4000

LAN:
  Frontend: http://192.168.1.100:5173
  Backend:  http://192.168.1.100:4000
```

Keep both service windows open while using the app. Close them (or press `Ctrl+C` in each) to stop.

## Open the app on other devices

1. On the host, run `run_all.bat` and note the **LAN Frontend** URL it prints.
2. On the other device's browser, open that exact URL, e.g. `http://192.168.1.100:5173`.
3. Sign in with the account you need:
   - **Admin Dashboard:** an ADMIN account (seeded default `admin@parking.local`).
   - **User App:** any USER account (register from the same page) or the demo user if present.
4. Both roles use the **same URL and port**. The app routes ADMIN users to the admin dashboard and
   USER users to the user app. The server enforces roles: a USER token still gets **403** on
   `/api/admin/*`.

Localhost keeps working on the host at `http://localhost:5173`.

## Firewall (Windows)

If another device cannot connect, Windows Firewall is the most common cause. Allow **inbound TCP**
for the two ports on the **Private** profile only. Run PowerShell **as Administrator** on the host:

```powershell
New-NetFirewallRule -DisplayName 'Parking System Backend (4000)'  -Direction Inbound -Protocol TCP -LocalPort 4000 -Action Allow -Profile Private
New-NetFirewallRule -DisplayName 'Parking System Frontend (5173)' -Direction Inbound -Protocol TCP -LocalPort 5173 -Action Allow -Profile Private
```

Do **not** disable Windows Firewall. Do **not** use `-Profile Any` or `Public`. To remove the rules later:

```powershell
Remove-NetFirewallRule -DisplayName 'Parking System Backend (4000)'
Remove-NetFirewallRule -DisplayName 'Parking System Frontend (5173)'
```

The launcher only prints these commands; it never changes firewall settings itself.

## Environment variables

Server (`server/.env`, copy from `server/.env.example`):

| Variable        | Purpose                                                                                   |
| --------------- | ----------------------------------------------------------------------------------------- |
| `HOST`          | Interface to bind. Default `0.0.0.0` = localhost + LAN. Use `127.0.0.1` to restrict to this PC. |
| `PORT`          | Backend port (default `4000`, unchanged).                                                 |
| `DATABASE_URL`  | SQLite URL (default `file:./dev.db`).                                                     |
| `CLIENT_ORIGIN` | Comma-separated browser origins allowed by CORS + Socket.IO. `"*"` is rejected.          |
| `JWT_SECRET`    | Long random secret (required, min 16 chars).                                              |

`CLIENT_ORIGIN` example:

```
CLIENT_ORIGIN="http://localhost:5173,http://127.0.0.1:5173,http://192.168.1.100:5173"
```

`run_all.bat` adds the detected LAN origin at runtime, so you normally do not need to edit this.

Client (`client/.env`, optional, no secrets):

| Variable                | Purpose                                                                                   |
| ----------------------- | ----------------------------------------------------------------------------------------- |
| `VITE_API_URL`          | Backend origin for REST + Socket.IO. **Leave empty** for LAN (same-origin via Vite proxy). |
| `VITE_API_PROXY_TARGET` | Dev-only proxy target. Default `http://127.0.0.1:4000`.                                    |

### Cross-origin mode (optional, not recommended for LAN)

If you set an absolute `VITE_API_URL` (e.g. `http://192.168.1.100:4000`), the browser talks to the
backend directly. The backend must then allow the **page's** origin (`http://<LAN-IP>:5173`) via
`CLIENT_ORIGIN`. Because DHCP can change LAN IPs, the proxy mode (leave `VITE_API_URL` empty) is
preferred.

## Manual start (without the launcher)

If you prefer two terminals, the same result works because the config already binds `0.0.0.0`:

```bat
:: terminal 1
cd server
set HOST=0.0.0.0
set CLIENT_ORIGIN=http://localhost:5173,http://127.0.0.1:5173,http://<LAN-IP>:5173
npm run dev

:: terminal 2
cd client
set VITE_API_PROXY_TARGET=http://127.0.0.1:4000
npm run dev
```

## Troubleshooting

- **"one or more required ports are already in use"** — another instance is running. Stop it
  (the message lists the PIDs and ports) and run `run_all.bat` again. No duplicate process is started.
- **Other device times out / connection refused** — check the firewall rule above, and confirm both
  devices are on the same subnet (not guest Wi-Fi / client isolation).
- **Wrong LAN IP printed** — the launcher prefers the interface with the default route. A VPN or
  virtual adapter can interfere; disconnect it or set `CLIENT_ORIGIN` manually and start manually.
- **Vite says the port is in use** — `strictPort` is enabled on purpose so the printed LAN URL always
  matches the port actually serving. Free port `5173` instead of silently moving to `5174`.
- **Login works on host but not on another device** — verify the page was opened via the **LAN**
  frontend URL, not through a different port/proxy.
- **LAN IP changed after reconnecting Wi-Fi** — rerun `run_all.bat`; it re-detects the address. The
  frontend needs no change because it uses same-origin requests.

## What stays unchanged

- Authentication / JWT / bcrypt and ADMIN role checks.
- API contracts, Prisma schema, database structure and business logic.
- CORS remains an explicit allow-list (no wildcard).
- Database files are never served over HTTP.
