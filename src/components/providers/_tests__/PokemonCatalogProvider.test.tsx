import { describe, expect, it, vi, beforeEach, renderHook } from "vitest";
import { render, screen } from "@testing-library/react";
import PokemonCatalogProvider from "@/components/providers/PokemonCatalogProvider";
import { usePokemonCatalog } from "@/components/providers/PokemonCatalogProvider";

// Mock the server/pokemon/catalog module
vi.mock("@/server/pokemon/catalog", () => {
  const mockCatalog: {
    pokemon: { id: number; name: string; spriteUrl: string }[];
  } = {
    pokemon: [
      { id: 1, name: "pokemon-1", spriteUrl: "/sprites/1.png" },
      { id: 2, name: "pokemon-2", spriteUrl: "/sprites/2.png" },
    ],
  };

  return {
    fetchPokemonCatalog: vi.fn().mockResolvedValue(mockCatalog),
    getCurrentCatalog: vi.fn().mockResolvedValue(mockCatalog),
  };
});

// Mock the seed module
vi.mock("@/server/pokemon/seed", () => ({
  isSeedCompleted: vi.fn().mockReturnValue(true),
  ensurePokemonSeeded: vi.fn(),
}));

describe("PokemonCatalogProvider", () => {
  beforeEach(() => {
    // Reset mock state before each test
    vi.clearAllMocks();
  });

  it("renders with loading state initially", () => {
    const { toString } = render(
      <PokemonCatalogProvider>
        <div data-testid="content">Content</div>
      </PokemonCatalogProvider>
    );

    // Should show loading state while catalog is being fetched
    const content = screen.getByTestId("content");
    expect(content).toBeInTheDocument();
  });

  it("provides catalog context when catalog is ready", () => {
    const { result } = renderHook(() => usePokemonCatalog(), {
      wrapper: PokemonCatalogProvider,
    });

    // After the effect runs, status should be "ready"
    expect(result.current.status).toBe("ready");
    expect(result.current.catalog).toBeDefined();
    expect(Array.isArray(result.current.catalog?.pokemon)).toBe(true);
  });

  it("shows error state when catalog fetch fails", async () => {
    // Mock a failed fetch
    vi.mocked(import("@/server/pokemon/catalog")).mockRejectedValueOnce(
      new Error("Network error")
    );

    const { result } = renderHook(() => usePokemonCatalog(), {
      wrapper: PokemonCatalogProvider,
    });

    // Wait for the effect to run and state to update
    await vi.waitFor(() => {
      expect(result.current.status).toBe("error");
      expect(result.current.error).toBeDefined();
    });
  });

  it("allows retry after error state", async () => {
    const { result } = renderHook(() => usePokemonCatalog(), {
      wrapper: PokemonCatalogProvider,
    });

    // Start with error state
    await vi.waitFor(() => {
      expect(result.current.status).toBe("error");
    });

    // Mock successful retry
    vi.mocked(import("@/server/pokemon/catalog")).mockResolvedValueOnce({
      pokemon: [
        { id: 1, name: "pokemon-1", spriteUrl: "/sprites/1.png" },
      ],
    });

    // Trigger re-render with new mock
    render(
      <PokemonCatalogProvider>
        <div data-testid="content">Content</div>
      </PokemonCatalogProvider>
    );

    // Should transition to ready after retry
    await vi.waitFor(() => {
      expect(result.current.status).toBe("ready");
    });
  });

  it("catalog is memoized and not refetched on re-renders", () => {
    const fetchSpy = vi.spyOn(
      import("@/server/pokemon/catalog"),
      "fetchPokemonCatalog"
    );

    // Initial render
    render(
      <PokemonCatalogProvider>
        <div data-testid="content">Content</div>
      </PokemonCatalogProvider>
    );

    // Second render - should not re-fetch due to memoization/caching
    render(
      <PokemonCatalogProvider>
        <div data-testid="content2">Content2</div>
      </PokemonCatalogProvider>
    );

    // Fetch should have been called only once (on first mount)
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});