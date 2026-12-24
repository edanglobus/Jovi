// Spec: agent-os/specs/2026-12-24-0040-phone-close-own-id (B572). `closeBody` and `previewBody` take
// null for "signed out", so only the hooks can say that the person's real id goes in. React Native
// can't render here: these few lines stand in for React, and the hooks run as they are.
import { closeJob, previewJobClose } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useClosePage } from "./hooks/use-close-page";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";

const seen = vi.hoisted(() => ({
  cells: [] as unknown[],
  next: 0,
  closes: [] as { body: unknown }[],
  previews: [] as unknown[],
}));

vi.mock("react", () => {
  const useState = (first: unknown) => {
    const at = seen.next++;
    if (!(at in seen.cells)) seen.cells[at] = typeof first === "function" ? first() : first;
    const set = (to: unknown) => {
      seen.cells[at] = typeof to === "function" ? to(seen.cells[at]) : to;
    };
    return [seen.cells[at], set];
  };
  return {
    useState,
    useRef: (first: unknown) => useState({ current: first })[0],
    useCallback: (run: unknown) => run,
    useEffect: (run: () => void) => run(),
  };
});
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ getQueryData: () => undefined }),
}));
vi.mock("../auth", () => ({
  useSignedIn: () => ({ userId: OLIVE, businesses: {}, businessesTruncated: false }),
  api: {
    call: async (_: unknown, input: { body: unknown }) => {
      seen.previews.push(input.body);
      return { ok: false, error: { code: "service_unavailable", message: "" } };
    },
  },
}));
vi.mock("./hooks/use-close-job", () => ({
  useCloseJob: () => ({
    send: { mutate: (sent: { body: unknown }) => seen.closes.push(sent), isPending: false },
    outcome: null,
    savedBody: null,
    clearOutcome: () => undefined,
  }),
}));
vi.mock("./hooks/use-close-photo", () => ({
  useClosePhoto: () => ({ state: { kind: "none" }, takeForClose: () => null, lost: () => null }),
}));

/** One render of the page with what was set so far. */
const render = (mode: "done" | "canceled") => {
  seen.next = 0;
  return useClosePage(BUSINESS, JOB, mode);
};

beforeEach(() => {
  vi.useFakeTimers();
  seen.cells = [];
  seen.closes = [];
  seen.previews = [];
});
afterEach(() => {
  vi.useRealTimers();
});

describe("the close page sends the id of the person signed in", () => {
  it("Given Olive's own job, when she closes it as done, then the split and the close have her id as `techId`", async () => {
    const { form, setForm } = render("done");
    setForm({ ...form, amountText: "185", paymentMethod: "cash" });

    render("done").onClose();
    await vi.runAllTimersAsync();

    expect(seen.closes.map(({ body }) => closeJob.body.parse(body))).toMatchObject([
      { result: "done", techId: OLIVE },
    ]);
    expect(seen.previews.map((body) => previewJobClose.body.parse(body))).toMatchObject([
      { amountCents: 18500, techId: OLIVE },
    ]);
  });

  it("Given Olive's own job, when she closes it as customer canceled, then the close has her id as `techId`", () => {
    render("canceled").setReason("No show");

    render("canceled").onClose();

    expect(seen.closes.map(({ body }) => closeJob.body.parse(body))).toMatchObject([
      { result: "customer_canceled", techId: OLIVE },
    ]);
  });
});
