# Architecture, Database, API & Business Rules (as delivered)

> Final integration audit — reference summary. Detailed endpoint shapes live in
> [`../../server/API.md`](../../server/API.md); test evidence lives in
> [`TEST-REPORT.md`](./TEST-REPORT.md).

## 1. System overview

A **local-first modular monolith**. One machine runs one backend process, one SQLite file and one
static/Vite frontend. No cloud services, no payments, no external database. The only outbound
request is to OpenStreetMap tile servers for the Leaflet map.

```
Browser (React 18 + Vite + TS)
  │  REST /api  (bearer JWT)        Socket.IO (auth token)
  ▼
Express server (Node, TypeScript)
  │  routes → services → Prisma
  ▼
SQLite (server/prisma/dev.db)
```

| Layer | Technology | Location |
|---|---|---|
| Client | React 18, Vite 5, TypeScript 5.9, react-router-dom, TanStack Query 5, socket.io-client, Leaflet | `client/` |
| Server | Express 4, TypeScript, zod validation, JWT, bcrypt | `server/src/` |
| ORM / DB | Prisma 6.2+ / SQLite | `server/prisma/` |
| Realtime | Socket.IO 4 (server + client) | `server/src/modules/realtime/`, `client/src/lib/socket.ts` |
| Map | Leaflet + OpenStreetMap tiles | `client/src/pages/MapPage.tsx`, `client/src/shared/leaflet.ts` |
| Tests | Vitest + Supertest (server), Vitest + Testing Library (client) | `server/tests/`, `client/src/**/*.test.tsx` |

### Backend modules (`server/src/modules/<domain>`)
`auth`, `users`, `cars`, `locations`, `spaces`, `bookings`, `pricing`, `admin`, `activity-logs`,
`simulation`, `realtime`. Each module has routes, services (business logic) and, where relevant,
DTOs/schemas. Cross-cutting code: `middleware/` (auth, role check, validation, errors),
`shared/` (constants, errors, clock, pagination), `config/env.ts`.

### Frontend structure
`pages/` (route screens), `layouts/`, `guards/` (`RoleRoute`), `features/<domain>/`
(auth, admin, active-booking, booking-create, parking-scene, realtime, spaces, locations, map,
history, profile), `api/` (typed fetch wrappers), `lib/` (query keys, socket), `shared/`
(types, API client, UI primitives, formatting, icons, Leaflet loader).

### Request paths
- Dev: Vite proxies `/api` and `/socket.io` (WebSocket) to `http://localhost:4000`
  (`VITE_API_PROXY_TARGET` overrides the target).
- Optional: set `VITE_API_URL` to an absolute backend origin (backend must allow it via
  `CLIENT_ORIGIN`).
- Backend → DB through `DATABASE_URL` (default `file:./dev.db`).
- Environment is validated at boot with zod; the process exits on invalid config.

### Auth & session
- `POST /auth/register` / `POST /auth/login` return `{token, user}`.
- Token = JWT signed with `JWT_SECRET`, subject = user id, role claim, `JWT_EXPIRES_IN` (default 12h).
- Client stores it in `localStorage["parking_token"]`; on bootstrap it calls `GET /auth/me`,
  so a refresh keeps the session.
- Logout is stateless: the client discards the token; there is no server-side revocation.
- Passwords are bcrypt hashes and are never returned by any endpoint.

## 2. Database

Defined in `server/prisma/schema.prisma`; the initial migration is committed under
`server/prisma/migrations/20261202224905_init/`. SQLite enums require Prisma ≥ 6.2.

| Model | Key fields | Notes |
|---|---|---|
| `User` | `id`, `name`, `email @unique`, `passwordHash`, `role` (`USER`/`ADMIN`), `createdAt` | Role defaults to `USER`; ADMIN only via seed |
| `Car` | `id`, `userId @unique`, `name` | Exactly one car per user, `onDelete: Cascade` from user |
| `ParkingLocation` | `id`, `code @unique`, `name`, `address`, `latitude`, `longitude`, `isDemo` | 5 seeded demo locations |
| `ParkingSpace` | `id`, `locationId`, `spaceCode`, `status` (`AVAILABLE`/`OCCUPIED`/`CLOSED`) | `@@unique(locationId, spaceCode)`; 10 per location |
| `Booking` | `id`, `userId`, `carId`, `spaceId`, `locationId`, `status` (`ACTIVE`/`COMPLETED`/`CANCELLED`), `startedAt`, `endedAt`, `cancelledAt`, `durationSeconds?`, `billableDays?`, `dailyRateAtBooking`, `finalCost?`, name/code snapshots | `onDelete: Restrict` everywhere → history preserved |
| `ActivityLog` | `id`, `actorId?`, `action`, `entityType`, `entityId?`, `metadata` (JSON string), `createdAt` | Actor `onDelete: SetNull` |

### Indexes and invariants
- `Booking` indexes: `(userId,status)`, `(spaceId,status)`, `(status)`, `(startedAt)`.
- `ParkingSpace` indexes: `(status)`, `(locationId,status)`.
- **Partial unique indexes** (cannot be expressed in Prisma, appended to the initial migration):

  ```sql
  CREATE UNIQUE INDEX "Booking_one_active_per_user"
    ON "Booking"("userId") WHERE "status" = 'ACTIVE';
  CREATE UNIQUE INDEX "Booking_one_active_per_space"
    ON "Booking"("spaceId") WHERE "status" = 'ACTIVE';
  ```

- Foreign keys are enforced (`PRAGMA foreign_keys` via Prisma); `npm run verify:db` runs
  `PRAGMA foreign_key_check` and confirms zero violations.
- Transactions are wrapped in `runWriteTx` (`server/src/db/transaction.ts`) with an in-process
  write queue. On failure everything rolls back; realtime events are published only after commit.
- Seed is idempotent: upsert locations by `code`, spaces by `(locationId, spaceCode)`; re-seeding
  never resets a live space status. `npm run verify:db` checks 5 locations, 50 spaces, 10 per
  location, ≥1 admin, both partial indexes and FK integrity.

### Data retention / reset
- Existing bookings keep **snapshots** (`carNameSnapshot`, `locationNameSnapshot`,
  `spaceCodeSnapshot`) and the rate at booking time, so later renames/rate changes don't rewrite history.
- Reset (destructive, optional) is documented in the README. Audit commands use a **separate**
  throwaway DB file so the user's `dev.db` is never altered.

## 3. API

Full contract: [`server/API.md`](../../server/API.md). Summary:

- Public: `GET /api/health` (`{status, dailyRateEgp}`), `POST /auth/register`, `POST /auth/login`.
- Authenticated user: `GET /auth/me`, `POST /auth/logout`, `GET/PATCH /users/me`,
  `GET/PATCH /cars/me`, locations/map/detail/spaces, `GET /spaces/:id`,
  booking create/list/detail/cancel/complete.
- Admin (`requireAuth` + `requireRole("ADMIN")` on the whole router): dashboard, locations,
  bookings (paged + status/user/location filters), parking activity, transactions, users, cars,
  activity, simulation status, space close/reopen.
- Errors: `{error:{code,message}}` with 400/401/403/404/409/500; internal errors never leak details.
- Paged lists: `{items,total,page,pageSize}`.
- No endpoint returns `passwordHash`; another user's booking returns **404** (existence hidden).

## 4. Business rules

### Roles & accounts
- Roles are exactly `USER` and `ADMIN`.
- Registration always creates a `USER` (any client-supplied role is ignored) and exactly one car
  named `"<FirstName>'s Car"`.
- No user-facing route can change role, email or password. Profile PATCH accepts `name` only.
- ADMIN exists only via the seed script (`SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`).

### Booking lifecycle
- A booking may start only on an `AVAILABLE` space. The claim is an atomic conditional update
  (`UPDATE ... WHERE id=? AND status='AVAILABLE'`); if it loses the race the request gets 409.
- Creating a booking sets the space to `OCCUPIED` and the booking to `ACTIVE` in one transaction.
- `startedAt` is server time at confirmation: **billing starts immediately**.
- At most one `ACTIVE` booking per user and per space — enforced by service checks **and** the
  partial unique indexes (the DB is the last line of defence; Prisma `P2002` maps to 409).
- Cancel: owner only, `ACTIVE` only, allowed while `elapsedMs <= 60_000` (the 60th second is
  included). It is **free**: `finalCost` stays `null`, `durationSeconds` stays `null`; the space
  returns to `AVAILABLE`.
- Complete ("retrieve car"): owner only, `ACTIVE` only, allowed only when `elapsedMs > 60_000`.
  Stores `endedAt`, `durationSeconds = ceil(elapsedMs/1000)`, `billableDays`, `finalCost`; the
  space returns to `AVAILABLE`.
- The two windows are complementary: no millisecond allows both and none allows neither.
- Conditional updates make cancel-vs-complete races safe: exactly one can win.

### Pricing
- Money is integer EGP (no floats): `billableDays = ceil(durationSeconds / 86400)`;
  `finalCost = billableDays × dailyRateAtBooking`.
- Any started 24-hour period counts as a full day.
- The rate is snapshotted at booking creation; later `DAILY_RATE_EGP` changes never alter existing
  bookings. New bookings use the current configured rate.
- There is **no payment processing**: costs are lifecycle records only.

### Spaces
- Statuses are exactly `AVAILABLE`, `OCCUPIED`, `CLOSED`.
- Admin close: `AVAILABLE → CLOSED` only. An occupied space (or one with an ACTIVE booking) can
  never be closed (`SPACE_OCCUPIED`). Reopen: `CLOSED → AVAILABLE` only. Invalid transitions → 409.
- A closed space cannot be booked; once reopened it can.
- Every close/reopen and booking transition writes an `ActivityLog` row in the same transaction.

### Realtime
- Socket authentication: handshake `auth.token` must be a valid JWT, otherwise the connection is
  refused. Rooms are assigned **by the server** from the verified token: `user:<id>`, `spaces`,
  and `admin` (ADMIN only). Clients may subscribe to public `location:<id>` rooms only.
- Events: `booking:created` / `booking:cancelled` / `booking:completed`,
  `parking:space-status-updated`, `parking:space-closed`, `parking:space-reopened`.
- Events are published **after the DB commit only**; failed operations publish nothing.
- Sockets are notifications, never the source of truth. The client does not trust payloads; it
  debounces and refetches REST queries, and refetches everything relevant on reconnect.

### Simulation isolation (acceptance-critical)
- The admin simulation runs entirely in the browser with in-memory state
  (`client/src/features/parking-scene/simulation.ts` + `AdminSimulation.tsx`).
- It never calls the backend, writes no operational rows and emits no operational sockets events.
- The server exposes only a boundary stub `GET /admin/simulation/status` →
  `{implemented:false, phase:4, touchesOperationalData:false}` (ADMIN only).
- Automated guards: a runtime no-fetch test, a static source/import guard, and a server test
  proving the status endpoint changes no operational records.

### Clock
- All eligibility decisions use the **server clock** (`nowDate()`); the client never decides
  cancel/complete eligibility. Tests inject a controlled clock to test exact 60 000 ms boundaries
  without sleeping.
