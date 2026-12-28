import { render, screen, fireEvent } from "@testing-library/react";
import { vi, describe, expect, it } from "vitest";

import { GameSetup, defaultOnStart } from "@/components/setup/GameSetup";

describe("GameSetup", () => {
  it("renders difficulty selector and start button (default, disabled)", () => {
    const onStart = vi.fn();
    render(<GameSetup onStart={onStart} />);

    const difficultySelect = screen.getByRole("combobox");
    expect(difficultySelect).toBeInTheDocument();

    const startButton = screen.getByRole("button", { name: /Start/ });
    expect(startButton).toBeDisabled();
    expect(onStart).not.toHaveBeenCalled();
  });

  it("enables start button when difficulty is selected", () => {
    const onStart = vi.fn();
    render(<GameSetup onStart={onStart} />);

    const difficultySelect = screen.getByRole("combobox");
    fireEvent.change(difficultySelect, { target: { value: "easy" } });

    const startButton = screen.getByRole("button", { name: /Start/ });
    expect(startButton).not.toBeDisabled();
    expect(onStart).not.toHaveBeenCalled(); // not called until click
  });

  it("calls onStart when start button clicked with difficulty selected", () => {
    const onStart = vi.fn();
    render(<GameSetup onStart={onStart} />);

    const difficultySelect = screen.getByRole("combobox");
    fireEvent.change(difficultySelect, { target: { value: "hard" } });

    const startButton = screen.getByRole("button", { name: /Start/ });
    startButton.click();

    expect(onStart).toHaveBeenCalledWith("hard");
  });

  it("renders classic chess theme heading", () => {
    const onStart = vi.fn();
    render(<GameSetup onStart={onStart} />);

    const title = screen.getByRole("heading", { level: 1, name: /pokemon chess/i });
    expect(title).toBeInTheDocument();
  });

  it("displays difficulty options", () => {
    const onStart = vi.fn();
    render(<GameSetup onStart={onStart} />);

    const options = screen.getAllByRole("option");
    expect(options).toHaveLength(4); // default + easy + medium + hard
    expect(options[1]).toHaveTextContent("Easy");
    expect(options[2]).toHaveTextContent("Medium");
    expect(options[3]).toHaveTextContent("Hard");
  });
});