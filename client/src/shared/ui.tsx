import { useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";
import type { BookingStatus, SpaceStatus } from "./types";
import { STATUS_LABELS } from "./status-labels";
import { Icon } from "./icons";
import type { IconName } from "./icon-names";
import { STATUS_ICON } from "./icon-names";

export { STATUS_LABELS };

const statusClass = (status: SpaceStatus | BookingStatus) => `status status--${status.toLowerCase()}`;

/** Colour plus a text label and icon — never colour alone. */
export function StatusBadge({ status }: { status: SpaceStatus | BookingStatus }) {
  return (
    <span className={statusClass(status)}>
      <Icon name={STATUS_ICON[status] ?? "info"} />
      {STATUS_LABELS[status]}
    </span>
  );
}

export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="state" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <p className="state__text">{label}</p>
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
  retryLabel = "Try again",
}: {
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}) {
  return (
    <div className="state state--error" role="alert">
      <Icon name="alert" className="icon--lg" />
      <p className="state__text">{message}</p>
      {onRetry && (
        <button type="button" className="btn btn--ghost" onClick={onRetry}>
          {retryLabel}
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="state state--empty">
      <Icon name="info" className="icon--lg" />
      <p className="state__title">{title}</p>
      {description && <p className="state__text">{description}</p>}
      {action}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  eyebrow,
  action,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  action?: ReactNode;
}) {
  return (
    <header className="page__header">
      {eyebrow && <p className="page__eyebrow">{eyebrow}</p>}
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1 className="page__title">{title}</h1>
        {action}
      </div>
      {subtitle && <p className="page__subtitle">{subtitle}</p>}
    </header>
  );
}

export function Notice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "warning" }) {
  return (
    <p className={`notice notice--${tone}`} role="note">
      <Icon name={tone === "warning" ? "warning" : "info"} />
      <span>{children}</span>
    </p>
  );
}

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string;
}

/** Accessible labelled input: label is associated, error is announced via aria-describedby. */
export function TextField({ label, hint, error, id, className, ...inputProps }: TextFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className={`field${error ? " field--invalid" : ""}`}>
      <label className="field__label" htmlFor={inputId}>
        {label}
      </label>
      <input
        {...inputProps}
        id={inputId}
        className={`field__input${className ? ` ${className}` : ""}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
      />
      {hint && (
        <p className="field__hint" id={hintId}>
          {hint}
        </p>
      )}
      {error && (
        <p className="field__error" id={errorId}>
          {error}
        </p>
      )}
    </div>
  );
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "danger" | "ghost";
  icon?: IconName;
  busy?: boolean;
}

export function Button({ variant = "primary", className, type = "button", icon, busy, children, disabled, ...buttonProps }: ButtonProps) {
  const variantClass = variant === "primary" ? "btn--primary" : `btn--${variant}`;
  return (
    <button
      {...buttonProps}
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={`btn ${variantClass}${className ? ` ${className}` : ""}`}
    >
      {busy && <span className="spinner spinner--inline" aria-hidden="true" />}
      {icon && !busy && <Icon name={icon} />}
      {children}
    </button>
  );
}
