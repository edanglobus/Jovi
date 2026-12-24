// Spec: agent-os/specs/2026-12-24-0430-clean-text-left (B571), the fix request note the phone sends.
import { createFixRequest } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { askFixFlow } from "./question-line";

async function sentBody(note: string) {
  const bodies: { note: string | null }[] = [];
  const flow = askFixFlow({
    businessId: "0193b6a0-7c00-7000-8000-0000000000b1",
    jobId: "0193b6a0-7c00-7000-8000-0000000000c1",
    call: async (_route, input) => {
      bodies.push(input.body);
      return { ok: true, value: {} } as never;
    },
    newKey: () => "key",
    back: () => undefined,
  });
  await flow.send({ reason: "wrong_price", note, sent: false });
  return bodies[0];
}

describe("fix request note (B571)", () => {
  it("Given a hand-back reason, correction reason or fix request note with an invisible control character or half an emoji, when the app builds the body, then it is gone, the lines stay and the contract accepts it", async () => {
    const body = await sentBody("Paid\u0007less \ud83d\r\nSecond lock");

    expect(body?.note).toBe("Paid less  \nSecond lock");
    expect(createFixRequest.body.safeParse(body).success).toBe(true);
  });

  it("Given a hand-back note or correction reason of control characters only, when it is typed, then it counts as blank; such a fix request note is sent as null", async () => {
    const body = await sentBody("\u0007\u0001");

    expect(body?.note).toBeNull();
  });
});
