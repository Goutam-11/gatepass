import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { StatusChip } from "./StatusChip";

const { geoMock } = vi.hoisted(() => ({
  geoMock: vi.fn<() => { city: string | null }>(),
}));

vi.mock("../lib/useGeo", () => ({
  useGeo: () => geoMock(),
}));

beforeEach(() => {
  geoMock.mockReset();
  geoMock.mockReturnValue({ city: null });
});

describe("StatusChip — the city and the zone", () => {
  it("names the detected city", () => {
    geoMock.mockReturnValue({ city: "Udaipur" });

    render(<StatusChip />);

    expect(screen.getByText("Udaipur · IST")).toBeInTheDocument();
  });

  it("falls back to the neutral label while the city is unknown", () => {
    render(<StatusChip />);

    expect(screen.getByText("All times IST")).toBeInTheDocument();
    expect(screen.queryByText(/Jaipur/)).not.toBeInTheDocument();
  });

  it("keeps the pulse dot decorative", () => {
    const { container } = render(<StatusChip />);

    expect(container.querySelector(".pulse-dot")).toHaveAttribute("aria-hidden", "true");
  });
});
