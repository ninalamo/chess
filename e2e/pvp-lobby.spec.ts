import { test, expect } from "@playwright/test";

import { createClassicRoom, createPokemonRoom, joinRoom } from "./helpers/pvp";

test("host creates a Pokemon room, guest reuses host Pokemon, host can start", async ({
  browser,
  request,
}) => {
  const hostContext = await browser.newContext();
  const guestContext = await browser.newContext();
  try {
    const host = await hostContext.newPage();
    const guest = await guestContext.newPage();

    const code = await createPokemonRoom(host, request, [1, 2, 3, 4, 5, 6]);
    await expect(host.getByRole("button", { name: "Start Game" })).toBeDisabled();

    await joinRoom(guest, request, code, [1, 2, 3, 4, 5, 6]);

    // Host sees the guest join (Realtime refetch / heartbeat) and Start unlocks.
    await expect(host.getByRole("button", { name: "Start Game" })).toBeEnabled();

    // Guest has no Start control and no way to change the host's display.
    await expect(guest.getByRole("button", { name: "Start Game" })).toHaveCount(0);
    await expect(guest.getByText(/display:/i)).toContainText(/pokemon/i);
    await expect(guest.getByRole("button", { name: "Classic Chess" })).toHaveCount(0);
  } finally {
    await guestContext.close();
    await hostContext.close();
  }
});

test("classic lobby: refresh closes the room for the other player and invalidates the code", async ({
  browser,
  request,
}) => {
  // Guest refresh closes the room; host is notified; code is rejected after.
  const hostContextA = await browser.newContext();
  const guestContextA = await browser.newContext();
  const thirdContext = await browser.newContext();
  try {
    const hostA = await hostContextA.newPage();
    const guestA = await guestContextA.newPage();

    const codeA = await createClassicRoom(hostA);
    await joinRoom(guestA, request, codeA);

    await guestA.reload();
    await expect(hostA.getByText(/room is closed/i)).toBeVisible();

    const third = await thirdContext.newPage();
    await third.goto("/");
    await third.getByRole("button", { name: "Online PvP" }).click();
    const joinRegion = third.getByRole("region", { name: "Join a PvP room" });
    await joinRegion.getByPlaceholder(/join code/i).fill(codeA);
    await joinRegion.getByRole("button", { name: "Continue" }).click();
    await expect(joinRegion.getByRole("alert")).toBeVisible();
  } finally {
    await thirdContext.close();
    await guestContextA.close();
    await hostContextA.close();
  }

  // Symmetric: host refresh closes the room for the guest.
  const hostContextB = await browser.newContext();
  const guestContextB = await browser.newContext();
  const probeContext = await browser.newContext();
  try {
    const hostB = await hostContextB.newPage();
    const guestB = await guestContextB.newPage();

    const codeB = await createClassicRoom(hostB);
    await joinRoom(guestB, request, codeB);

    await hostB.reload();
    await expect(guestB.getByText(/room is closed/i)).toBeVisible();

    // Empty and unknown codes are rejected on the join screen.
    const probe = await probeContext.newPage();
    await probe.goto("/");
    await probe.getByRole("button", { name: "Online PvP" }).click();
    const probeJoin = probe.getByRole("region", { name: "Join a PvP room" });
    await probeJoin.getByRole("button", { name: "Continue" }).click();
    await expect(probeJoin.getByRole("alert")).toContainText(/enter a join code/i);

    await probeJoin.getByPlaceholder(/join code/i).fill("ZZZZZZ");
    await probeJoin.getByRole("button", { name: "Continue" }).click();
    await expect(probeJoin.getByRole("alert")).toBeVisible();
  } finally {
    await probeContext.close();
    await guestContextB.close();
    await hostContextB.close();
  }
});

test("second guest is rejected while host and guest remain unaffected", async ({
  browser,
  request,
}) => {
  const hostContext = await browser.newContext();
  const guestContext = await browser.newContext();
  const thirdContext = await browser.newContext();
  try {
    const host = await hostContext.newPage();
    const guest = await guestContext.newPage();

    const code = await createClassicRoom(host);
    await joinRoom(guest, request, code);
    await expect(host.getByRole("button", { name: "Start Game" })).toBeEnabled();

    const third = await thirdContext.newPage();
    await third.goto("/");
    await third.getByRole("button", { name: "Online PvP" }).click();
    const joinRegion = third.getByRole("region", { name: "Join a PvP room" });
    await joinRegion.getByPlaceholder(/join code/i).fill(code);
    await joinRegion.getByRole("button", { name: "Continue" }).click();
    await expect(joinRegion.getByRole("alert")).toBeVisible();

    // Existing lobby is unaffected.
    await expect(guest.getByTestId("room-code")).toContainText(code);
    await expect(host.getByRole("button", { name: "Start Game" })).toBeEnabled();
  } finally {
    await thirdContext.close();
    await guestContext.close();
    await hostContext.close();
  }
});
