# Parking Booking & Management System

Local-first modular monolith: **React + Vite + TypeScript client**, **Express + Prisma + SQLite server**,
**JWT + bcrypt auth**, **Socket.IO** realtime, **Leaflet** map.

> **Verification status (this branch):** everything below marked "verified" was actually run in this environment
> on 2026-12-04. No claim here is made for anything not executed. Full evidence:
> [`docs/audit/TEST-REPORT.md`](docs/audit/TEST-REPORT.md).

- **Backend tests:** `npm test --prefix server` → **63 passed (7 suites)** (`pricing`, `auth`, `bookings`, `admin`, `realtime`, `simulation`, `origins`).
- **Server typecheck + build:** `npm run typecheck --prefix server` and `npm run build --prefix server` → **both pass** (a pre-existing type error was fixed in this branch).
- **Client typecheck:** `npm run typecheck --prefix client` → **0 errors**.
- **Client lint:** `npm run lint --prefix client` → **0 errors** (2 pre-existing `react-refresh/only-export-components` warnings in `AuthContext.tsx`).
- **Client tests:** `npm test --prefix client` → **98 passed (16 files, Vitest + Testing Library)**.
- **Client production build:** `npm run build --prefix client` → **PASS** (172 modules).
- **DB from zero:** `prisma migrate deploy` → seed → `npm run verify:db` → seed again → `verify:db` on a **separate throwaway DB** →
  **all PASS**, seed is idempotent (5 locations, 50 spaces, 10 per location, 2/2 partial unique indexes, 0 FK violations).
- **Real-backend smoke (`npm run e2e:phase3`, no mocks):** a Node script that drives the real Express + SQLite + Socket.IO backend,
  including a **real 61.5 s wait**. On a fresh DB it covered: register/login, 5 locations × 10 spaces, book, cancel ≤60 s,
  reject cancel / allow complete after 60 s, cost snapshot, conflicts, auth, history filters and socket events →
  **`E2E: ALL CHECKS PASSED`**. It is an API/DB/socket smoke, **not** a browser automation suite.
- **UI:** covered by Testing Library (jsdom) component/page tests + manual checks. No tracked Playwright/Cypress or visual-regression suite.
- **Simulation isolation:** runtime test proves **zero backend calls** while running/pausing/resetting; a static guard proves no API/socket imports;
  a server test proves the simulation status endpoint changes no operational rows.

## Prerequisites
Node.js 20+ and npm. Prisma >= 6.2 (SQLite enum support). A POSIX shell. (Tested on Node 26 / npm 12.)

## Setup (exact steps)
```bash
# 1. install
npm install                  # root (concurrently)
npm run install:all          # server + client

# 2. configure server
cp server/.env.example server/.env
#   edit server/.env: set a long random JWT_SECRET and SEED_ADMIN_PASSWORD
#   DATABASE_URL="file:./dev.db" (default), HOST=0.0.0.0, PORT=4000,
#   CLIENT_ORIGIN="http://localhost:5173,http://127.0.0.1:5173" (comma-separated allow-list)

# 3. database (migration is committed in server/prisma/migrations/)
npm run db:init              # prisma migrate dev + db seed (5 locations, 50 spaces, admin from env)
npm run verify:db            # counts, partial unique indexes, FK check

# 4. run
npm run dev                  # server :4000 + client :5173 (Vite proxies /api and /socket.io -> :4000)
```
Seeded admin (local only): `admin@parking.local` / `SEED_ADMIN_PASSWORD` from `server/.env` (default `ChangeMe-Local-123`).

### Reset the database (destructive — wipes users and bookings)
Only when you explicitly want a clean demo; stop the servers first.
```bash
cd server && npx prisma migrate reset --force   # drop + re-migrate + re-seed
# or delete the file and rebuild:
# rm -f server/prisma/dev.db* && npm run db:init && npm run verify:db
```
Re-seeding without wiping (`npm run db:seed --prefix server`) is idempotent and never resets a live space status.
Audit and e2e checks use **separate throwaway DB files**, so `dev.db` is never modified by tests.

## LAN / multi-device development (same Wi-Fi)
Backend binds `HOST=0.0.0.0` and Vite binds `0.0.0.0`, so other phones/PCs on the same network can use the app.
One command starts both services in separate windows and prints the local + LAN URLs:
```bat
run_all.bat
```
It reads the ports from the project (`server/.env` `PORT`, Vite port), detects the active LAN IPv4, and adds
`http://<LAN-IP>:5173` to the **backend process** allow-list (`CLIENT_ORIGIN`) for that run. The `.env` file is not edited.
Both Admin and User use the same URL and the same backend/SQLite/Socket.IO server; access is still controlled by login/roles.

- **Recommended client setup:** leave `VITE_API_URL` empty. Devices call the same origin they loaded the app from
  (`http://<LAN-IP>:5173/api` + `/socket.io`) and Vite proxies to `http://127.0.0.1:4000`, so no LAN IP is hardcoded.
- **Firewall:** allow inbound TCP 4000 + 5173 on the **Private** profile only (commands in the launcher output and in
  [`docs/LAN-SETUP.md`](docs/LAN-SETUP.md)). Never expose these ports to the public internet.
- **CORS stays an explicit allow-list.** `CLIENT_ORIGIN` accepts a comma-separated list and rejects `"*"`.
- Details / troubleshooting: [`docs/LAN-SETUP.md`](docs/LAN-SETUP.md). What was actually tested:
  [`docs/LAN-VERIFICATION.md`](docs/LAN-VERIFICATION.md).

## Frontend (client/)
React 18 + Vite 5 + TypeScript 5.9, **react-router-dom**, **@tanstack/react-query**, **socket.io-client**, Leaflet.
Hand-written CSS with semantic design tokens (`src/app/styles.css`); no CSS framework; no new colours/fonts in admin.
State: TanStack Query (`src/lib/query.ts` key factory) + a Socket.IO→invalidation bridge (`src/features/realtime/RealtimeSync.tsx`;
events are notifications only, never trusted; refetch on reconnect). Auth = bearer JWT in `localStorage["parking_token"]`.

### Redesigned UI features
- **New icon set** — inline-SVG `Icon` (`src/shared/icons.tsx` + `src/shared/icon-names.ts`), `aria-hidden`, `currentColor`, no icon font/emoji.
- **Parking-lot car animation** — `src/features/parking-scene/*`; car drives into the bay on Confirm (`src/features/booking-create/BookingScene.tsx`),
  and on `/app/active` the user's car is **in the bay**; also powers admin Spaces + a client-only **Simulation** demo.
- **Accessibility / motion** — animations are **decorative only** (`aria-hidden`), every fact is also text; **status is never colour-only**
  (`StatusBadge` = colour + text + icon); **`prefers-reduced-motion`** snaps cars to final pose (global CSS rule); focus-visible; labelled controls; confirmation dialogs.
- **Admin dashboards** (`src/features/admin/`, behind `RoleRoute role="ADMIN"`, server also enforces ADMIN; a USER token gets 403):
  - **AdminOverview** — live occupancy (GET `/admin/dashboard` + `/locations`) **+ Total Revenue** (`totalBilledEgp`, EGP, completed bookings, not payments)
    **+ Active Bookings** (`bookings.active`) **+ occupancy-history chart** + per-location occupancy. The chart is a **client-side rolling sample**
    of `/admin/dashboard.occupancyPercent` (the server has **no time-series occupancy endpoint**); loading/empty/error + retry.
  - **AdminSpaces** — live lot + paged grid; **Close** (AVAILABLE→CLOSED) / **Reopen** (CLOSED→AVAILABLE) buttons with **confirmation + error handling**,
    honouring transition rules: an **OCCUPIED space cannot be closed** (`SPACE_OCCUPIED`/`INVALID_STATUS_TRANSITION` surfaced; server-authoritative).
  - **AdminBookings** — table over GET `/admin/bookings` (paged `?status&userId&locationId&page&pageSize`; `{items,total,page,pageSize}`); loading/empty/error + pagination.
  - **AdminActivity** — table over GET `/admin/activity` (paged `?action&entityType&actorId&page&pageSize`); loading/empty/error + pagination.
  - **AdminUsers** — table over GET `/admin/users` (paged; never exposes password hash); loading/empty/error + pagination.
  - **AdminCars** — table over GET `/admin/cars` (paged, with owner); loading/empty/error + pagination.
  - **AdminTransactions** — table over GET `/admin/transactions` (paged completed/cancelled + cost records; **not payments**); loading/empty/error + pagination.
  - **AdminSimulation** — client-only parking-scene demo; never touches bookings/spaces.
- **Booking flow** — register → locations/map → choose available space → Confirm (car animation) → `/app/active` (live server-clock timer; cancel ≤60 s, complete >60 s; cancel → no charge; complete → integer EGP, no payment).
- **Realtime** — `booking:created`/`booking:cancelled`/`booking:completed`, `parking:space-status-updated`, `parking:space-closed`, `parking:space-reopened` invalidate queries (incl. admin).

### Frontend configuration (environment variables)
- **`VITE_API_URL`** — backend origin for REST `/api` + Socket.IO. **Default empty = same origin** (Vite dev proxy in dev; reverse proxy in prod).
  Set to an absolute origin (e.g. `https://api.example.com`) for cross-origin; backend must allow it via `CLIENT_ORIGIN` (CORS).
- **`VITE_API_PROXY_TARGET`** — dev-only Vite proxy target. **Default `http://127.0.0.1:4000`**. `/api` and `/socket.io` (ws) are proxied there.
  With `VITE_API_URL` empty, the app talks to same-origin `/api` + `/socket.io`, which is what makes LAN access work without
  hardcoding the host's LAN IP. `127.0.0.1` avoids an IPv6 `::1` mismatch with the IPv4-bound backend. See `client/.env.example`.
- No frontend secrets. (Backend secrets live in `server/.env`, never committed.)

### Run the checks
```bash
npm run typecheck --prefix client        # tsc -b --noEmit
npm run lint --prefix client             # eslint .   (0 errors; 2 known warnings)
npm test --prefix client                 # vitest run (98 tests)
npm run build --prefix client            # production build
# backend
npm test --prefix server                 # vitest run (59 tests; builds throwaway prisma/test.db; never touches dev.db)
npm run typecheck --prefix server
npm run build --prefix server
npm run verify:db                        # DB invariants
# optional real-backend e2e (needs `npm run dev` + seeded DB; real 61.5 s wait):
npm run e2e:phase3 --prefix client       # PARKING_API_ORIGIN to override origin (default http://localhost:4000)
```

## API
Endpoint reference: [`server/API.md`](server/API.md). JSON in/out, `Authorization: Bearer <jwt>`,
errors `{ "error": { "code", "message" } }`; 400 `VALIDATION_ERROR`/`BAD_JSON`, 401 `UNAUTHORIZED`, 403 `FORBIDDEN`,
404 `NOT_FOUND`, 409 conflicts, 500 `INTERNAL`. Paged lists return `{items,total,page,pageSize}`.

**Client-wired endpoints (every client call matches server/API.md; verified):**
- Auth/profile: `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `POST /auth/logout`, `GET/PATCH /users/me`, `GET/PATCH /cars/me`.
- Locations/spaces: `GET /locations`, `GET /locations/map`, `GET /locations/:id`, `GET /locations/:id/spaces`, `GET /spaces/:id`.
- Bookings: `POST /bookings {spaceId}`, `GET /bookings?status=`, `GET /bookings/:id`, `PATCH /bookings/:id/cancel`, `PATCH /bookings/:id/complete`.
- Admin (`/admin`, role ADMIN): `GET /admin/dashboard`, `GET /admin/locations`, `GET /admin/locations/:id`, `GET /admin/bookings(/active|completed|cancelled)`,
  `GET /admin/bookings/:id`, `GET /admin/parking-activity`, `GET /admin/transactions`, `GET /admin/users`, `GET /admin/cars`, `GET /admin/activity`,
  `PATCH /admin/spaces/:id/close`, `PATCH /admin/spaces/:id/reopen`, `GET /admin/simulation/status`.
  (The client wires dashboard/parking-activity/bookings/transactions/users/cars/activity + close/reopen; simulation status is available server-side.)

**Socket.IO** (`io(url,{auth:{token}})`, server-assigned rooms `user:<id>`/`spaces`/`admin`, `location:subscribe`/`unsubscribe`):
`booking:created`/`booking:cancelled`/`booking:completed`, `parking:space-status-updated`, `parking:space-closed`, `parking:space-reopened`, after-commit, notifications-only; refetch on reconnect.

## Architecture
`server/src/modules/<name>/`: auth, users, cars, locations, spaces, bookings, pricing, admin, activity-logs, simulation, realtime.
routes → services → Prisma. Cross-cutting `middleware/` (auth, role, validation, errors), `shared/`, `config/env.ts` (zod-validated).
Client `features/{auth,admin,active-booking,booking-create,parking-scene,realtime,spaces,locations,map,history,profile,...}`, `pages/`, `layouts/`, `guards/`, `shared/`, `api/`, `lib/`.
Dev proxy: Vite forwards `/api` + `/socket.io` to :4000.

**Invariants:** same-space race → `UPDATE ... WHERE id=? AND status='AVAILABLE'` + conditional update; one ACTIVE per user/space via partial unique indexes;
cancel vs complete race → conditional update; events after commit; **integer EGP**, no floats; `ceil(seconds/86400)*rate`; cancel `ms<=60000`, complete `ms>60000` (server clock);
cancel → `finalCost=null`, complete → snapshot rate; close blocked on OCCUPIED/active booking; ADMIN-only `/admin` (`requireAuth`+`requireRole`); no `passwordHash` in responses.
A USER token calling `GET /api/admin/ping` (or any `/admin/*`) returns **403**. Non-owner booking access returns **404** (hides existence).

## Known limitations
- **No payment processing.** `totalBilledEgp` / `finalCost` are lifecycle cost records, not payments. No refunds.
- **Stateless JWT**; logout discards the client token; no server revocation, refresh tokens, password reset, or rate limiting.
- **No server-side occupancy time-series**; AdminOverview history is a client rolling buffer.
- **Admin Simulation** is a client-only demo; backend `/admin/simulation/status` is a boundary stub.
- **Demo data** locations/coordinates are placeholders, not verified real facilities. OSM tiles are external.
- **No tracked browser automation / visual regression.** UI is covered by Testing Library (jsdom) tests and manual checks; the e2e smoke covers API/DB/Socket.IO only.
- **No payments/refunds/invoices**: `finalCost` / admin revenue are lifecycle cost records.
- **Occupancy `parking-activity`** (current) + dashboard snapshot are live; not a historical log.
- Frontend guards are UX only; **backend always enforces authz**. ADMIN role only via seed; no ADMIN self-assignment; profile PATCH only `name`.
- SQLite single-writer; in-process write queue; run a single backend process. `totalBilledEgp` etc. read from committed snapshots.

---

Endpoint reference: [`server/API.md`](server/API.md). Final audit and delivery documentation:
[`docs/audit/`](docs/audit/) — requirements audit, architecture/DB/business rules, test report,
traceability matrix, final delivery report. Screenshots: [`docs/screenshots/`](docs/screenshots/).
