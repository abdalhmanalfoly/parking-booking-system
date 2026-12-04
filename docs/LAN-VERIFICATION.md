# LAN Verification Report

Date: **2026-12-04**
Host OS: **Windows 10 (build 19045)**
Network: **Wi-Fi**, host LAN IPv4 **192.168.8.114** (interface on the default route)
Ports: backend **4000**, frontend **5173** (read from project config, unchanged)

> Scope note: all checks below were run **on the host machine**, plus a **two-client simulation**
> (two independent HTTP + Socket.IO clients using the host's LAN IP). **No second physical device
> was available**, so real phone/tablet/laptop access is **not** claimed as verified.

## Automated test suites

| Check | Command | Result |
| --- | --- | --- |
| Backend tests | `npm test --prefix server` | **63 passed / 7 files** (adds `origins`, 4 tests) |
| Backend typecheck | `npm run typecheck --prefix server` | **PASS** (exit 0) |
| Backend build | `npm run build --prefix server` | **PASS** (exit 0) |
| Client tests | `npm test --prefix client` | **98 passed / 16 files** |
| Client typecheck | `npm run typecheck --prefix client` | **PASS** (exit 0) |
| Client lint | `npm run lint --prefix client` | **0 errors**, 2 pre-existing `react-refresh` warnings |
| Client build | `npm run build --prefix client` | **PASS** (172 modules) |

The new `origins` tests cover comma-separated parsing, trimming/trailing slashes, de-duplication,
and rejection of `"*"` so CORS cannot be opened globally.

## Service binding

Started with `run_all.bat` (using the normal Windows PATH; the launcher resolves PowerShell by
absolute path so a minimal PATH does not break it):

```
Get-NetTCPConnection -State Listen -LocalPort 4000,5173
LocalAddress  LocalPort
0.0.0.0       4000
0.0.0.0       5173
```

Backend log: `API + Socket.IO listening on http://localhost:4000 (bound 0.0.0.0:4000)`.
Vite log showed `Network: http://192.168.8.114:5173/`.

## Launcher (`run_all.bat`)

**Startup path:** printed the local and LAN URLs, both services answered, process exit code **0**:

```
Local:
  Frontend: http://localhost:5173
  Backend:  http://localhost:4000
LAN:
  Frontend: http://192.168.8.114:5173
  Backend:  http://192.168.8.114:4000
```

**Failure path:** running it again while the ports were occupied produced a clear error listing the
busy ports/PIDs, started **no duplicate processes**, and exited with code **1**.

## Host-side LAN checks

| Check | Result |
| --- | --- |
| `GET http://127.0.0.1:4000/api/health` | 200 `{"status":"ok",...}` |
| `GET http://192.168.8.114:4000/api/health` | 200 `{"status":"ok",...}` |
| `GET http://127.0.0.1:5173/` | 200 (app HTML) |
| `GET http://192.168.8.114:5173/` | 200 (app HTML) |
| `GET http://192.168.8.114:5173/api/health` (Vite proxy) | 200 `{"status":"ok","dailyRateEgp":10}` |

## Two-client simulation over the LAN IP

Two independent clients used `http://192.168.8.114:5173` (as a browser on a second device would),
and an admin client used `http://192.168.8.114:4000` directly. This exercised the real Express +
SQLite + Socket.IO stack, not mocks. A **throwaway `lan-test.db`** was migrated and seeded for this;
it was deleted afterwards. `server/prisma/dev.db` was **not** modified.

| Check | Result |
| --- | --- |
| ADMIN login via LAN backend | **PASS** |
| Device A registers via LAN frontend proxy | **PASS** |
| Device B registers via LAN frontend proxy | **PASS** |
| USER token → `/api/admin/ping` | **403 PASS** |
| ADMIN token → `/api/admin/ping` | **200 PASS** |
| Device A Socket.IO connects via LAN frontend proxy | **PASS** |
| Device B Socket.IO connects via LAN frontend proxy | **PASS** |
| ADMIN Socket.IO connects directly via LAN backend | **PASS** |
| Socket without a token is rejected | **PASS** |
| 5 seeded locations visible via LAN | **PASS** |
| Device A books a space via LAN | **201 ACTIVE PASS** |
| ADMIN device receives `booking:created` in real time | **PASS** |
| Device B sees the space `OCCUPIED` (shared DB) | **PASS** |
| Device B booking the same space | **409 conflict PASS** |
| Device B books a different space | **201 PASS** |
| ADMIN sees both devices' active bookings (same DB) | **PASS** |
| Device A cancels within 60 s | **200 CANCELLED PASS** |
| ADMIN device receives `booking:cancelled` in real time | **PASS** |
| Cancelled space is `AVAILABLE` again for all clients | **PASS** |

Result line: `RESULT: ALL CHECKS PASSED`.

## CORS allow-list checks (backend)

| Check | Result |
| --- | --- |
| Request with `Origin: http://192.168.8.114:5173` | `Access-Control-Allow-Origin` returned for that origin |
| Request with `Origin: http://evil.example` | **No** `Access-Control-Allow-Origin` |
| Preflight for `http://evil.example` | **No** `Access-Control-Allow-Origin` |

This confirms the allow-list works over LAN and that CORS was not opened globally.

## Firewall

The launcher prints the exact Private-profile rules for TCP `4000` and `5173`. **These rules were not
created or changed during verification**, and Windows Firewall was **not** disabled. If another
device cannot connect, apply the commands in [`LAN-SETUP.md`](LAN-SETUP.md#firewall-windows) as
Administrator.

## Limitations / not verified

- **No second physical device** (phone/tablet/another PC) was tested. The LAN path is verified on the
  host and with two simulated clients using the LAN IP only.
- No real mobile browser / touch UI pass was performed.
- Firewall allow rules were not applied; the host firewall state is whatever the machine already had.
- LAN IP is DHCP-assigned and may change; rerun `run_all.bat` to re-detect it.
- Cross-origin mode (`VITE_API_URL` pointed directly at the LAN backend) was not the tested path; the
  recommended same-origin proxy mode was.

## How to finish verification on a real device

1. Run `run_all.bat` on the host; note the LAN Frontend URL.
2. On the second device (same Wi-Fi), open that URL.
3. If it times out, add the Private-profile firewall rules from `LAN-SETUP.md`.
4. Log in as ADMIN on one device and as USER on another; confirm the user booking appears on the admin
   device without a manual refresh (Socket.IO).
