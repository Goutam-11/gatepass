import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authApi, eventsApi } from "../../api/gateway";
import type { AuthResponse, EventDto, Page, Role } from "../../api/types";
import { AuthProvider } from "../../auth/AuthContext";
import { OrganizerPage } from "../../routes/OrganizerPage";

/**
 * Stubs only: the gateway is the seam, so no test reaches `fetch`. The session
 * is pre-written into localStorage with the exact key and shape `AuthContext`
 * reads, which is how a reloaded tab looks.
 */
vi.mock("../../api/gateway", () => ({
  authApi: { becomeOrganizer: vi.fn(), login: vi.fn(), register: vi.fn() },
  eventsApi: { book: vi.fn(), create: vi.fn(), list: vi.fn(), mine: vi.fn() },
}));

const SESSION_KEY = "gatepass.session.v1";
const ACCOUNT = { id: "usr_1", email: "organizer@example.com" };
const ORGANIZER: AuthResponse = {
  token: "token-organizer",
  user: { ...ACCOUNT, role: "ORGANIZER" },
};

function writeSession(role: Role): void {
  localStorage.setItem(
    SESSION_KEY,
    JSON.stringify({ token: `token-${role}`, user: { ...ACCOUNT, role } }),
  );
}

function emptyPage(): Page<EventDto> {
  return { data: [], meta: { page: 1, pageSize: 48, total: 0 } };
}

/** Every render gets its own client so no test inherits another's cache. */
function renderPage(): QueryClient {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter>
          <OrganizerPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );

  return client;
}

beforeEach(() => {
  vi.mocked(eventsApi.mine).mockResolvedValue(emptyPage());
});

describe("OrganizerPage — the role gate", () => {
  it("offers a USER the promotion instead of the console", () => {
    writeSession("USER");
    renderPage();

    expect(screen.getByRole("button", { name: "Become an organizer" })).toBeEnabled();
    expect(screen.getByText("Publish your own events on Gatepass.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "New event" })).not.toBeInTheDocument();
  });

  it("promotes a USER in place and reveals the console without a reload", async () => {
    writeSession("USER");
    vi.mocked(authApi.becomeOrganizer).mockResolvedValue(ORGANIZER);
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Become an organizer" }));

    expect(
      await screen.findByRole("heading", { name: "New event" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Become an organizer" })).not.toBeInTheDocument();
    expect(authApi.becomeOrganizer).toHaveBeenCalledTimes(1);
  });
});
