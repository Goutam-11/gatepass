import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router";
import { ApiError } from "../api/client";
import { authApi } from "../api/gateway";
import { useAuth } from "../auth/AuthContext";
import { AlertIcon } from "../components/icons";
import { useDocumentMeta } from "../lib/useDocumentMeta";
import { safeReturnTo } from "../lib/returnTo";

export function RegisterPage() {
  const { session, signIn } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const returnTo = safeReturnTo(params.get("returnTo"));

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useDocumentMeta({
    title: "Create your account · Gatepass",
    description: "Book seats in seconds. Organizers can publish events after signing up.",
    path: "/register",
    type: "website",
  });

  if (session !== null) {
    return <Navigate to={returnTo} replace />;
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setPending(true);
    setError(null);

    try {
      // Register signs the new USER in directly (POST /api/auth/register → token).
      const result = await authApi.register(email, password);
      signIn(result);
      navigate(returnTo, { replace: true });
    } catch (failure) {
      setError(
        failure instanceof ApiError ? failure.message : "Something went wrong. Try again.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <h1 className="page-title">Create your account</h1>
      <p className="mt-2 text-sm text-muted">
        Book seats in seconds. Organizers can publish events after signing up.
      </p>

      <form className="mt-7 space-y-4" onSubmit={(event) => void onSubmit(event)}>
        <div>
          <label
            htmlFor="email"
            className="mb-1.5 block text-[0.8125rem] font-medium text-ink-2"
          >
            Email
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            className="field"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>

        <div>
          <label
            htmlFor="password"
            className="mb-1.5 block text-[0.8125rem] font-medium text-ink-2"
          >
            Password
          </label>
          <input
            id="password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            aria-describedby="password-hint"
            className="field"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <p id="password-hint" className="mt-1.5 text-[0.75rem] text-muted">
            At least 8 characters.
          </p>
        </div>

        {error !== null && (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-control bg-danger-soft px-3 py-2 text-[0.8125rem] text-danger"
          >
            <AlertIcon className="mt-px size-4 shrink-0" />
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="btn btn-primary btn-full"
        >
          {pending ? "Creating account…" : "Create account"}
        </button>
      </form>

      <p className="mt-6 text-[0.8125rem] text-muted">
        Already have an account?{" "}
        <Link
          to={`/login?returnTo=${encodeURIComponent(returnTo)}`}
          className="font-semibold text-accent hover:text-accent-strong"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}
