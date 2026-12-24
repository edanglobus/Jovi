// Spec: agent-os/specs/2026-12-23-0941-clear-exports-and-draft (B489): Export on Month detail
// asks the shell at the press for the share device of the person signed in (`shareDeviceNow`),
// before the API answers. Where that device puts the file: shell/share-device.test.ts.
import { describe, expect, it, vi } from "vitest";
import { defaultHistoryFilters } from "./history";
import { useExport } from "./hooks/use-export";

/** What happened, in order. */
const log = vi.hoisted((): string[] => []);
vi.mock("../shell", () => {
  const device = (whose: string) => ({
    writeFile: async (name: string) => {
      log.push(`${whose}: write`);
      return `file:///cache/${name}`;
    },
    downloadFile: async (_url: string, name: string) => {
      log.push(`${whose}: download`);
      return `file:///cache/${name}`;
    },
    share: async () => {
      log.push(`${whose}: share`);
    },
  });
  return {
    shareDevice: device("nobody's device"),
    shareDeviceNow: () => {
      log.push("asked for the person's device");
      return device("person's device");
    },
  };
});
vi.mock("../auth", () => ({
  api: {
    call: async () => {
      log.push("API answers");
      return { ok: true, value: { fileBase64: "UEsDBA==", mimeType: "xlsx", jobs: 1, totals: [] } };
    },
  },
  isOffline: () => false,
  valueOrThrow: (result: { value: unknown }) => result.value,
}));
const pressed = vi.hoisted(() => ({ work: Promise.resolve() as Promise<unknown> }));
// No React here: a press runs its work at once.
vi.mock("@tanstack/react-query", () => ({
  useMutation: ({ mutationFn }: { mutationFn: (input: unknown) => Promise<unknown> }) => ({
    mutateAsync: mutationFn,
    mutate: (input: unknown) => {
      pressed.work = mutationFn(input);
    },
  }),
}));
vi.mock("react", () => ({
  useRef: (current: unknown) => ({ current }),
  useState: (first: unknown) => [first, () => undefined],
}));
vi.mock("expo-crypto", () => ({ randomUUID: () => "0193b6a0-7c00-7000-8000-0000000000e1" }));

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";

describe("History export (B489)", () => {
  it("Given History exports, when it shares, then its file is in the exports folder of the person signed in", async () => {
    const { run } = useExport();

    run.mutate({
      ctx: { businessId: BUSINESS, month: "2026-11", timeZone: "America/Chicago" },
      filters: defaultHistoryFilters(),
      totals: [{ businessId: BUSINESS, jobs: 1, amountCents: 100, unpaidCents: 0 }],
      press: "new",
    });
    await pressed.work;

    expect(log).toEqual([
      "asked for the person's device",
      "API answers",
      "person's device: write",
      "person's device: share",
    ]);
  });
});
