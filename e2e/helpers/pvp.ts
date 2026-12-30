import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";

export const SLOT_LABELS = ["Pawns", "Knights", "Bishops", "Rooks", "Queen", "King"] as const;

type CatalogEntry = { id: number; name: string };

/**
 * Fetches the live Pokemon catalog name map (id -> name) through the
 * app's own catalog API so picker interactions use real grid labels
 * instead of hardcoded names.
 */
export async function fetchCatalogNames(
  request: APIRequestContext,
): Promise<Map<number, string>> {
  const response = await request.get("/api/pokemon/catalog");
  expect(response.ok(), `catalog request failed with ${response.status()}`).toBeTruthy();
  const payload = (await response.json()) as {
    pokemon?: Array<{ id: number; name: string }>;
  };
  const entries = payload.pokemon ?? [];
  expect(entries.length).toBeGreaterThan(0);
  return new Map(entries.map((entry) => [entry.id, entry.name]));
}

/** Picks six distinct Pokemon slot-first inside the given region. */
export async function pickAssignments(
  region: Locator,
  names: Map<number, string>,
  ids: readonly number[],
) {
  expect(ids).toHaveLength(6);
  for (let i = 0; i < SLOT_LABELS.length; i += 1) {
    await region.getByRole("button", { name: new RegExp(`^${SLOT_LABELS[i]}`) }).click();
    const id = ids[i] as number;
    const name = names.get(id);
    expect(name, `catalog has no Pokemon with id ${id}`).toBeTruthy();
    await region.getByRole("button", { name: name as string, exact: true }).click();
  }
}

export async function readRoomCode(page: Page): Promise<string> {
  const locator = page.getByTestId("room-code");
  await expect(locator).toBeVisible();
  const code = (await locator.textContent())?.trim() ?? "";
  expect(code).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
  return code;
}

async function openPvpMode(page: Page): Promise<{
  createRegion: Locator;
  joinRegion: Locator;
}> {
  await page.goto("/");
  await page.getByRole("button", { name: "Online PvP" }).click();
  return {
    createRegion: page.getByRole("region", { name: "Create a PvP room" }),
    joinRegion: page.getByRole("region", { name: "Join a PvP room" }),
  };
}

/** Creates a classic room from the home setup; returns its join code. */
export async function createClassicRoom(page: Page): Promise<string> {
  const { createRegion } = await openPvpMode(page);
  await createRegion.getByRole("button", { name: "Create Room" }).click();
  await expect(page).toHaveURL(/\/pvp\/[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
  return readRoomCode(page);
}

/** Creates a Pokemon room with the given six distinct assignments. */
export async function createPokemonRoom(
  page: Page,
  request: APIRequestContext,
  ids: readonly number[],
): Promise<string> {
  const names = await fetchCatalogNames(request);
  const { createRegion } = await openPvpMode(page);
  await createRegion.getByRole("button", { name: "Pokemon" }).click();
  await expect(
    createRegion.getByRole("button", { name: /^Pawns/ }),
  ).toBeVisible();
  await pickAssignments(createRegion, names, ids);
  await createRegion.getByRole("button", { name: "Create Room" }).click();
  await expect(page).toHaveURL(/\/pvp\/[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
  return readRoomCode(page);
}

/**
 * Joins a room by code from the home setup. When `pokemonIds` is given
 * the room is expected to use Pokemon display and the guest picks them.
 */
export async function joinRoom(
  page: Page,
  request: APIRequestContext,
  code: string,
  pokemonIds?: readonly number[],
): Promise<void> {
  const { joinRegion } = await openPvpMode(page);
  await joinRegion.getByPlaceholder(/join code/i).fill(code);
  await joinRegion.getByRole("button", { name: "Continue" }).click();

  if (pokemonIds) {
    const names = await fetchCatalogNames(request);
    await expect(
      joinRegion.getByRole("button", { name: /^Pawns/ }),
    ).toBeVisible();
    await pickAssignments(joinRegion, names, pokemonIds);
  }

  await joinRegion.getByRole("button", { name: "Join" }).click();
  await expect(page).toHaveURL(new RegExp(`/pvp/${code}$`));
  await expect(page.getByTestId("room-code")).toContainText(code);
}
