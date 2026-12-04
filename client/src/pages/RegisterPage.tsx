import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../features/auth/AuthContext";
import { Button, Notice, TextField } from "../shared/ui";
import { Icon } from "../shared/icons";

export function RegisterPage() {
  const { register } = useAuth();
  const nav = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErr("");
    if (password.length < 8) {
      setErr("Password must be at least 8 characters.");
      return;
    }
    if (!name.trim()) {
      setErr("Please enter your name.");
      return;
    }
    setSubmitting(true);
    try {
      await register(name, email, password);
      nav(from && from.startsWith("/app") ? from : "/app/locations");
    } catch (x) {
      setErr(x instanceof Error ? x.message : "Failed to create account");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="auth-shell">
      <div className="auth-layout">
        <section className="auth-hero" aria-label="About Parking">
          <span className="auth-brand"><Icon name="pin" /> Parking</span>
          <h2>Your space, ready when you are.</h2>
          <p className="muted">One account, one car, and a straightforward way to park. No forms at the meter.</p>
        </section>
        <section className="stack">
          <span className="auth-brand"><Icon name="pin" /> Parking</span>
          <header className="page__header">
            <h1 className="page__title">Create account</h1>
            <p className="auth-subtitle">A minute to set up. Parking takes seconds after that.</p>
          </header>
          <form className="card auth card--raised auth-card stack" onSubmit={submit} noValidate>
        <TextField
          label="Name"
          name="name"
          autoComplete="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <TextField
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters."
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
          {err && <p className="error" role="alert">{err}</p>}
          <Button type="submit" icon="plus" busy={submitting} disabled={submitting || password.length < 8 || name.trim() === ""}>
            {submitting ? "Creating account…" : "Create account"}
          </Button>
          <p className="muted">Have an account? <Link to="/login">Log in</Link></p>
          <Notice tone="info">Your car is created automatically as <strong>{name.trim() ? `${name.trim().split(/\s+/)[0]}'s Car` : "your car"}</strong>.</Notice>
        </form>
        </section>
      </div>
    </main>
  );
}
