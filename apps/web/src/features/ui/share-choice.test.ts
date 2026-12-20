// Spec: agent-os/specs/2026-12-20-2011-web-tech-share-row (B296, Web). The share choice the job
// drawer's change card uses, added to features/ui. Team keeps its own copy until PR 516 lands.
import { describe, expect, it } from "vitest";
import { percentBody, type ShareChoice } from ".";

describe("share choice in features/ui", () => {
  it("Given the share choice from `features/ui`, when Save share builds its body, then Custom sends its whole percent and Business default sends null", () => {
    const custom: ShareChoice = { kind: "custom", percent: 40 };
    const fallback: ShareChoice = { kind: "default" };

    const sent = [percentBody(custom), percentBody(fallback)];

    expect(sent).toEqual([40, null]);
  });
});
