import { Link } from "react-router-dom";
import { Icon } from "../../shared/icons";
import { StatusBadge } from "../../shared/ui";
import { formatDateTime, formatDuration, formatEgp } from "../../shared/format";
import type { Booking } from "../../shared/types";
import { useLiveElapsedSeconds } from "./useLiveElapsedSeconds";

/**
 * One booking-history row. Everything shown comes from the backend DTO;
 * nothing is re-derived client-side beyond a smooth live tick for ACTIVE duration.
 */
export function BookingCard({ booking }: { booking: Booking }) {
  const elapsedSeconds = useLiveElapsedSeconds(booking);

  const durationSeconds =
    booking.status === "COMPLETED"
      ? (booking.durationSeconds ?? booking.elapsedSeconds)
      : booking.status === "ACTIVE"
        ? elapsedSeconds
        : booking.elapsedSeconds;

  return (
    <tr data-testid="booking-card">
      <td data-label="Status" className="cell-status">
        <span className="status-card"><StatusBadge status={booking.status} /></span>
        {booking.status === "ACTIVE" && (
          <Link className="btn btn--primary btn--sm" to="/app/active">
            View active booking <Icon name="active" />
          </Link>
        )}
      </td>
      <td data-label="Location">{booking.location.name}</td>
      <td data-label="Space" className="cell-code">{booking.space.spaceCode}</td>
      <td data-label="Car">{booking.car.name}</td>
      <td data-label="Start" className="is-num">{formatDateTime(booking.startedAt)}</td>
      <td data-label="End" className="is-num">{booking.endedAt ? formatDateTime(booking.endedAt) : "—"}</td>
      <td data-label="Duration" className="is-num">{formatDuration(durationSeconds)}</td>
      <td data-label="Final cost" className="is-num">{booking.finalCost !== null ? formatEgp(booking.finalCost) : "—"}</td>
    </tr>
  );
}

/** Table shell for the booking history. */
export function BookingsTable({ children }: { children: React.ReactNode }) {
  return (
    <div className="table-wrap">
      <table className="data-table" aria-label="Booking history">
        <thead>
          <tr>
            <th scope="col">Status</th>
            <th scope="col">Location</th>
            <th scope="col">Space</th>
            <th scope="col">Car</th>
            <th scope="col" className="is-num">Start</th>
            <th scope="col" className="is-num">End</th>
            <th scope="col" className="is-num">Duration</th>
            <th scope="col" className="is-num">Final cost</th>
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
