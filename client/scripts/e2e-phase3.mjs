import { io } from "socket.io-client";

const ORIGIN = process.env.PARKING_API_ORIGIN ?? "http://localhost:4000";
const API = `${ORIGIN}/api`;
const stamp = Date.now();
let failures = 0;

function check(condition, label, detail = "") {
  if (condition) {
    console.log(`PASS ${label}`);
  } else {
    failures += 1;
    console.log(`FAIL ${label}${detail ? ` :: ${detail}` : ""}`);
  }
}

async function request(method, path, token, body) {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  return { status: response.status, data };
}

function connectedSocket(token) {
  return new Promise((resolve, reject) => {
    const socket = io(ORIGIN, { auth: { token }, transports: ["websocket"] });
    const timer = setTimeout(() => reject(new Error("socket connect timeout")), 5000);
    socket.on("connect", () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.on("connect_error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

function waitForEvent(socket, event, predicate = () => true, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`timeout waiting for ${event}`));
    }, timeoutMs);
    const handler = (payload) => {
      if (!predicate(payload)) return;
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(payload);
    };
    socket.on(event, handler);
  });
}

const register = async (label) => {
  const email = `e2e-${label}-${stamp}@example.com`;
  const response = await request("POST", "/auth/register", null, {
    name: `E2E ${label}`,
    email,
    password: "password123",
    role: "ADMIN",
  });
  check(response.status === 201, `register ${label} returns 201`, `status=${response.status}`);
  check(response.data?.user?.role === "USER", `register ${label} ignores client role`, response.data?.user?.role);
  check(Boolean(response.data?.token), `register ${label} returns a token`);
  return response.data;
};

const spacesFor = async (token, locationId) => {
  const response = await request("GET", `/locations/${locationId}/spaces`, token);
  check(response.status === 200, `spaces for ${locationId} load`, `status=${response.status}`);
  return response.data.spaces;
};

const main = async () => {
  // 1. Registration creates a user and exactly one car.
  const a = await register("a");
  const tokenA = a.token;
  const meA = await request("GET", "/auth/me", tokenA);
  check(meA.status === 200, "A /auth/me loads");
  check(meA.data?.user?.car?.name?.length > 0, "registration created one car", JSON.stringify(meA.data?.user?.car));

  // 3. Locations + spaces.
  const locations = await request("GET", "/locations", tokenA);
  check(locations.status === 200, "locations list loads");
  check(locations.data?.locations?.length === 5, "five demo locations", String(locations.data?.locations?.length));
  const location = locations.data.locations.find((loc) => (loc.spaceCounts?.AVAILABLE ?? 0) > 0);
  check(Boolean(location), "at least one location has an available space");
  check(location.spaceCounts?.AVAILABLE + location.spaceCounts?.OCCUPIED + location.spaceCounts?.CLOSED === location.total, "location counts add up");
  const spaces = await spacesFor(tokenA, location.id);
  check(spaces.length === 10, "ten spaces per location", String(spaces.length));

  // Socket as A.
  const socketA = await connectedSocket(tokenA);
  check(true, "A socket connects");

  // 4. Book space -> active -> cancel within 60 s; availability restored.
  const before = spaces.find((space) => space.status === "AVAILABLE");
  const createdEvent = waitForEvent(socketA, "booking:created");
  const create1 = await request("POST", "/bookings", tokenA, { spaceId: before.id });
  check(create1.status === 201, "A books an available space", `status=${create1.status} ${JSON.stringify(create1.data)}`);
  const booking1 = create1.data.booking;
  check(booking1.status === "ACTIVE", "new booking is ACTIVE");
  check(booking1.canCancel === true && booking1.canComplete === false, "new booking allows cancel only");
  const event1 = await createdEvent;
  check(event1?.booking?.id === booking1.id, "A received booking:created for own booking");

  const active = await request("GET", "/bookings?status=ACTIVE", tokenA);
  check(active.data?.bookings?.[0]?.id === booking1.id, "active booking list returns the booking");

  const occupiedSpaces = await spacesFor(tokenA, location.id);
  check(occupiedSpaces.find((space) => space.id === before.id)?.status === "OCCUPIED", "booked space becomes OCCUPIED");

  const cancelledEvent = waitForEvent(socketA, "booking:cancelled");
  const cancel1 = await request("PATCH", `/bookings/${booking1.id}/cancel`, tokenA);
  check(cancel1.status === 200 && cancel1.data?.booking?.status === "CANCELLED", "cancel inside 60 s succeeds");
  await cancelledEvent;
  check(true, "A received booking:cancelled");

  const restored = await spacesFor(tokenA, location.id);
  check(restored.find((space) => space.id === before.id)?.status === "AVAILABLE", "availability restored after cancel");

  // 5. Book -> wait >60 s -> complete -> cost summary.
  const second = restored.find((space) => space.status === "AVAILABLE");
  const create2 = await request("POST", "/bookings", tokenA, { spaceId: second.id });
  check(create2.status === 201, "A books a second space", `status=${create2.status}`);
  const booking2 = create2.data.booking;
  await new Promise((resolve) => setTimeout(resolve, 61_500));

  const refreshed2 = await request("GET", "/bookings?status=ACTIVE", tokenA);
  check(refreshed2.data?.bookings?.[0]?.canComplete === true, "after 60 s the server allows completion");
  check(refreshed2.data?.bookings?.[0]?.canCancel === false, "after 60 s the server refuses cancellation");

  const completedEvent = waitForEvent(socketA, "booking:completed");
  const complete2 = await request("PATCH", `/bookings/${booking2.id}/complete`, tokenA);
  check(complete2.status === 200 && complete2.data?.booking?.status === "COMPLETED", "completion succeeds", JSON.stringify(complete2.data));
  const completed = complete2.data.booking;
  check(completed.endedAt !== null, "completed booking has an end time");
  check(completed.durationSeconds >= 60, "completed booking has a duration", String(completed.durationSeconds));
  check(completed.billableDays === 1, "billable days recorded", String(completed.billableDays));
  check(completed.dailyRateAtBooking === 10, "daily rate snapshot recorded", String(completed.dailyRateAtBooking));
  check(completed.finalCost === 10, "final cost recorded", String(completed.finalCost));
  await completedEvent;
  check(true, "A received booking:completed");

  // 6 + 7. Second user, live availability and conflict.
  const b = await register("b");
  const tokenB = b.token;
  const socketB = await connectedSocket(tokenB);
  const conflictSpace = restored.find((space) => space.status === "AVAILABLE");
  const hold = await request("POST", "/bookings", tokenA, { spaceId: conflictSpace.id });
  check(hold.status === 201, "A holds a space for the conflict test", `status=${hold.status}`);

  // 7. Conflict: B has no active booking yet, so the space check is reached.
  const conflict = await request("POST", "/bookings", tokenB, { spaceId: conflictSpace.id });
  check(
    conflict.status === 409 &&
      (conflict.data?.error?.code === "SPACE_NOT_AVAILABLE" || conflict.data?.error?.code === "ACTIVE_BOOKING_CONFLICT"),
    "second user gets a space conflict",
    JSON.stringify(conflict.data)
  );

  // 6. Live availability: B books a different space and A receives the location event.
  const spaceEventForA = waitForEvent(socketA, "parking:space-status-updated");
  const bTarget = spaces.find((space) => space.status === "AVAILABLE" && space.id !== conflictSpace.id);
  const bCreate = await request("POST", "/bookings", tokenB, { spaceId: bTarget.id });
  check(bCreate.status === 201, "B books a different space", `status=${bCreate.status}`);
  const liveEvent = await spaceEventForA;
  check(liveEvent?.locationId === location.id, "A sees B's space-status event for the location");
  check(true, `B socket connected (${socketB.connected})`);

  // 8. Existing active booking rejection (checked before the space).
  const anyFree = restored.find((space) => space.status === "AVAILABLE" && space.id !== conflictSpace.id && space.id !== bTarget.id);
  const existing = await request("POST", "/bookings", tokenB, { spaceId: anyFree.id });
  check(existing.status === 409 && existing.data?.error?.code === "USER_HAS_ACTIVE_BOOKING", "existing active booking is rejected", JSON.stringify(existing.data));

  // 10. Invalid/expired token.
  const badToken = await request("GET", "/auth/me", "not-a-valid-token");
  check(badToken.status === 401 && badToken.data?.error?.code === "UNAUTHORIZED", "invalid token returns 401");

  // History filters.
  const historyCompleted = await request("GET", "/bookings?status=COMPLETED", tokenA);
  check(historyCompleted.data?.bookings?.every((booking) => booking.status === "COMPLETED"), "COMPLETED filter only returns completed");
  const historyCancelled = await request("GET", "/bookings?status=CANCELLED", tokenA);
  check(historyCancelled.data?.bookings?.some((booking) => booking.id === booking1.id), "CANCELLED filter includes the cancelled booking");

  socketA.disconnect();
  socketB.disconnect();

  console.log(failures === 0 ? "E2E: ALL CHECKS PASSED" : `E2E: ${failures} FAILURE(S)`);
  process.exit(failures === 0 ? 0 : 1);
};

main().catch((error) => {
  console.error("E2E CRASH", error);
  process.exit(2);
});
