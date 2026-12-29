import { useState } from "react";
import { DisplaySelector } from "./DisplaySelector";
import { PieceAssignmentPicker } from "./PieceAssignmentPicker";
import { useNavigate } from "react-router-dom";

export function PvpCreateForm({
  mode,
  setMode,
  setOpen,
}: {
  mode: "vs-ai" | "pvp-online";
  setMode: React.Dispatch<React.SetStateAction<"vs-ai" | "pvp-online">>;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
}): JSX.Element {
  const navigate = useNavigate();
  const [display, setDisplay] = useState<"classic" | "pokemon">("classic");
  const [assignments, setAssignments] = useState<
    | { p: number; n: number; b: number; r: number; q: number; k: number }
    | null
  >(null);

  if (mode === "vs-ai") {
    return (
      <div className="space-y-4">
        <DisplaySelector
          display="classic"
          setDisplay={setDisplay}
          assignments={assignments}
          setAssignments={setAssignments}
          catalog={null}
          setCatalog={() => {}}
        />
        {/* versus-AI form continues... */}
        <p className="text-sm text-zinc-500">
          Create a game against the computer. Select pieces and click Start.
        </p>
        <button
          onClick={() => navigate("/ai-game")}
          className="w-full rounded-md border px-4 py-2 text-sm font-medium text-primary-600 dark:text-primary-400 hover:bg-primary-100 dark:hover:bg-primary-800"
        >
          Start Game
        </button>
      </div>
    );
  }

  // PvP Online create form
  return (
    <div className="space-y-4">
      <DisplaySelector
        display={display}
        setDisplay={setDisplay}
        assignments={assignments}
        setAssignments={setAssignments}
        catalog={null}
        setCatalog={() => {}}
      />
      {display === "pokemon" && (
        <PieceAssignmentPicker
          catalog={null}
          setCatalog={() => {}}
          assignments={assignments}
          setAssignments={setAssignments}
          onSwitchToClassic={() => setDisplay("classic")}
        />
      )}
      <p className="text-sm text-zinc-500">
        Create a PvP room. Classic: no assignments needed. Pokemon: select 6 distinct IDs.
      </p>
      <button
        onClick={() => navigate("/pvp/create")}
        className="w-full rounded-md border px-4 py-2 text-sm font-medium text-primary-600 dark:text-primary-400 hover:bg-primary-100 dark:bg-primary-800"
        disabled={!assignments}
      >
        Create Room
      </button>
    </div>
  );
}