# API reference (final)

Base URL `http://localhost:4000/api`. JSON in/out. Auth: `Authorization: Bearer <jwt>`.
Errors always look like `{ "error": { "code": "SOME_CODE", "message": "..." } }`.

| Status | Meaning |
|---|---|
| 400 | `VALIDATION_ERROR`, `BAD_JSON` |
| 401 | `UNAUTHORIZED` (missing/invalid/expired token, bad login) |
| 403 | `FORBIDDEN` (wrong role) |
| 404 | `NOT_FOUND` (also returned for **someone else's booking**, so existence isn't leaked) |
| 409 | state/conflict, see codes below |
| 500 | `INTERNAL` (no details leaked) |

`GET /api/health` is the only public endpoint besides register/login. It returns
`{ "status": "ok", "dailyRateEgp": 10 }` after a database ping, so the client can show the
server-configured rate instead of hardcoding it.

## Auth & profile
| Method & path | Role | Body → Response |
|---|---|---|
| POST `/auth/register` | public | `{name,email,password(min 8)}` → 201 `{token,user}`; creates user + exactly one car (`"<FirstName>'s Car"`), role always USER. 409 `EMAIL_TAKEN` |
| POST `/auth/login` | public | `{email,password}` → `{token,user}`; 401 on bad credentials |
| GET `/auth/me` | any | → `{user:{id,name,email,role,createdAt,car}}`; survives page refresh |
| POST `/auth/logout` | any | → 204. JWT is stateless: **client discards the token**; it is not revoked server-side |
| GET/PATCH `/users/me` | any | PATCH `{name}` only (any other field → 400). Default-named car follows the rename |
| GET/PATCH `/cars/me` | any | PATCH `{name}`. There is no car id in any user route, so other users' cars are unreachable |

No response ever contains `passwordHash`. Public registration cannot create an ADMIN
(the role in the body is ignored), and no user route can change a role.

## Locations & spaces (any authenticated user)
- GET `/locations` → `{locations:[{id,code,name,address,latitude,longitude,isDemo,spaceCounts,total}]}`
- GET `/locations/map` → lightweight `{locations:[{id,code,name,latitude,longitude,isDemo,available,total}]}`
- GET `/locations/:id` → `{location}` with the same availability counts
- GET `/locations/:id/spaces` → `{spaces:[{id,locationId,spaceCode,status}]}` (10 spaces per seeded location)
- GET `/spaces/:id` → `{space}` with a minimal location reference

## Bookings (role USER)
- POST `/bookings` `{spaceId}` → 201 `{booking}`
  - 409 `USER_HAS_ACTIVE_BOOKING`, `SPACE_NOT_AVAILABLE` (occupied/closed/lost race), `ACTIVE_BOOKING_CONFLICT` (DB constraint backstop)
  - 404 for an unknown space; 403 for an ADMIN token (booking is a USER capability)
- GET `/bookings?status=ACTIVE|COMPLETED|CANCELLED` · GET `/bookings/:id` (own only; another user's id → 404)
- PATCH `/bookings/:id/cancel` — allowed when `elapsed <= 60 s` (60th second included). 409 `CANCEL_WINDOW_EXPIRED`, `BOOKING_NOT_ACTIVE`. Free: `finalCost` stays `null`
- PATCH `/bookings/:id/complete` — allowed only when `elapsed > 60 s`. 409 `COMPLETE_TOO_EARLY`, `BOOKING_NOT_ACTIVE`

Booking object: `id,status,location{id,name},space{id,spaceCode},car{id,name},startedAt,endedAt,cancelledAt,elapsedSeconds,durationSeconds,canCancel,canComplete,secondsUntilCancelExpires,dailyRateAtBooking,billableDays,finalCost,estimatedCost,serverTime`.

Time rules: all from the **server clock**. Eligibility is compared in exact milliseconds
(`cancel iff ms <= 60000`, `complete iff ms > 60000`, so there is no gap and no overlap).
On completion `durationSeconds = ceil(ms/1000)` (any started second counts),
`billableDays = ceil(durationSeconds/86400)`, `finalCost = billableDays * dailyRateAtBooking`
(integer EGP, using the snapshot saved when the booking was created). Cancellation has no
cost (`finalCost` stays `null`, `durationSeconds` stays `null`). There is no payment processing.

## Admin (role ADMIN; all under `/admin`)
A USER token (or no token) is rejected by the server on every route here.

GET `/dashboard` · `/locations` · `/locations/:id` · `/bookings` (`?status&userId&locationId&page&pageSize`) · `/bookings/active|completed|cancelled` · `/bookings/:id` · `/parking-activity` · `/transactions` (booking lifecycle + cost records, **not payments**) · `/users` · `/cars` · `/activity` (`?action&entityType&actorId&page&pageSize`) · `/simulation/status`

PATCH `/admin/spaces/:id/close` — AVAILABLE → CLOSED. 409 `SPACE_OCCUPIED` (occupied or has an ACTIVE booking), `INVALID_STATUS_TRANSITION`
PATCH `/admin/spaces/:id/reopen` — CLOSED → AVAILABLE. 409 `INVALID_STATUS_TRANSITION`

Paged lists return `{items,total,page,pageSize}`. `/admin/users` never exposes a password hash.
`/admin/simulation/status` is a boundary stub: `{implemented:false,phase:4,touchesOperationalData:false}`.
The simulation itself is client-only and does not write operational data or emit operational events.

## Socket.IO
Connect with `io(url, { auth: { token } })`. No/invalid token → connection refused (`unauthorized`).
Rooms are assigned **by the server** from the verified token: `user:<id>` (everyone), `spaces`
(everyone), `admin` (ADMIN only). Clients may additionally `emit("location:subscribe", locationId)` /
`location:unsubscribe` for public location rooms; they cannot join `admin` or another user's room.

| Event | Rooms | Payload |
|---|---|---|
| `booking:created` / `booking:cancelled` / `booking:completed` | owner + `admin` | `{booking}` |
| `parking:space-status-updated` | `spaces`, `location:<id>`, `admin` | `{spaceId,locationId,status}` |
| `parking:space-closed` / `parking:space-reopened` | same | same |

Events are published **only after the DB transaction commits**; failed operations publish nothing.
Sockets are notifications, never the source of truth. **On every (re)connect, clients refetch REST
data** (`/bookings`, `/locations`, ...) because events sent while disconnected are lost. The client
never reads payloads into state; duplicate/out-of-order events only cause a debounced refetch.
