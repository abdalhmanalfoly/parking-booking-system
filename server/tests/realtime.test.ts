import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { io as connect, type Socket } from "socket.io-client";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app, book, cancel, clock, complete, makeAdmin, register, resetDb, restoreClock, SEC, spaceId, T0 } from "./helpers.js";
import { prisma } from "../src/db/prisma.js";
import { initRealtime } from "../src/modules/realtime/realtime.js";
import { publishEvent, resetPublisher, rooms, setPublisher, type DomainEvent } from "../src/modules/realtime/events.js";
import type { Server as IoServer } from "socket.io";
import request from "supertest";

let http: Server;
let io: IoServer;
let port: number;
let sockets: Socket[] = [];

beforeAll(async () => {
  http = createServer(app);
  io = initRealtime(http);
  await new Promise<void>((r) => http.listen(0, r));
  port = (http.address() as AddressInfo).port;
});
afterAll(async () => { restoreClock(); resetPublisher(); await new Promise((r) => http.close(r)); });
// resetDb() clears the publisher; re-attach the real socket publisher (same server instance) for each test.
const socketPublisher = { publish: (e: DomainEvent) => { io.to(e.rooms).emit(e.name, e.payload); } };
beforeEach(async () => { await resetDb(); setPublisher(socketPublisher); });
afterEach(() => { sockets.forEach((s) => s.close()); sockets = []; });

const open = (token?: string) =>
  new Promise<Socket>((resolve, reject) => {
    const s = connect(`http://localhost:${port}`, { auth: token ? { token } : {}, transports: ["websocket"], reconnection: false });
    sockets.push(s);
    s.on("connect", () => resolve(s));
    s.on("connect_error", (e) => reject(e));
  });
const next = (s: Socket, ev: string) => new Promise<any>((r) => s.once(ev, r));

describe("socket authentication", () => {
  it("refuses connections without a token or with a bad token", async () => {
    await expect(open()).rejects.toThrow("unauthorized");
    await expect(open("garbage")).rejects.toThrow("unauthorized");
  });
});

describe("socket rooms & events", () => {
  it("owner and admin get booking events; other users do not; space updates reach everyone, without private data", async () => {
    const admin = await makeAdmin();
    const alice = await register("Alice", "alice@test.com");
    const bob = await register("Bob", "bob@test.com");
    const sAdmin = await open(admin.token), sAlice = await open(alice.token), sBob = await open(bob.token);

    let bobGotBooking = false;
    sBob.on("booking:created", () => { bobGotBooking = true; });
    const aliceBooking = next(sAlice, "booking:created");
    const adminBooking = next(sAdmin, "booking:created");
    const bobSpace = next(sBob, "parking:space-status-updated");

    const res = await book(alice.token, await spaceId());
    expect(res.status).toBe(201);

    expect((await aliceBooking).booking.id).toBe(res.body.booking.id);
    expect((await adminBooking).booking.status).toBe("ACTIVE");
    const space = await bobSpace;
    expect(space.status).toBe("OCCUPIED");
    expect(Object.keys(space).sort()).toEqual(["locationId", "spaceId", "status"]); // no booking/user info
    expect(bobGotBooking).toBe(false);
  });

  it("admin monitoring receives the full booking lifecycle and space close/reopen", async () => {
    const admin = await makeAdmin();
    const alice = await register("Alice", "alice-lifecycle@test.com");
    const sAdmin = await open(admin.token);
    const sAlice = await open(alice.token);

    // create -> admin gets booking:created
    const sid1 = await spaceId("T1", "S01");
    const created = next(sAdmin, "booking:created");
    const r1 = await book(alice.token, sid1);
    expect((await created).booking.id).toBe(r1.body.booking.id);

    // cancel -> admin gets booking:cancelled
    const cancelled = next(sAdmin, "booking:cancelled");
    expect((await cancel(alice.token, r1.body.booking.id)).status).toBe(200);
    expect((await cancelled).booking.status).toBe("CANCELLED");

    // create -> complete after 60s -> admin gets booking:completed
    const sid2 = await spaceId("T1", "S02");
    const created2 = next(sAdmin, "booking:created");
    const r2 = await book(alice.token, sid2);
    await created2;
    clock.at(T0 + 61 * SEC);
    const completed = next(sAdmin, "booking:completed");
    expect((await complete(alice.token, r2.body.booking.id)).status).toBe(200);
    expect((await completed).booking.id).toBe(r2.body.booking.id);

    // close -> admin gets space-closed + status update; any user sees the status update
    const userSpaceUpdate = next(sAlice, "parking:space-status-updated");
    const closed = next(sAdmin, "parking:space-closed");
    const closedStatus = next(sAdmin, "parking:space-status-updated");
    const closeRes = await request(app).patch(`/api/admin/spaces/${sid1}/close`).set({ Authorization: `Bearer ${admin.token}` });
    expect(closeRes.status).toBe(200);
    expect((await closed).status).toBe("CLOSED");
    expect((await closedStatus).status).toBe("CLOSED");
    expect((await userSpaceUpdate).status).toBe("CLOSED");

    // reopen -> admin and users get the reopen event
    const reopened = next(sAlice, "parking:space-reopened");
    const reopenRes = await request(app).patch(`/api/admin/spaces/${sid1}/reopen`).set({ Authorization: `Bearer ${admin.token}` });
    expect(reopenRes.status).toBe(200);
    expect((await reopened).status).toBe("AVAILABLE");
  });

  it("a non-admin socket cannot join the admin room and never receives admin-only traffic", async () => {
    const admin = await makeAdmin();
    const alice = await register("Alice", "alice@test.com");
    const sAdmin = await open(admin.token), sAlice = await open(alice.token);
    let aliceGotAdminOnly = false;
    sAlice.on("test:admin-only", () => { aliceGotAdminOnly = true; });
    sAlice.emit("join", "admin"); // no such handler exists
    sAlice.emit("location:subscribe", "admin"); // only creates the public room `location:admin`, never `admin`

    const adminGot = next(sAdmin, "test:admin-only");
    publishEvent({ name: "test:admin-only", rooms: [rooms.admin], payload: {} });
    await adminGot; // delivered to admin in the same emit pass; if Alice were in the room she'd have it too
    expect(aliceGotAdminOnly).toBe(false);
  });
});

describe("events are published only after a successful commit", () => {
  function spy() {
    const events: DomainEvent[] = [];
    const commitChecks: Promise<boolean>[] = [];
    setPublisher({
      publish: (e) => {
        events.push(e);
        const p = e.payload as { booking?: { id: string; status: string } };
        // At publish time the change must already be visible from a separate read = committed.
        if (p.booking) commitChecks.push(prisma.booking.findFirst({ where: { id: p.booking.id, status: p.booking.status as any } }).then(Boolean));
      },
    });
    return { events, commitChecks };
  }

  it("create / cancel / complete publish exactly their events, after commit", async () => {
    const a = await register("A", "a@test.com");
    const b = await register("B", "b@test.com");
    const s = spy();

    const r1 = await book(a.token, await spaceId("T1", "S01"));
    expect(s.events.map((e) => e.name)).toEqual(["booking:created", "parking:space-status-updated"]);
    await cancel(a.token, r1.body.booking.id);
    expect(s.events.map((e) => e.name).slice(2)).toEqual(["booking:cancelled", "parking:space-status-updated"]);

    const r2 = await book(b.token, await spaceId("T1", "S02"));
    clock.at(T0 + 120 * SEC);
    await complete(b.token, r2.body.booking.id);
    expect(s.events.map((e) => e.name)).toContain("booking:completed");
    expect((await Promise.all(s.commitChecks)).every(Boolean)).toBe(true);
  });

  it("failed operations publish nothing", async () => {
    const a = await register("A", "a@test.com");
    const b = await register("B", "b@test.com");
    const sid = await spaceId();
    const r = await book(a.token, sid);
    const s = spy();

    expect((await book(b.token, sid)).status).toBe(409); // occupied
    expect((await book(a.token, await spaceId("T1", "S02"))).status).toBe(409); // second active
    expect((await book(b.token, "missing")).status).toBe(404);
    expect((await complete(a.token, r.body.booking.id)).status).toBe(409); // too early
    clock.at(T0 + 61 * SEC);
    expect((await cancel(a.token, r.body.booking.id)).status).toBe(409); // window expired
    expect((await cancel(b.token, r.body.booking.id)).status).toBe(404); // not owner
    expect(s.events).toHaveLength(0);
  });

  it("failed admin close publishes nothing", async () => {
    const admin = await makeAdmin();
    const a = await register("A", "a@test.com");
    const sid = await spaceId();
    await book(a.token, sid);
    const s = spy();
    const res = await request(app).patch(`/api/admin/spaces/${sid}/close`).set({ Authorization: `Bearer ${admin.token}` });
    expect(res.status).toBe(409);
    expect(s.events).toHaveLength(0);
  });
});
