# Traceability Matrix — Requirements → Evidence

Status values: **PASS** (implemented and verified by a recorded command/test), **PARTIAL**
(implemented but only partially verified, or with a stated limitation), **NOT IMPLEMENTED**
(out of scope / absent), **BLOCKED** (could not be verified). No requirement below is BLOCKED.

Legend for evidence: `SRV` = server Vitest/Supertest, `CLI` = client Vitest/Testing Library,
`E2E` = real-backend API/socket smoke, `DB` = fresh-DB `verify:db`, `BUILD` = typecheck/lint/build,
`CODE` = inspected implementation, `DOC` = documentation.

## A. Architecture & platform

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| A1 | React + Vite + TypeScript client | PASS | `client/package.json`, `BUILD` (172 modules) |
| A2 | Express backend | PASS | `server/src/app.ts`, `server.ts`, `SRV` |
| A3 | SQLite via Prisma | PASS | `schema.prisma`, committed migration, `DB` |
| A4 | JWT authentication | PASS | `auth.service.ts`, `middleware/auth.ts`, `SRV` auth suite, `E2E` |
| A5 | bcrypt password hashing | PASS | `auth.service.ts`, `SRV` ("hashes the password with bcrypt") |
| A6 | Socket.IO realtime | PASS | `modules/realtime/*`, `SRV` realtime, `E2E` socket events |
| A7 | Leaflet + OpenStreetMap map | PASS | `client/src/pages/MapPage.tsx`, `CLI` MapPage tests (`CODE`) |
| A8 | Modular monolith (no microservices) | PASS | `server/src/modules/<domain>`, `CODE` |
| A9 | Local-only; no cloud service required | PASS | README setup, `CODE`; only OSM tiles are external |
| A10 | Env validated at startup; secrets untracked | PASS | `config/env.ts` (zod), `.gitignore`, `CODE` |

## B. Users & authentication

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| B1 | Register / login / logout / session survives refresh | PASS | `SRV` auth, `CLI` auth, `GET /auth/me` on bootstrap, `E2E` |
| B2 | Roles USER / ADMIN; registration always USER | PASS | `SRV` "USER cannot become ADMIN via registration", `E2E` role ignored |
| B3 | Exactly one car auto-created on registration | PASS | `SRV` "creates exactly one derived car", `E2E` |
| B4 | Profile name update; car rename; no role/email/password change via user routes | PASS | `SRV` auth, `CLI` profile; PATCH schemas accept `name` only |
| B5 | Password hash never returned | PASS | `SRV` auth/admin users, DTO selection |
| B6 | Password reset / refresh tokens / server-side revocation / rate limiting | NOT IMPLEMENTED | Documented limitation (stateless JWT) |

## C. Locations & spaces

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| C1 | Exactly 5 demo locations × 10 spaces = 50 | PASS | `DB` (5 / 50 / 10 per location), `E2E`, seed idempotent |
| C2 | Demo data clearly labelled, not real facilities | PASS | `isDemo`, seed comment, UI notices (`CODE`) |
| C3 | Statuses only AVAILABLE / OCCUPIED / CLOSED | PASS | Prisma enum, `CODE`, `SRV` |
| C4 | List, map, location detail, space grid | PASS | `CLI` Locations/Map/LocationDetails, `E2E` list/spaces |
| C5 | Availability counts consistent | PASS | `E2E` "location counts add up", `SRV` admin |

## D. Booking creation

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| D1 | Book an AVAILABLE space immediately | PASS | `SRV` bookings, `E2E` create 201 |
| D2 | Billing starts at confirmation (`startedAt` = server time) | PASS | `bookings.service.ts`, `SRV` elapsed/eligibility |
| D3 | One ACTIVE booking per user | PASS | service check + partial unique index, `SRV`, `E2E` `USER_HAS_ACTIVE_BOOKING` |
| D4 | One ACTIVE booking per space | PASS | partial unique index + conditional claim, `SRV` concurrency, `E2E` 409 |
| D5 | Same-space concurrency: one winner, others 409 | PASS | `SRV` "concurrent bookings of the SAME space: exactly one wins" |
| D6 | Occupied/closed space cannot be booked | PASS | `SRV` admin ("closed space cannot be booked"), `E2E` conflict |
| D7 | User cannot read another user's booking | PASS | owner-scoped query + 404, `SRV` "another user's booking is 404" |

## E. Cancel / complete (60-second rule)

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| E1 | Cancel allowed while elapsed ≤ 60 000 ms (60th second included) | PASS | `SRV` @ 0 / 59 s / 60 s accepted; `CODE` `elapsedMs > CANCEL_WINDOW_MS` |
| E2 | Cancel rejected just after 60 s | PASS | `SRV` @ 60 001 ms → `CANCEL_WINDOW_EXPIRED`; `E2E` real 61.5 s |
| E3 | Cancel is free; booking CANCELLED; space freed | PASS | `SRV`, `E2E` availability restored, cancelled duration/cost null |
| E4 | Complete rejected at ≤ 60 000 ms | PASS | `SRV` @ 0 and exactly 60 000 ms → `COMPLETE_TOO_EARLY` |
| E5 | Complete allowed just after 60 s | PASS | `SRV` @ 60 001 ms, `E2E` after real 61.5 s |
| E6 | Complete stores end, duration, billable days, final cost; space freed | PASS | `SRV`, `E2E` end/duration/days/rate/cost |
| E7 | Cancel and complete cannot both succeed (race safe) | PASS | conditional `updateMany`, `SRV` race test |
| E8 | Eligibility decided by server clock only | PASS | `nowDate()`, DTO `canCancel/canComplete`, `CLI` phase clock is display-only |

## F. Pricing

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| F1 | Integer EGP, no floating point | PASS | integer columns + integer math, `SRV` pricing |
| F2 | `billableDays = ceil(durationSeconds / 86400)` (any started day counts) | PASS | `pricing.service.ts`, `SRV` 24h/24h+1s/48h/48h+1s |
| F3 | `finalCost = days × rate` using the rate saved at booking time | PASS | `SRV` "old booking keeps its SAVED rate" |
| F4 | Cancelled bookings have no cost | PASS | `SRV`, `CLI` transactions `—`, `E2E` |
| F5 | No payment processing | PASS (intentional absence) | README/API/DOC state cost records only |

## G. Admin

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| G1 | ADMIN-only API (USER 403, anonymous 401) | PASS | `SRV` admin authz, `E2E` invalid token; `requireRole` on whole router |
| G2 | Dashboard statistics from DB | PASS | `SRV` admin dashboard, `CLI` AdminOverview |
| G3 | Locations/spaces management; close/reopen with rules | PASS | `SRV` close/reopen suite, `CLI` AdminSpaces |
| G4 | Cannot close an OCCUPIED space (or one with an active booking) | PASS | `SRV` `SPACE_OCCUPIED` |
| G5 | Monitor active/completed/cancelled bookings, users, cars, activity, transactions | PASS | `SRV` admin monitoring, `CLI` admin tables, `CODE` |
| G6 | Transactions are lifecycle/cost records, not payments | PASS | API/DOC, `CLI` AdminTransactions |
| G7 | Admin pages protected in UI and server | PASS | `RoleRoute`, separate layout, `SRV` G1 |

## H. Simulation isolation (critical)

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| H1 | Simulation runs client-side only | PASS | `simulation.ts`, `AdminSimulation.tsx`, `CODE` |
| H2 | Run / pause / reset controls | PASS | `CLI` AdminSimulation + admin dashboards tests |
| H3 | Illustrative car enter/park/leave animation | PASS | `parking-scene` tests, `CODE` |
| H4 | No backend calls while running/pausing/resetting | PASS | `CLI` "without calling the backend at all" (fetch spy never called) |
| H5 | No API/socket imports or operational event names | PASS | static source guard `simulation-isolation.test.ts` |
| H6 | No writes to operational tables; server stub only | PASS | `SRV` simulation boundary (row counts unchanged); `GET /admin/simulation/status` |
| H7 | Emits no operational Socket.IO events | PASS | H4 + H5 |

## I. Realtime

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| I1 | JWT-authenticated socket; invalid token refused | PASS | `SRV` realtime, `CODE` |
| I2 | Server-assigned rooms; USER cannot join `admin` | PASS | `SRV` realtime |
| I3 | Events: booking created/cancelled/completed; space status/closed/reopened | PASS | `SRV` full lifecycle, `E2E` |
| I4 | Events published only after commit; failures publish nothing | PASS | `SRV` "published only after a successful commit" (3 tests) |
| I5 | Client treats events as invalidation, refetches; reconnect resync | PASS | `CLI` RealtimeSync (debounce, reconnect), `CODE` |
| I6 | Simulation emits no operational events | PASS | H4/H5, server boundary test |

## J. Security (application-level, not a penetration test)

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| J1 | ADMIN routes reject USER / anonymous | PASS | `SRV` admin authz |
| J2 | Booking ownership; non-owner 404 (no existence leak) | PASS | `SRV` bookings |
| J3 | No role self-assignment | PASS | `SRV` auth |
| J4 | Input validation (zod) + JSON size limit | PASS | schemas, `middleware/validate.ts`, `CODE` |
| J5 | Internal errors not leaked | PASS | error middleware → 500 `INTERNAL`, `CODE` |
| J6 | CORS restricted to `CLIENT_ORIGIN` (REST + socket) | PASS | `app.ts`, `realtime.ts`, `CODE` |
| J7 | Secrets / DB files not tracked | PASS | `.gitignore`, `git ls-files` review |
| J8 | Formal penetration test | NOT IMPLEMENTED | Out of scope; documented |

## K. Database integrity

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| K1 | Committed migration applies from zero | PASS | `DB` `migrate deploy` |
| K2 | Seed idempotent, never resets live status | PASS | `DB` seed twice + verify twice; `CODE` |
| K3 | Partial unique indexes for ACTIVE bookings | PASS | `DB` 2/2 indexes |
| K4 | Foreign keys valid; history preserved | PASS | `DB` no FK violations; `onDelete: Restrict` + snapshots |
| K5 | Transactions atomic; failed writes roll back | PASS | `runWriteTx`, `SRV` rollback/races |
| K6 | Existing user data preserved during audit | PASS | audit/e2e used separate DB files; `dev.db` untouched |

## L. Tests & build

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| L1 | Server test suite green | PASS | 59 passed / 6 files |
| L2 | Client test suite green | PASS | 98 passed / 16 files |
| L3 | Client typecheck + lint + production build | PASS | 0 errors / 0 errors / 172 modules |
| L4 | Server typecheck + build | PASS | after `b9671fb` |
| L5 | Real-backend no-mock journey | PASS | `E2E` ALL CHECKS PASSED (61.5 s real wait) |
| L6 | Automated browser UI suite | NOT IMPLEMENTED | No Playwright/Cypress tracked; UI covered by jsdom tests |

## M. UI / UX

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| M1 | Responsive mobile-first layout | PARTIAL | CSS reviewed + built; no automated visual/cross-browser test |
| M2 | Loading / empty / error states on data screens | PASS | `CLI` page/admin tests, `CODE` |
| M3 | Status never colour-only (text + icon) | PASS | `StatusBadge`, `CLI` assertions |
| M4 | Reduced-motion handling; decorative animation `aria-hidden` | PASS | CSS + `CODE` |
| M5 | EGP formatting centralised | PASS | `formatEgp`, `CLI` |
| M6 | Daily rate shown from server config | PASS | `CLI` dynamic-rate test (25 EGP) |

## N. Documentation & demo readiness

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| N1 | README: setup, env, DB, run, tests, limitations | PASS | `README.md` (updated) |
| N2 | Final API contract | PASS | `server/API.md` |
| N3 | Architecture / DB / API / business-rule summary | PASS | `docs/audit/ARCHITECTURE.md` |
| N4 | Test report with exact commands/results | PASS | `docs/audit/TEST-REPORT.md` |
| N5 | Traceability table | PASS | this file |
| N6 | Final delivery report | PASS | `docs/audit/FINAL-DELIVERY.md` |
| N7 | One-command install / dev; env template; seed | PASS | root `package.json`, `server/.env.example`, README |
| N8 | Documented reset procedure (destructive, opt-in) | PASS | README (`DOC`) |

## Out-of-scope / intentionally absent

These are **not defects** for this delivery; they are documented limits:

- Payment processing, refunds, invoices (system records cost; no money moves).
- Password reset, email verification, refresh tokens, server-side JWT revocation, rate limiting.
- Server-side occupancy time-series (admin chart is a client rolling sample).
- Real-world location data (demo placeholders; OSM tiles external).
- Multi-process scaling (SQLite single-writer; single backend process assumed).
