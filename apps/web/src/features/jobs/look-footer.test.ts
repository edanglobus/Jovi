// Spec: agent-os/specs/2026-12-28-1400-servlex-look (The job page; B905): the footer's one main button.
import type { JobStatus } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { lookFooter } from "./look-footer";

const of = (status: JobStatus, parts: Partial<Parameters<typeof lookFooter>[0]> = {}) =>
  lookFooter({
    status,
    canAssign: true,
    canCancel: true,
    canEdit: status !== "done",
    canCorrect: true,
    canClose: true,
    canSeeAll: true,
    freeTechs: 2,
    isMine: false,
    canStep: true,
    canCall: true,
    ...parts,
  });

describe("the panel's footer in the new look", () => {
  it("Given a tech's job, then calling them is the button until they are there, then closing it", () => {
    expect(of("accepted")).toEqual({ main: "call", others: ["cancel", "edit", "close"] });
    expect(of("on_the_way").main).toBe("call");
    expect(of("arrived")).toMatchObject({
      main: "close",
      others: expect.arrayContaining(["call"]),
    });
  });

  it("Given no number to call, then closing it is the button", () => {
    expect(of("accepted", { canCall: false }).main).toBe("close");
  });

  it("Given the person's own job, then the next step is the button; who may not move it closes it", () => {
    const own = { isMine: true, canCall: false };
    expect(of("accepted", own).main).toBe("step");
    expect(of("on_the_way", own).main).toBe("step");
    expect(of("arrived", own).main).toBe("close");
    expect(of("accepted", { ...own, canStep: false }).main).toBe("close");
  });

  it("Given a tech who may not close early, then their own next step is still the button", () => {
    expect(of("accepted", { isMine: true, canCall: false, canSeeAll: false }).main).toBe("step");
  });

  it("Given a person who may not close, then a tech can still be called", () => {
    expect(of("on_the_way", { canClose: false }).main).toBe("call");
  });

  it("Given a job with no tech or a closed one, then it is as today", () => {
    expect(of("new").main).toBe("send");
    expect(of("offered").main).toBe("resend");
    expect(of("done")).toEqual({ main: null, others: ["correct"] });
  });
});
