import type { PieceAssignments } from "@/lib/pokemon/types";

/** AI one-shot setup stored in sessionStorage */
export interface AiSetup {
  difficulty: "easy" | "medium" | "hard";
  display: "classic" | "pokemon";
  assignments: PieceAssignments | null;
}

/** Load the one-shot AI setup from sessionStorage and remove it */
export function loadAiSetup(): AiSetup | null {
  const raw = sessionStorage.getItem("aiSetup");
  if (!raw) return null;
  const setup = JSON.parse(raw) as AiSetup;
  // Remove after reading (one-shot)
  sessionStorage.removeItem("aiSetup");
  return setup;
}

/** Validate that the AI setup has a difficulty selected */
export function hasValidDifficulty(setup: AiSetup | null): setup is AiSetup {
  return !!setup && ["easy", "medium", "hard"].includes(setup.difficulty);
}