// Spec: agent-os/specs/2026-12-23-0941-clear-exports-and-draft (B489): a tap on an export ready notice
// asks the shell at the press for the share device of the person signed in (`shareDeviceNow`),
// before the API answers. Where that device puts the file: shell/share-device.test.ts.
import { describe, expect, it, vi } from "vitest";
import { useExportFile } from "./hooks/use-export-file";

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
      return {
        ok: true,
        value: {
          export: {
            id: "0193b6a0-7c00-7000-8000-0000000000e1",
            state: "ready",
            jobs: 2480,
            createdAt: "2026-12-21T10:00:00.000Z",
          },
          link: { url: "https://storage.example/abc.xlsx" },
        },
      };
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
  useQueries: () => [],
  useQueryClient: () => ({ setQueryData: () => undefined }),
}));

describe("Export ready notice (B489)", () => {
  it("Given an export ready notice, when it shares, then its file is in the exports folder of the person signed in", async () => {
    const { open } = useExportFile([], "UTC");

    open.mutate({
      category: "export_ready",
      exportId: "0193b6a0-7c00-7000-8000-0000000000e1",
      businessId: "0193b6a0-7c00-7000-8000-00000000000a",
    } as Parameters<typeof open.mutate>[0]);
    await pressed.work;

    expect(log).toEqual([
      "asked for the person's device",
      "API answers",
      "person's device: download",
      "person's device: share",
    ]);
  });
});
