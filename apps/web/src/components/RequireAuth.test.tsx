import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useSearchParams } from "react-router";
import { describe, expect, it } from "vitest";
import { AuthProvider } from "../auth/AuthContext";
import { writeSession } from "../auth/session";
import { RequireAuth } from "./RequireAuth";

function LoginProbe() {
  const [params] = useSearchParams();
  return <p>login returnTo={params.get("returnTo") ?? "none"}</p>;
}

function renderAt(path: string) {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route
            path="/bookings"
            element={
              <RequireAuth>
                <p>your tickets</p>
              </RequireAuth>
            }
          />
          <Route path="/login" element={<LoginProbe />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe("RequireAuth — §7.5, a guarded page redirects with its path", () => {
  it("sends a visitor without a session to login, preserving the whole path and query", () => {
    renderAt("/bookings?page=2&pageSize=24");

    expect(screen.getByText("login returnTo=/bookings?page=2&pageSize=24")).toBeInTheDocument();
    expect(screen.queryByText("your tickets")).not.toBeInTheDocument();
  });

  it("renders the guarded page when a session exists", () => {
    writeSession({
      token: "token-123",
      user: { id: "u-1", email: "reader@gatepass.dev", role: "USER" },
    });

    renderAt("/bookings");

    expect(screen.getByText("your tickets")).toBeInTheDocument();
  });
});
