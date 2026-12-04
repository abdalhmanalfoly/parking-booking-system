import { useEffect, useId, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { bookingsApi } from "../api/bookings";
import { queryKeys } from "../lib/query";
import { useAuth } from "../features/auth/AuthContext";
import { formatDateTime, formatDuration, formatEgp } from "../shared/format";
import { errorMessage, serverMessage } from "../shared/errors";
import { useActiveBookingClock } from "../features/active-booking/useActiveBookingClock";
import { bookingPhase } from "../features/active-booking/phase";
import { Button, EmptyState, ErrorState, LoadingState, Notice, StatusBadge } from "../shared/ui";
import type { Booking } from "../shared/types";
import { ParkingScene } from "../features/parking-scene/ParkingScene";
import { baysFromCode } from "../features/parking-scene/scene-model";

type PendingAction = "cancel" | "complete" | null;

export function ActiveBookingPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [completed, setCompleted] = useState<Booking | null>(null);
  const [cancelled, setCancelled] = useState(false);

  const activeQuery = useQuery({
    queryKey: queryKeys.activeBooking,
    queryFn: async () => (await bookingsApi.list("ACTIVE")).bookings[0] ?? null,
    refetchInterval: 15_000,
    enabled: !!user,
  });

  if (activeQuery.isLoading) return <LoadingState label="Loading your active booking…" />;

  if (activeQuery.isError) {
    return (
      <ErrorState
        message={`Couldn't load your active booking. ${errorMessage(activeQuery.error)}`}
        onRetry={() => void activeQuery.refetch()}
      />
    );
  }

  const booking = activeQuery.data ?? null;

  if (!booking) {
    if (completed) return <CompleteSummary booking={completed} />;
    return (
      <section className="page">
        {cancelled && <Notice tone="info">Your booking was cancelled. No charge was applied.</Notice>}
        <EmptyState
          title="No active booking"
          description="You don't have a parking session in progress."
          action={<Link className="btn btn--primary" to="/app/locations">Find a parking spot</Link>}
        />
      </section>
    );
  }

  return (
    <ActiveBookingView
      booking={booking}
      pendingAction={pendingAction}
      actionError={actionError}
      onRequestAction={(action) => {
        setActionError(null);
        setPendingAction(action);
      }}
      onDismiss={() => setPendingAction(null)}
      onCancel={async () => {
        setActionError(null);
        try {
          await bookingsApi.cancel(booking.id);
          setPendingAction(null);
          setCancelled(true);
          await queryClient.invalidateQueries({ queryKey: queryKeys.bookings });
          await queryClient.invalidateQueries({ queryKey: queryKeys.locations });
          await activeQuery.refetch();
        } catch (error) {
          setActionError(actionFailure(error));
          await activeQuery.refetch();
        }
      }}
      onComplete={async () => {
        setActionError(null);
        try {
          const { booking: finished } = await bookingsApi.complete(booking.id);
          setPendingAction(null);
          setCompleted(finished);
          await queryClient.invalidateQueries({ queryKey: queryKeys.bookings });
          await queryClient.invalidateQueries({ queryKey: queryKeys.locations });
          await activeQuery.refetch();
        } catch (error) {
          setActionError(actionFailure(error));
          await activeQuery.refetch();
        }
      }}
    />
  );
}

function actionFailure(error: unknown): string {
  const server = serverMessage(error);
  const friendly = errorMessage(error);
  return server && server !== friendly ? `${friendly} (${server})` : friendly;
}

interface ActiveBookingViewProps {
  booking: Booking;
  pendingAction: PendingAction;
  actionError: string | null;
  onRequestAction: (action: Exclude<PendingAction, null>) => void;
  onDismiss: () => void;
  onCancel: () => Promise<void>;
  onComplete: () => Promise<void>;
}

function ActiveBookingView({
  booking,
  pendingAction,
  actionError,
  onRequestAction,
  onDismiss,
  onCancel,
  onComplete,
}: ActiveBookingViewProps) {
  const { correctedElapsedMs } = useActiveBookingClock(booking);
  const headingToSpace = bookingPhase(correctedElapsedMs) === "HeadingToSpace";
  // Server eligibility is authoritative; the local phase only labels the view.
  const showCancel = booking.canCancel;
  const showComplete = booking.canComplete;

  return (
    <section className="page" style={{ minWidth: 0, overflowWrap: "anywhere" }}>
      <h1 className="page__title">My active booking</h1>

      <div className="card stack">
        <ActiveCarScene spaceCode={booking.space.spaceCode} heading={headingToSpace} />
        <p>
          <StatusBadge status={booking.status} />{" "}
          <strong>{headingToSpace ? "Heading to space" : "Parked"}</strong>
        </p>
        <p className="muted">
          Booking reference: <code style={{ overflowWrap: "anywhere" }}>{booking.id}</code>
        </p>

        <dl className="details">
          <dt>Location</dt>
          <dd>{booking.location.name}</dd>
          <dt>Space</dt>
          <dd>{booking.space.spaceCode}</dd>
          <dt>Car</dt>
          <dd>{booking.car.name}</dd>
          <dt>Started</dt>
          <dd>{formatDateTime(booking.startedAt)}</dd>
          <dt>Live elapsed</dt>
          <dd>{formatDuration(correctedElapsedMs / 1000)}</dd>
          <dt>Estimated cost</dt>
          <dd>{booking.estimatedCost === null ? "—" : formatEgp(booking.estimatedCost)}</dd>
        </dl>

        <p className="muted">
          {booking.canCancel
            ? "You can cancel for free during the first 60 seconds."
            : "Cancellation is no longer possible. Complete the booking when you return to your car."}
        </p>

        {actionError && (
          <div className="notice notice--warning" role="alert">
            {actionError}
          </div>
        )}

        <div className="toolbar">
          {showCancel && (
            <Button variant="primary" onClick={() => onRequestAction("cancel")}>
              Cancel booking
            </Button>
          )}
          {showComplete && (
            <Button variant="primary" onClick={() => onRequestAction("complete")}>
              Complete booking
            </Button>
          )}
        </div>
      </div>

      {pendingAction === "cancel" && (
        <ActionDialog
          title="Cancel this booking?"
          description="Cancellation is free, but only within the first 60 seconds. The 60th second is included."
          confirmLabel="Yes, cancel booking"
          onConfirm={onCancel}
          onDismiss={onDismiss}
        />
      )}

      {pendingAction === "complete" && (
        <ActionDialog
          title="Complete this booking?"
          description="This ends your parking session. You are billed for each started 24-hour period; the cost is recorded, and no payment is processed here."
          confirmLabel="Yes, complete booking"
          onConfirm={onComplete}
          onDismiss={onDismiss}
        />
      )}
    </section>
  );
}

/** The booked bay: the car drives in while "heading to space", and sits parked afterwards. */
function ActiveCarScene({ spaceCode, heading }: { spaceCode: string; heading: boolean }) {
  const { bays, index } = baysFromCode(spaceCode);
  // Decide once on mount: a returning visitor to an already-parked car sees it parked, not driving in.
  const [startedHeading] = useState(heading);
  const phase = startedHeading ? "entering" : "parked";
  return (
    <ParkingScene
      bays={bays}
      highlight={index}
      labels={false}
      driveSeconds={5}
      actors={[{ id: "my-car", bay: index, phase, tone: "mine" }]}
    />
  );
}

function ActionDialog({
  title,
  description,
  confirmLabel,
  onConfirm,
  onDismiss,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
  onDismiss: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const headingId = useId();
  const ref = useRef<HTMLDivElement>(null);

  // Move keyboard focus into the confirmation so the next Tab lands on its actions.
  useEffect(() => {
    ref.current?.focus();
  }, []);

  // Prevent background scrolling while the confirmation is open.
  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  return (
    <div className="dialog-backdrop" onKeyDown={(event) => {
      if (event.key === "Escape" && !busy) onDismiss();
    }}>
      <div className="dialog" ref={ref} role="dialog" aria-modal="true" aria-labelledby={headingId} tabIndex={-1}>
        <div className="dialog__head">
          <h2 id={headingId} className="dialog__title">{title}</h2>
          <Button variant="ghost" icon="close" onClick={onDismiss} aria-label="Dismiss">
            <span className="sr-only">Dismiss</span>
          </Button>
        </div>
        <div className="dialog__body">{description}</div>
        <div className="dialog__actions">
          <Button variant="ghost" disabled={busy} onClick={onDismiss}>
            Keep booking
          </Button>
          <Button
            variant="primary"
            busy={busy}
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void onConfirm().finally(() => setBusy(false));
            }}
          >
            {busy ? "Working…" : confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

function CompleteSummary({ booking }: { booking: Booking }) {
  return (
    <section className="page stack">
      <h1 className="page__title">Booking completed</h1>
      <Notice tone="info">Your parking session has ended. No payment was processed.</Notice>
      <div className="card stack">
        <p><StatusBadge status={booking.status} /></p>
        <dl className="details">
          <dt>Location</dt>
          <dd>{booking.location.name}</dd>
          <dt>Space</dt>
          <dd>{booking.space.spaceCode}</dd>
          <dt>Started</dt>
          <dd>{formatDateTime(booking.startedAt)}</dd>
          <dt>Ended</dt>
          <dd>{formatDateTime(booking.endedAt)}</dd>
          <dt>Duration</dt>
          <dd>{booking.durationSeconds === null ? "—" : formatDuration(booking.durationSeconds)}</dd>
          <dt>Billable days</dt>
          <dd>{booking.billableDays ?? "—"}</dd>
          <dt>Daily rate</dt>
          <dd>{formatEgp(booking.dailyRateAtBooking)}</dd>
          <dt>Final cost</dt>
          <dd>{booking.finalCost === null ? "—" : formatEgp(booking.finalCost)}</dd>
        </dl>
        <Link className="btn btn--primary" to="/app/locations">Book another space</Link>
      </div>
    </section>
  );
}
