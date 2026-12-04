import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../features/auth/AuthContext";
import { Button, Notice, TextField } from "../shared/ui";
import { Icon } from "../shared/icons";

export function LoginPage() {
  const { login, sessionExpired } = useAuth();
  const nav = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErr("");
    setSubmitting(true);
    try {
      const profile = await login(email, password);
      if (profile.role === "ADMIN") nav("/admin");
      else nav(from && from.startsWith("/app") ? from : "/app/locations");
    } catch (x) {
      setErr(x instanceof Error ? x.message : "Invalid email or password");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="auth-shell">
      <div className="auth-layout">
        <section className="auth-hero" aria-label="About Parking">
          <span className="auth-brand"><Icon name="pin" /> Parking</span>
          <h2>Parking that fits your day.</h2>
          <p className="muted">Find a space, reserve it in seconds, and manage your session from one calm, clear place.</p>
        </section>
        <section className="stack">
          <span className="auth-brand"><Icon name="pin" /> Parking</span>
          <header className="page__header">
            <h1 className="page__title">Log in</h1>
            <p className="auth-subtitle">Welcome back. Sign in to manage your bookings.</p>
          </header>
          {sessionExpired && <Notice tone="warning">Your session has expired. Please log in again.</Notice>}
          <form className="card auth card--raised auth-card stack" onSubmit={submit} noValidate>
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <TextField
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
            {err && <p className="error" role="alert">{err}</p>}
            <Button type="submit" icon="login" busy={submitting} disabled={email.trim() === "" || password === ""}>
              {submitting ? "Logging in…" : "Log in"}
            </Button>
            <p className="muted">No account? <Link to="/register">Create one</Link></p>
          </form>
        </section>
      </div>
    </main>
  );
}
