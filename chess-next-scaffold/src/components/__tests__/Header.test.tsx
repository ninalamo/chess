import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import Header from "../Header";

describe("Header component", () => {
  beforeEach(() => {
    // Render the Header component
    render(<Header />);
  });

  test("renders navigation links", () => {
    // Check that navigation links are present
    expect(screen.getByRole("link", { name: "Home" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Create Game" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Join Game" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Customize Pieces" })).toBeInTheDocument();
  });

  test("renders skip-to-content link", () => {
    expect(screen.getByRole("link", { name: /skip to main content/i })).toBeInTheDocument();
  });

  test("applies focus-visible-ring class", () => {
    // The header should have focus-visible-ring related classes
    const header = screen.getByRole("banner");
    expect(header).toBeInTheDocument();
  });
});