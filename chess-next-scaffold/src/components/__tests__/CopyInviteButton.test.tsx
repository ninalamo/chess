import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import CopyInviteButton from "../CopyInviteButton";

describe("CopyInviteButton component", () => {
  beforeEach(() => {
    // Mock the Clipboard API
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async () => {},
      },
      writable: true,
    });
  });

  test("copies URL to clipboard and announces success", async () => {
    const testUrl = "http://localhost:3000/join/abc123";
    render(<CopyInviteButton url={testUrl} />);

    // Click the copy button
    const button = screen.getByRole("button", {
      name: /copy/i,
    });
    await fireEvent.click(button);

    // Check that the aria-live region announces success
    const liveRegion = screen.getByRole("status", {
      name: /copied to clipboard/i,
    });
    expect(liveRegion).toBeInTheDocument();

    // Verify the button text changed to "Copied!"
    expect(button).toHaveTextContent("Copied!");
  });

  test("handles copy failure gracefully and announces error", async () => {
    // Make the Clipboard API throw
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async () => {
          throw new Error("Clipboard unavailable");
        },
      },
      writable: true,
    });

    render(<CopyInviteButton url="http://localhost:3000/join/abc123" />);

    const button = screen.getByRole("button", { name: /copy/i });
    await fireEvent.click(button);

    // Check that the aria-live region announces failure
    const liveRegion = screen.getByRole("status", {
      name: /copy failed/i,
    });
    expect(liveRegion).toBeInTheDocument();

    // Button should revert to "Copy"
    expect(button).toHaveTextContent("Copy");
  });

  test("uses fallback URL when no url prop provided", async () => {
    render(<CopyInviteButton />);

    const button = screen.getByRole("button", { name: /copy/i });
    await fireEvent.click(button);

    // Should not throw – uses window.location.origin fallback
    const liveRegion = screen.getByRole("status", {
      name: /copied to clipboard/i,
    });
    expect(liveRegion).toBeInTheDocument();

    expect(button).toHaveTextContent("Copied!");
  });
});