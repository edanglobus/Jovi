// Spec: agent-os/specs/2026-12-23-1046-who-should-take-it (B377), "Shared rules". The panel's own tests stay unchanged; this
// one says its rules are the ones the phone uses.
import type { FreeTech } from "@jovi/shared";
import * as shared from "@jovi/shared";
import { expect, it, vi } from "vitest";
import { chooseTechShown, freeToSend, panelTechs } from "./assign";
import { refusedTechIds } from "./resend";

vi.mock("@jovi/shared", async (load) => {
  const real = await load<Record<string, unknown>>();
  const watched = (name: string) => {
    const rule = real[name];
    if (typeof rule !== "function") return {};
    return { [name]: vi.fn(rule as (...args: unknown[]) => unknown) };
  };
  return {
    ...real,
    ...watched("waitsForTech"),
    ...watched("soonestFirst"),
    ...watched("freeToOffer"),
    ...watched("refusedTechIds"),
  };
});

const DANI: FreeTech = {
  id: "0193b6a0-7c00-7000-8000-0000000000a2",
  name: "Dani",
  current: false,
  overlapMinutes: 0,
  freeFrom: null,
  freeUntil: null,
  jobsThatDay: 0,
  clashes: [],
};
const NOW = new Date("2026-12-22T20:10:00.000Z");

it("Given the web's job panel, then it uses the shared rules", () => {
  const nobody = { declined: [], refused: [] };
  const free = { techs: [DANI], timeZone: "America/Chicago", start: NOW.toISOString() };

  chooseTechShown("new", true);
  panelTechs({ free, now: NOW, offered: [], ...nobody });
  freeToSend([DANI], { callerId: null, ...nobody });
  refusedTechIds([], [DANI.id]);

  expect(vi.isMockFunction(shared.waitsForTech), "shared has waitsForTech").toBe(true);
  expect(shared.waitsForTech).toHaveBeenCalled();
  expect(shared.soonestFirst).toHaveBeenCalled();
  expect(shared.freeToOffer).toHaveBeenCalled();
  expect(shared.refusedTechIds).toHaveBeenCalled();
});
