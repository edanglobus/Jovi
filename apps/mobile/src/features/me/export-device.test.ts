// Spec: agent-os/specs/2026-12-23-0941-clear-exports-and-draft (B489): Download my data
// asks the shell for the share device of the person signed in (`shareDeviceNow`),
// before the API answers. Where that device puts the file: shell/share-device.test.ts.
import { describe, expect, it, vi } from "vitest";
import { useMyData } from "./hooks/use-my-data";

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
    personFiles: {
      write: async (_userId: string, name: string) => {
        log.push("nobody's device: write");
        return `file:///cache/${name}`;
      },
      remove: async () => undefined,
    },
    accountWipe: { isDeleted: async () => false },
  };
});
const DANI = vi.hoisted(() => "0193b6a0-7c00-7000-8000-0000000000a1");
vi.mock("../auth", () => ({
  api: {
    call: async () => {
      log.push("API answers");
      return { ok: true, value: { fileBase64: "UEsDBA==", mimeType: "xlsx", jobs: 1, totals: [] } };
    },
  },
  sessionStore: {
    state: () => ({ status: "signed_in", session: { accessToken: "token", userId: DANI } }),
  },
  useSignedIn: () => ({ userId: DANI, businesses: {} }),
}));
vi.mock("react", () => ({
  useState: (first: () => unknown) => [first(), () => undefined],
  useReducer: () => [0, () => undefined],
  useEffect: () => undefined,
}));
vi.mock("expo-crypto", () => ({ randomUUID: () => "0193b6a0-7c00-7000-8000-0000000000e1" }));

describe("Download my data export (B489)", () => {
  it("Given Download my data, when it shares, then its file is in the exports folder of the person signed in", async () => {
    const { download } = useMyData();

    await download();

    expect(log).toEqual([
      "asked for the person's device",
      "API answers",
      "person's device: write",
      "person's device: share",
    ]);
  });
});
