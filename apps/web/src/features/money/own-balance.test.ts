// An owner's own jobs in Money: no split, so no row among the techs (B991).
// Spec: agent-os/specs/2026-12-28-1400-servlex-look
import type { ListedBalance } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { openFirst } from "./money-look";

const row = (techId: string, balanceCents: number) =>
  ({ techId, techName: techId, balanceCents }) as ListedBalance;

describe("the techs in Money", () => {
  it("Given the owner did jobs too, then they are not among the techs, unless money is still open from before", () => {
    const ids = (rows: ListedBalance[]) => openFirst(rows, "olive").map(({ techId }) => techId);

    expect(ids([row("olive", 0), row("dani", 0), row("mike", -500)])).toEqual(["mike", "dani"]);
    expect(ids([row("olive", 900), row("dani", 0)])).toEqual(["olive", "dani"]);
  });
});
