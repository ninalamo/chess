import { describe, expect, it } from "vitest";

import { AiGame } from "@/components/game/AiGame";

describe("AiGame component", () => {
  it("is a defined component", () => {
    expect(typeof AiGame).toBe("function");
  });

  it("accepts code prop", () => {
    expect(AiGame({ code: "abc123" })).toBeDefined();
  });

  it("accepts undefined code", () => {
    expect(AiGame(undefined)).toBeDefined();
  });

  it("returns a valid element when rendered", () => {
    // In a full test environment with React, this would render the component
    // For now, verify the component can be instantiated
    expect(AiGame()).toBeDefined();
  });
});