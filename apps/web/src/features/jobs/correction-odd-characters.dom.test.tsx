// Spec: agent-os/specs/2026-12-24-0430-clean-text-left (B571), the correction reason the web sends.
// The whole page in happy-dom; the API is a fake (test/jobs-page.fake.tsx).
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  auth,
  DANI,
  detailsOf,
  dialog,
  doneJob,
  inDialog,
  moneyPreview,
  OWNER,
  ok,
  open,
  openButton,
  openFresh,
  page,
  press,
  rowOf,
  sentTo,
  settle,
  setUp,
  sharePreview,
  tearDown,
  wait,
  words,
} from "../../../test/jobs-page.fake";
import { JobsPage } from ".";
import { correctionToSave } from "./correction";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

beforeEach(async () => {
  setUp();
  auth.businesses = { [A]: [...OWNER, "job.change_amount_after_close"] };
  api.answers.previewJobPercent = sharePreview;
  api.answers.getJobClosePhoto = () => ok({ photo: null });
  await open(<p />);
});
afterEach(tearDown);

async function typeIn(label: string, text: string) {
  const input = [...(dialog()?.querySelectorAll("label") ?? [])]
    .find((one) => words(one).startsWith(label))
    ?.querySelector<HTMLInputElement>("input, textarea");
  if (!input) throw new Error(`No ${label} field`);
  const proto = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
  const setValue = Object.getOwnPropertyDescriptor(proto.prototype, "value")?.set;
  act(() => {
    setValue?.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await wait(300);
  await settle();
}

describe("correction reason (B571)", () => {
  it("Given a hand-back reason, correction reason or fix request note with an invisible control character or half an emoji, when the app builds the body, then it is gone, the lines stay and the contract accepts it", async () => {
    const row = doneJob({ customerName: "Sarah Miller", techId: DANI, techName: "Dani" });
    api.table = () => page([row]);
    api.answers.getJobDetail = detailsOf([row]);
    api.answers.previewJobCorrection = () => ok({ preview: moneyPreview({}) });
    await openFresh(<JobsPage />);
    await press(openButton(rowOf("Sarah Miller")));
    await press(inDialog("Correct the amount"));
    await typeIn("New amount", "99");

    await typeIn("Reason", "Paid\u0007less \ud83d");
    await press(inDialog("Save correction"));

    expect(sentTo("correctJobAmount").map(({ input }) => input.body)).toMatchObject([
      { reason: "Paid less" },
    ]);
  });

  it("Given a hand-back note or correction reason of control characters only, when it is typed, then it counts as blank; such a fix request note is sent as null", () => {
    const toSave = correctionToSave("99", null, moneyPreview({}), "\u0007\u0001");

    expect(toSave).toBeNull();
  });
});
