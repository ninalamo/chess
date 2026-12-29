import { useState } from "react";
import { useNavigate } from "react-router-dom";

export function PvpJoinForm({
  mode,
  setMode,
  setOpen,
}: {
  mode: "vs-ai" | "pvp-online";
  setMode: React.Dispatch<React.SetStateAction<"vs-ai" | "pvp-online">>;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
}): JSX.Element {
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleJoin = async () => {
    setError(null);
    if (!code.trim()) {
      setError("Enter a join code");
      return;
    }
    // TODO: call inspectJoinCode API, then navigate
    setError(`Join code: ${code.trim()}`);
  };

  if (mode === "vs-ai") {
    return (
      <div className="space-y-2">
        <p className="text-sm text-zinc-500">
          Joining an AI game is not needed - play versus-AI from the mode selection.
        </p>
        <button
          onClick={() => setMode("vs-ai"), setOpen(false)}
          className="w-full rounded-md border px-4 py-2 text-sm font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:bg-zinc-800"
        >
          Cancel
        </button>
      </div>
    );
  }

  // PvP Online join form
  return (
    <div className="space-y-4">
      <input
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder="Join code"
        className="w-full rounded-md border px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2"
        disabled={!!error}
      />
      {error && (
        <p className="text-sm text-red-600 dark:text-red-500">{error}</p>
      )}
      <button
        onClick={handleJoin}
        className="w-full rounded-md border px-4 py-2 text-sm font-medium text-primary-600 dark:text-primary-400 hover:bg-primary-100 dark:hover:bg-primary-800 disabled={!!error}"
      >
        Continue
      </button>
      <button
        onClick={() => setMode("vs-ai"), setOpen(false)}
        className="w-full rounded-md border px-4 py-2 text-sm font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:bg-zinc-800 margin-t-2"
      >
        Cancel
      </button>
    </div>
  );
}