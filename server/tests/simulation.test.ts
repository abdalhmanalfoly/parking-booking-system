import { afterAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { app, bearer, makeAdmin, resetDb, restoreClock } from "./helpers.js";
import { prisma } from "../src/db/prisma.js";

beforeEach(resetDb);
afterAll(restoreClock);

describe("simulation boundary", () => {
  it("is an ADMIN-only stub that explicitly declares it does not touch operational data", async () => {
    const admin = await makeAdmin();
    const res = await request(app).get("/api/admin/simulation/status").set(bearer(admin.token));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ implemented: false, phase: 4, touchesOperationalData: false });
  });

  it("reading the simulation status changes no operational records", async () => {
    const admin = await makeAdmin();
    const count = () =>
      Promise.all([
        prisma.user.count(),
        prisma.car.count(),
        prisma.parkingLocation.count(),
        prisma.parkingSpace.count(),
        prisma.booking.count(),
        prisma.activityLog.count(),
      ]);
    const before = await count();
    await request(app).get("/api/admin/simulation/status").set(bearer(admin.token));
    expect(await count()).toEqual(before);
  });

  it("is not reachable by a USER", async () => {
    const admin = await makeAdmin();
    const userRes = await request(app).post("/api/auth/register").send({ name: "U", email: "u@sim.test", password: "password123" });
    expect(userRes.status).toBe(201);
    const res = await request(app).get("/api/admin/simulation/status").set(bearer(userRes.body.token));
    expect(res.status).toBe(403);
    expect(admin.token).toBeTruthy();
  });
});
