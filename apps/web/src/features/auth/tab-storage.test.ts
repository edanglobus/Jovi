// Spec: agent-os/specs/2026-12-14-2205-web-login (Session). B96 security note: the session
// lives in the tab only, never localStorage.
import { afterEach, describe, expect, it, vi } from "vitest";
import { memoryStorage } from "../../../test/auth.fake";
import { tabStorage } from "./tab-storage";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("tab storage", () => {
  it("Given a signed-in owner, when the session is saved, then it is written only to the tab's sessionStorage, never to localStorage", async () => {
    const tab = memoryStorage();
    const local = memoryStorage();
    vi.stubGlobal("sessionStorage", tab);
    vi.stubGlobal("localStorage", local);

    await tabStorage.setItem("sb-test-auth-token", '{"access_token":"t"}');

    expect(tab.getItem("sb-test-auth-token")).toBe('{"access_token":"t"}');
    expect(local.setItem).not.toHaveBeenCalled();
    expect(local.length).toBe(0);
  });

  it("Given a saved session in the tab, when it is read and then removed, then it comes back from sessionStorage and is gone after", async () => {
    const tab = memoryStorage();
    vi.stubGlobal("sessionStorage", tab);
    vi.stubGlobal("localStorage", memoryStorage());
    tab.setItem("sb-test-auth-token", "saved");

    const read = await tabStorage.getItem("sb-test-auth-token");
    await tabStorage.removeItem("sb-test-auth-token");

    expect(read).toBe("saved");
    expect(tab.getItem("sb-test-auth-token")).toBeNull();
  });
});
