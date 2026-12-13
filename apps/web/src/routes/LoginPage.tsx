import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router";
import { ApiError } from "../api/client";
import { authApi } from "../api/gateway";
import { useAuth } from "../auth/AuthContext";
import { AlertIcon } from "../components/icons";
import { useDocumentMeta } from "../lib/useDocumentMeta";
import { safeReturnTo } from "../lib/returnTo";

export function LoginPage() {
  const { session, signIn } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const returnTo = safeReturnTo(params.get("returnTo"));

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useDocumentMeta({
    title: "Sign in · Gatepass",
    description: "Sign in to book seats and see your tickets.",
    path: "/login",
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
      const result = await authApi.login(email, password);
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
      <h1 className="page-title">Welcome back</h1>
      <p className="mt-2 text-sm text-muted">Sign in to book seats and see your tickets.</p>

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
            autoComplete="current-password"
            className="field"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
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
          {pending ? "Signing in…" : "Sign in"}
        </button>
      </form>

      <p className="mt-6 text-[0.8125rem] text-muted">
        New to Gatepass?{" "}
        <Link
          to={`/register?returnTo=${encodeURIComponent(returnTo)}`}
          className="font-semibold text-accent hover:text-accent-strong"
        >
          Create an account
        </Link>
      </p>
    </div>
  );
}
