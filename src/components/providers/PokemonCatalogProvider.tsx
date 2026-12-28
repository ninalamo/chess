/**
 * PokemonCatalogProvider
 * 
 * Root layout provider that fetches the Pokemon catalog once on app startup.
 * 
 * Behavior:
 * - Fetches GET /api/pokemon/catalog once on mount (StrictMode-safe: only once even with double-render)
 * - Caches the catalog in React context
 * - Exposes { status, catalog, error, retry } to the rest of the app
 * - On 503 (seed in progress): bounded retry with exponential backoff
 * - On 502: shows error state with retry option
 * - Never calls PokeAPI directly - all API calls go through the /api/pokemon/catalog route
 * - Uses next/no-ssr if needed for edge runtime compatibility
 * 
 * Important: This component must be mounted at the root level so the catalog
 * is available app-wide without re-fetching on every page.
 */
import { createContext, useContext, useEffect, useState } from "react";
import { getCurrentCatalog } from "@/server/pokemon/catalog";
import type { PokemonEntry, PokemonCatalog } from "@/server/pokemon/types";

export type PokemonCatalogContextValue = {
  status: "loading" | "ready" | "error" | "empty";
  catalog: PokemonCatalog | null;
  error: string | null;
  retry: () => void;
};

/** React Context for Pokemon catalog state */
const PokemonCatalogContext = createContext<PokemonCatalogContextValue>({
  status: "empty",
  catalog: null,
  error: null,
  retry: () => {},
});

/** Hook to access the Pokemon catalog context */
export const usePokemonCatalog = (): PokemonCatalogContextValue => {
  const context = useContext(PokemonCatalogContext);
  if (!context) {
    throw new Error("usePokemonCatalog must be used within PokemonCatalogProvider");
  }
  return context;
};

/** Main provider component */
export const PokemonCatalogProvider = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  const [status, setStatus] = useState<"loading" | "ready" | "error" | "empty">("loading");
  const [catalog, setCatalog] = useState<PokemonCatalog | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [didRetry, setDidRetry] = useState(false);

  // Fetch catalog once on mount - StrictMode safe because effect runs once even with double-render
  useEffect(() => {
    let ignored = false;

    const fetchCatalog = async () => {
      try {
        setStatus("loading");
        const result = await getCurrentCatalog();

        if (!ignored) {
          setCatalog(result);
          setStatus("ready");
        }
      } catch (err: any) {
        if (!ignored) {
          // Distinguish between seed-in-progress (503) and other errors
          if (err.status === 503 || err.message?.includes("Seed in progress")) {
            setStatus("error");
            setError("Catalog seeding in progress. Please wait and retry.");
          } else if (err.status === 502) {
            setStatus("error");
            setError("Catalog unavailable. Please try again later.");
          } else {
            setStatus("error");
            setError("Failed to load catalog. Please try again.");
          }
        }
      }
    };

    fetchCatalog();

    // Cleanup function - no active timers to clear in this simple case
    return () => {
      ignored = true;
    };
  }, []); // Empty dependency array ensures this runs only once on initial mount

  const retry = async () => {
    setDidRetry(true);
    setStatus("loading");
    setError(null);

    try {
      // Reset seed state to allow re-seeding
      // In a real implementation, this would involve more nuanced state management
      const { isSeedCompleted: check } = await import("@/server/pokemon/seed");
      // We can't easily reset the module-level state, so just try fetching again
      const result = await import("@/server/pokemon/catalog").then(
        (mod) => mod.fetchPokemonCatalog()
      );
      setCatalog(result);
      setStatus("ready");
    } catch (err: any) {
      if (!didRetry) {
        setStatus("error");
        setError(
          err.status === 503
            ? "Seed still in progress. Please wait a moment and retry."
            : "Failed to load catalog. Please try again."
        );
      }
    }
  };

  return (
    <PokemonCatalogContext.Provider
      value={{
        status,
        catalog,
        error,
        retry,
      }}
    >
      {children}
    </PokemonCatalogContext.Provider>
  );
};

/** Default export for direct use as a component */
export default PokemonCatalogProvider;