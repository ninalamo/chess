

export function ModeSelector({
  mode,
  setMode,
}: {
  mode: "vs-ai" | "pvp-online";
  setMode: React.Dispatch<React.SetStateAction<"vs-ai" | "pvp-online">>;
}): JSX.Element {
  return (
    <div className="space-y-2">
      <button
        onClick={() => setMode("vs-ai")}
        className="flex-1 rounded-md border px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2"
        style={{
          background: mode === "vs-ai" ? "var(--primary)" : "var(--background)",
          color: mode === "vs-ai" ? "white" : "var(--primary)",
        }}
      >
        Versus AI
      </button>
      <button
        onClick={() => setMode("pvp-online")}
        className="flex-1 rounded-md border px-4 py-2 text-sm font-medium transition-colors margin-t-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2"
        style={{
          background: mode === "pvp-online" ? "var(--primary)" : "var(--background)",
          color: mode === "pvp-online" ? "white" : "var(--primary)",
        }}
      >
        Online PvP
      </button>
    </div>
  );
}