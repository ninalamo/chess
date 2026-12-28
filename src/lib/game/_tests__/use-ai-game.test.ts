import { describe, expect, it } from "vitest";

import { useAiGame } from "@/lib/game/use-ai-game";

describe("useAiGame hook - contract", () => {
  it("is a defined function", () => {
    expect(typeof useAiGame).toBe("function");
  });

  it("accepts options object", () => {
    // Verify the function can be called with an options object
    // (actual React context required for full hook execution)
    expect(useAiGame({})).toBeDefined();
  });

  it("accepts difficulty option", () => {
    // Verify the options shape includes difficulty
    expect(useAiGame({ difficulty: "hard" })).toBeDefined();
  });

  it("accepts provider option", () => {
    // Verify the options shape includes provider
    expect(
      useAiGame({
        provider: {
          chooseMove: () => null,
          name: "test",
        },
      })
    ).toBeDefined();
  });
});