import { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { runWriteTx } from "../../db/transaction.js";
import { conflict, notFound } from "../../shared/errors.js";
import { Actions, CANCEL_WINDOW_MS, CANCEL_WINDOW_SECONDS } from "../../shared/constants.js";
import { nowDate } from "../../shared/clock.js";
import { calculateFinalCost, getCurrentDailyRate } from "../pricing/pricing.service.js";
import { logActivity } from "../activity-logs/activity-logs.service.js";
import { Events, publishEvent, rooms } from "../realtime/events.js";
import { toBookingDto } from "./bookings.dto.js";

type SpaceInfo = { id: string; locationId: string; status: "AVAILABLE" | "OCCUPIED" | "CLOSED" };

/** Called only after a transaction has committed. */
function publishSpaceStatus(space: SpaceInfo) {
  publishEvent({
    name: Events.SPACE_STATUS_UPDATED,
    rooms: [rooms.spaces, rooms.location(space.locationId), rooms.admin],
    payload: { spaceId: space.id, locationId: space.locationId, status: space.status },
  });
}

// ---------- create ----------
export async function createBooking(userId: string, spaceId: string) {
  let committed;
  try {
    committed = await runWriteTx(async (tx) => {
      const car = await tx.car.findUnique({ where: { userId } });
      if (!car) throw conflict("Your account has no car", "NO_CAR");

      if (await tx.booking.findFirst({ where: { userId, status: "ACTIVE" }, select: { id: true } }))
        throw conflict("You already have an active booking", "USER_HAS_ACTIVE_BOOKING");

      const space = await tx.parkingSpace.findUnique({ where: { id: spaceId }, include: { location: true } });
      if (!space) throw notFound("Parking space not found");

      // Atomic claim: only one concurrent request can flip AVAILABLE -> OCCUPIED.
      const claimed = await tx.parkingSpace.updateMany({ where: { id: spaceId, status: "AVAILABLE" }, data: { status: "OCCUPIED" } });
      if (claimed.count === 0) throw conflict("This space is not available", "SPACE_NOT_AVAILABLE");

      const startedAt = nowDate(); // server time = billing start
      const booking = await tx.booking.create({
        data: {
          userId, carId: car.id, spaceId, locationId: space.locationId,
          status: "ACTIVE", startedAt,
          dailyRateAtBooking: getCurrentDailyRate(),
          carNameSnapshot: car.name,
          locationNameSnapshot: space.location.name,
          spaceCodeSnapshot: space.spaceCode,
        },
      });
      await logActivity(tx, {
        actorId: userId, action: Actions.BOOKING_CREATED, entityType: "Booking", entityId: booking.id,
        metadata: { spaceId, locationId: space.locationId, spaceCode: space.spaceCode, dailyRateAtBooking: booking.dailyRateAtBooking },
      });
      return { booking, space: { id: space.id, locationId: space.locationId, status: "OCCUPIED" as const } };
    });
  } catch (e) {
    // The partial unique indexes are the last line of defence (e.g. a second process): report as a normal conflict.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      throw conflict("Booking conflicts with an existing active booking", "ACTIVE_BOOKING_CONFLICT");
    throw e;
  }

  // ---- transaction committed: now (and only now) notify ----
  const dto = toBookingDto(committed.booking, nowDate());
  publishEvent({ name: Events.BOOKING_CREATED, rooms: [rooms.user(userId), rooms.admin], payload: { booking: dto } });
  publishSpaceStatus(committed.space);
  return dto;
}

// ---------- cancel ----------
export async function cancelBooking(userId: string, bookingId: string) {
  const committed = await runWriteTx(async (tx) => {
    // Non-owners get 404 (same as a missing booking) so existence isn't leaked.
    const b = await tx.booking.findFirst({ where: { id: bookingId, userId } });
    if (!b) throw notFound("Booking not found");
    if (b.status !== "ACTIVE") throw conflict(`Booking is already ${b.status}`, "BOOKING_NOT_ACTIVE");

    const now = nowDate();
    const elapsedMs = now.getTime() - b.startedAt.getTime();
    if (elapsedMs > CANCEL_WINDOW_MS)
      throw conflict(`Cancellation is only allowed within ${CANCEL_WINDOW_SECONDS} seconds of booking`, "CANCEL_WINDOW_EXPIRED");

    // Conditional update: loses cleanly if complete/cancel already changed the booking.
    const upd = await tx.booking.updateMany({ where: { id: b.id, status: "ACTIVE" }, data: { status: "CANCELLED", cancelledAt: now, endedAt: now } });
    if (upd.count === 0) throw conflict("Booking was modified by another request", "BOOKING_NOT_ACTIVE");
    await tx.parkingSpace.update({ where: { id: b.spaceId }, data: { status: "AVAILABLE" } }); // no cost is calculated for a cancellation
    await logActivity(tx, { actorId: userId, action: Actions.BOOKING_CANCELLED, entityType: "Booking", entityId: b.id, metadata: { spaceId: b.spaceId, elapsedMs } });

    return { booking: await tx.booking.findUniqueOrThrow({ where: { id: b.id } }), space: { id: b.spaceId, locationId: b.locationId, status: "AVAILABLE" as const } };
  });

  const dto = toBookingDto(committed.booking, nowDate());
  publishEvent({ name: Events.BOOKING_CANCELLED, rooms: [rooms.user(userId), rooms.admin], payload: { booking: dto } });
  publishSpaceStatus(committed.space);
  return dto;
}

// ---------- complete ("retrieve car") ----------
export async function completeBooking(userId: string, bookingId: string) {
  const committed = await runWriteTx(async (tx) => {
    const b = await tx.booking.findFirst({ where: { id: bookingId, userId } });
    if (!b) throw notFound("Booking not found");
    if (b.status !== "ACTIVE") throw conflict(`Booking is already ${b.status}`, "BOOKING_NOT_ACTIVE");

    const endedAt = nowDate();
    const elapsedMs = endedAt.getTime() - b.startedAt.getTime();
    if (elapsedMs <= CANCEL_WINDOW_MS)
      throw conflict(`Booking can be completed only after ${CANCEL_WINDOW_SECONDS} seconds; within that window you may cancel instead`, "COMPLETE_TOO_EARLY");

    // Whole seconds, rounding UP: any started second counts. Billing starts at booking confirmation.
    const durationSeconds = Math.ceil(elapsedMs / 1000);
    const { billableDays, finalCost } = calculateFinalCost(durationSeconds, b.dailyRateAtBooking); // saved rate, not the current one

    const upd = await tx.booking.updateMany({
      where: { id: b.id, status: "ACTIVE" },
      data: { status: "COMPLETED", endedAt, durationSeconds, billableDays, finalCost },
    });
    if (upd.count === 0) throw conflict("Booking was modified by another request", "BOOKING_NOT_ACTIVE");
    await tx.parkingSpace.update({ where: { id: b.spaceId }, data: { status: "AVAILABLE" } });
    await logActivity(tx, { actorId: userId, action: Actions.BOOKING_COMPLETED, entityType: "Booking", entityId: b.id, metadata: { spaceId: b.spaceId, durationSeconds, billableDays, finalCost } });

    return { booking: await tx.booking.findUniqueOrThrow({ where: { id: b.id } }), space: { id: b.spaceId, locationId: b.locationId, status: "AVAILABLE" as const } };
  });

  const dto = toBookingDto(committed.booking, nowDate());
  publishEvent({ name: Events.BOOKING_COMPLETED, rooms: [rooms.user(userId), rooms.admin], payload: { booking: dto } });
  publishSpaceStatus(committed.space);
  return dto;
}

// ---------- reads (own bookings only) ----------
export async function listMyBookings(userId: string, status?: string) {
  const where: Prisma.BookingWhereInput = { userId };
  if (status === "ACTIVE" || status === "COMPLETED" || status === "CANCELLED") where.status = status;
  const rows = await prisma.booking.findMany({ where, orderBy: { startedAt: "desc" } });
  const now = nowDate();
  return rows.map((b) => toBookingDto(b, now));
}

export async function getMyBooking(userId: string, bookingId: string) {
  const b = await prisma.booking.findFirst({ where: { id: bookingId, userId } });
  if (!b) throw notFound("Booking not found");
  return toBookingDto(b, nowDate());
}
