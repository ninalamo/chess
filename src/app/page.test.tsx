import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Home from "@/app/page";

describe("Home page", () => {
  it("renders an accessible chess heading", () => {
    render(<Home />);

    expect(
      screen.getByRole("heading", { level: 1, name: /pokemon chess/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("main")).toBeInTheDocument();
  });
});
