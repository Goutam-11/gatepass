import { Link } from "react-router";

export function NotFoundPage() {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center px-4 text-center">
      <p className="text-sm font-medium tracking-widest text-muted uppercase">404</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">This page does not exist.</h1>
      <Link
        to="/"
        className="btn mt-6 bg-ink px-4 py-2 text-white hover:bg-ink/85"
      >
        Back to events
      </Link>
    </div>
  );
}
