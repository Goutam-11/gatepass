import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useGeo } from "../lib/useGeo";

/**
 * D-geo: one request on mount, no throw, no permission prompt. The hook is the
 * only place that knows the endpoint; every failure is the same answer — null.
 */
function Probe() {
  const { city } = useGeo();
  return <span data-testid="city">{city ?? "none"}</span>;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubFetch(implementation: () => Promise<Response>): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(implementation);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("useGeo — the detected city, defensively", () => {
  it("asks /api/geo once and reports the city without blocking the first paint", async () => {
    const fetchMock = stubFetch(async () =>
      new Response(JSON.stringify({ city: "Jaipur", region: "RJ", country: "IN" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    const { rerender } = render(<Probe />);

    // The first render already has an answer: null. The fetch lands later.
    expect(screen.getByTestId("city")).toHaveTextContent("none");
    expect(await screen.findByText("Jaipur")).toBeInTheDocument();

    rerender(<Probe />);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/geo");
  });

  it("resolves to null when Cloudflare has no location", async () => {
    stubFetch(async () =>
      new Response(JSON.stringify({ city: null, region: null, country: null }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    render(<Probe />);
    await act(async () => {});

    expect(screen.getByTestId("city")).toHaveTextContent("none");
  });

  it("resolves to null when the endpoint is down", async () => {
    stubFetch(async () => new Response("{}", { status: 500 }));

    render(<Probe />);
    await act(async () => {});

    expect(screen.getByTestId("city")).toHaveTextContent("none");
  });

  it("resolves to null when the network throws, never throwing itself", async () => {
    stubFetch(async () => {
      throw new Error("offline");
    });

    render(<Probe />);
    await act(async () => {});

    expect(screen.getByTestId("city")).toHaveTextContent("none");
  });

  it("resolves to null when the body is not JSON", async () => {
    stubFetch(async () => new Response("<html>", { status: 200 }));

    render(<Probe />);
    await act(async () => {});

    expect(screen.getByTestId("city")).toHaveTextContent("none");
  });
});
