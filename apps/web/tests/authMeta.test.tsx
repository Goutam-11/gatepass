import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { AuthProvider } from "../src/auth/AuthContext";
import { SITE_ORIGIN } from "../src/lib/documentMeta";
import { LoginPage } from "../src/routes/LoginPage";
import { RegisterPage } from "../src/routes/RegisterPage";

/**
 * The two auth screens are the pages a stranger lands on from a search result,
 * so they get their own title and description rather than inheriting the
 * dashboard's. The router is a `MemoryRouter`: only the path matters here.
 */
const STATIC_HEAD = `
  <title>Gatepass — static title</title>
  <meta name="description" content="Static description." />
  <link rel="canonical" href="https://gatepass.goutamkumar-sharmq.workers.dev/" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="Gatepass — static title" />
  <meta property="og:description" content="Static description." />
  <meta property="og:url" content="https://gatepass.goutamkumar-sharmq.workers.dev/" />
  <meta name="robots" content="index, follow" />
`;

function meta(selector: string): string | null {
  return document.head.querySelector(selector)?.getAttribute("content") ?? null;
}

function canonical(): string | null {
  return document.head.querySelector('link[rel="canonical"]')?.getAttribute("href") ?? null;
}

function renderAt(path: string, page: ReactNode) {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>{page}</MemoryRouter>
    </AuthProvider>,
  );
}

beforeEach(() => {
  document.head.innerHTML = STATIC_HEAD;
});

describe("auth routes — their own head, not the dashboard's", () => {
  it("titles the login page and describes what signing in is for", () => {
    renderAt("/login", <LoginPage />);

    expect(document.title).toBe("Sign in · Gatepass");
    expect(meta('meta[name="description"]')).toBe(
      "Sign in to book seats and see your tickets.",
    );
    expect(canonical()).toBe(`${SITE_ORIGIN}/login`);
    expect(meta('meta[property="og:type"]')).toBe("website");
    expect(meta('meta[name="robots"]')).toBe("index, follow");
  });

  it("gives registration its own title, description and canonical", () => {
    renderAt("/register", <RegisterPage />);

    expect(document.title).toBe("Create your account · Gatepass");
    expect(meta('meta[name="description"]')).toContain("Book seats in seconds");
    expect(canonical()).toBe(`${SITE_ORIGIN}/register`);
  });

  it("does not let the second auth page inherit the first one's title", () => {
    const { unmount } = renderAt("/login", <LoginPage />);
    expect(document.title).toBe("Sign in · Gatepass");

    unmount();

    renderAt("/register", <RegisterPage />);
    expect(document.title).toBe("Create your account · Gatepass");
  });
});
