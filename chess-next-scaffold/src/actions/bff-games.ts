/**
 * Mock BFF createGame helper for the scaffold.
 * In a real project this would call the Vercel BFF endpoint.
 *
 * @param payload - timeControl, visibility, colorPreference
 * @returns game ID and status
 */
export async function createGameBff(
  payload: {
    timeControl: "bullet" | "blitz" | "rapid" | "untimed";
    visibility: "public" | "private" | "invite_only";
    colorPreference: "w" | "b" | "random";
  }
) {
  // Simulate successful game creation
  return {
    gameId: `game_${Date.now()}`,
    status: "created",
  };
}