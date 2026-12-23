// Spec: agent-os/specs/2026-12-23-1046-who-should-take-it (B377), "Shared rules": who can get a job that waits for a tech,
// moved here from the web's job panel so the phone's sheet asks the same techs.
// Assumed door: waitsForTech(status), freeFirst(techs),
//   freeToOffer(techs, { callerId, declined, refused, unavailable? }) -> ids,
//   refusedTechIds(details, sentIds) -> ids
import { describe, expect, it } from "vitest";
import {
  type FreeTech,
  freeFirst,
  freeToOffer,
  type JobStatus,
  refusedTechIds,
  waitsForTech,
} from "./index";

const tech = (id: string, parts: Partial<FreeTech> = {}): FreeTech => ({
  id,
  name: id,
  current: false,
  overlapMinutes: 0,
  freeFrom: null,
  freeUntil: null,
  jobsThatDay: 0,
  clashes: [],
  ...parts,
});
const nobody = { callerId: null, declined: [], refused: [] };

describe("who takes it, shared rules", () => {
  it("Given a new or offered job, then it waits for a tech; an accepted, on the way, arrived, done or canceled one does not", () => {
    const statuses: JobStatus[] = [
      "new",
      "offered",
      "accepted",
      "on_the_way",
      "arrived",
      "done",
      "canceled",
    ];

    const waiting = statuses.filter(waitsForTech);

    expect(waiting).toEqual(["new", "offered"]);
  });

  it("Given the techs, then free ones come first, else in the API's order, and a tech who holds the job is not free", () => {
    const techs = [
      tech("busy", { overlapMinutes: 30 }),
      tech("carlos"),
      tech("holder", { current: true }),
      tech("mike"),
    ];

    const order = freeFirst(techs).map(({ id }) => id);

    expect(order).toEqual(["carlos", "mike", "busy", "holder"]);
  });

  it("Given busy techs, the holder and free techs who are the person themselves, declined, were refused or take no offers, then only the other free techs can get the offer", () => {
    const techs = [
      tech("carlos"),
      tech("me"),
      tech("declined"),
      tech("refused"),
      tech("off"),
      tech("busy", { overlapMinutes: 1 }),
      tech("holder", { current: true }),
      tech("mike"),
    ];

    const ids = freeToOffer(techs, {
      callerId: "me",
      declined: ["declined"],
      refused: ["refused"],
      unavailable: ["off"],
    });

    expect(ids).toEqual(["carlos", "mike"]);
  });

  it("Given no list of techs who take no offers (the web), then every free tech can get the offer", () => {
    const techs = [tech("carlos"), tech("mike")];

    const ids = freeToOffer(techs, nobody);

    expect(ids).toEqual(["carlos", "mike"]);
  });

  it("Given a 400 for some techs, then the refused ids are the sent ones at techIds.<n>, each once; another path or no details gives none", () => {
    const at = (path: string) => ({ path, message: "Not available" });
    const sent = ["carlos", "mike"];

    const refused = refusedTechIds([at("techIds.1"), at("techIds.1"), at("techIds.7")], sent);
    const others = [refusedTechIds([at("businessId")], sent), refusedTechIds(undefined, sent)];

    expect(refused).toEqual(["mike"]);
    expect(others).toEqual([[], []]);
  });
});
