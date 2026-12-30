/** Accessible versus-AI / online PvP mode choice. */
export function ModeSelector({
  mode,
  setMode,
}: {
  mode: "vs-ai" | "pvp-online";
  setMode: React.Dispatch<React.SetStateAction<"vs-ai" | "pvp-online">>;
}): JSX.Element {
  const buttonClassName = (active: boolean) =>
    "flex-1 rounded-md border px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 " +
    (active
      ? "border-zinc-600 bg-zinc-600 text-white dark:border-zinc-300 dark:bg-zinc-300 dark:text-zinc-900"
      : "border-zinc-300 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-600 dark:text-zinc-300 dark:hover:bg-zinc-800");

  return (
    <div role="group" aria-label="Game mode" className="flex gap-2">
      <button
        type="button"
        aria-pressed={mode === "vs-ai"}
        onClick={() => setMode("vs-ai")}
        className={buttonClassName(mode === "vs-ai")}
      >
        Versus AI
      </button>
      <button
        type="button"
        aria-pressed={mode === "pvp-online"}
        onClick={() => setMode("pvp-online")}
        className={buttonClassName(mode === "pvp-online")}
      >
        Online PvP
      </button>
    </div>
  );
}
