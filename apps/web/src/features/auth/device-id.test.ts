// Spec: agent-os/specs/2026-12-19-0850-web-device-id (Device id). This browser's random id
// (B262), kept in localStorage under `jovi.device-id`, the one localStorage value on the web.
// Assumed shape (mirrors the phone): `createDeviceId(storage, newId)` from `./device-id` with
// `get(): string | null` (sync or a Promise), and `deviceStorage` from `./device-storage`
// reading `globalThis.localStorage` at call time.
import { afterEach, describe, expect, it, vi } from "vitest";
import { memoryStorage } from "../../../test/auth.fake";
import { createDeviceId } from "./device-id";
import { deviceStorage } from "./device-storage";

const KEY = "jovi.device-id";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FIRST = "0193b6a0-7c00-4000-8000-0000000000a1";
const SECOND = "0193b6a0-7c00-4000-8000-0000000000a2";

/** Answers FIRST, then SECOND; counts how many ids were made. */
function idMaker() {
  const ids = [FIRST, SECOND];
  return vi.fn(() => ids.shift() ?? crypto.randomUUID());
}

/** Storage that throws on read or write, as in a browser with storage turned off. */
function brokenStorage(on: "read" | "write") {
  const items = new Map<string, string>();
  return {
    getItem: vi.fn((key: string) => {
      if (on === "read") throw new DOMException("blocked", "SecurityError");
      return items.get(key) ?? null;
    }),
    setItem: vi.fn((key: string, value: string) => {
      if (on === "write") throw new DOMException("full", "QuotaExceededError");
      items.set(key, value);
    }),
    removeItem: (key: string) => void items.delete(key),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("web device id", () => {
  it("Given no id is kept, when the device id is asked for, then a new random UUID is made, kept in localStorage under jovi.device-id and answered", async () => {
    const local = memoryStorage();
    vi.stubGlobal("localStorage", local);
    vi.stubGlobal("sessionStorage", memoryStorage());
    const newId = vi.fn(() => crypto.randomUUID());

    const id = await createDeviceId(deviceStorage, newId).get();

    expect(id).toMatch(UUID);
    expect(newId).toHaveBeenCalledTimes(1);
    expect(local.getItem(KEY)).toBe(id);
  });

  it("Given an id is kept, when the device id is asked for again, then the same id is answered and no new one is made", async () => {
    const storage = memoryStorage();
    const newId = idMaker();
    const first = await createDeviceId(storage, newId).get();

    const again = await createDeviceId(storage, newId).get();

    expect(again).toBe(FIRST);
    expect(first).toBe(FIRST);
    expect(newId).toHaveBeenCalledTimes(1);
  });

  it("Given a kept value that is not a UUID, when the device id is asked for, then a new UUID replaces it and is answered", async () => {
    const storage = memoryStorage();
    storage.setItem(KEY, "not-a-uuid");

    const id = await createDeviceId(storage, idMaker()).get();

    expect(id).toBe(FIRST);
    expect(storage.getItem(KEY)).toBe(FIRST);
  });

  it("Given reading the storage throws, when the device id is asked for, then the answer is null and one warn line is written with the error's name and never the id", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    const id = await createDeviceId(brokenStorage("read"), idMaker()).get();

    expect(id).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
    const line = warn.mock.calls[0]?.map(String).join(" ") ?? "";
    expect(line).toContain("SecurityError");
    expect(line).not.toContain(FIRST);
  });

  it("Given writing the storage throws, when the device id is asked for, then the answer is null (an id that could not be kept is never answered)", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const storage = brokenStorage("write");

    const id = await createDeviceId(storage, idMaker()).get();

    expect(id).toBeNull();
    expect(storage.setItem).toHaveBeenCalled();
  });

  it("Given the device id, when it is kept, then nothing is written to sessionStorage and the session keys in localStorage stay untouched (only jovi.device-id)", async () => {
    const local = memoryStorage();
    const tab = memoryStorage();
    local.setItem("sb-test-auth-token", "session");
    local.setItem.mockClear();
    vi.stubGlobal("localStorage", local);
    vi.stubGlobal("sessionStorage", tab);

    await createDeviceId(deviceStorage, idMaker()).get();

    expect(tab.setItem).not.toHaveBeenCalled();
    expect(tab.length).toBe(0);
    expect(local.setItem.mock.calls).toEqual([[KEY, FIRST]]);
    expect(local.getItem("sb-test-auth-token")).toBe("session");
  });
});

// Spec: agent-os/specs/2026-12-19-1330-shared-is-uuid (B292): same behaviour with the shared `isUuid`.
describe("device id uuid (B292)", () => {
  it('Given a kept device id that is an uppercase v4 uuid, when the device id is asked for, then the kept id comes back and no new one is made; given a kept value "edited", then a new id is made and kept', async () => {
    const upper = "3F2B8C4E-9A1D-4E6F-8B2A-5C7D9E0F1A2B";
    const keptStorage = memoryStorage();
    keptStorage.setItem(KEY, upper);
    const editedStorage = memoryStorage();
    editedStorage.setItem(KEY, "edited");
    const keptMaker = idMaker();
    const editedMaker = idMaker();

    const kept = await createDeviceId(keptStorage, keptMaker).get();
    const remade = await createDeviceId(editedStorage, editedMaker).get();

    expect(kept).toBe(upper);
    expect(keptMaker).not.toHaveBeenCalled();
    expect(remade).toBe(FIRST);
    expect(editedMaker).toHaveBeenCalledTimes(1);
    expect(editedStorage.getItem(KEY)).toBe(FIRST);
  });
});
