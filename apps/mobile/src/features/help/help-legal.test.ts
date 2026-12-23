// Spec: agent-os/specs/2026-12-23-0041-terms-privacy-pages (Links). The Terms and Privacy rows with
// the real switch: help.test.ts sets its own.
import type { ApiClient } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createHelp } from "./help";

const helpAt = (apiUrl: string | undefined) =>
  createHelp({
    api: { call: (async () => undefined) as unknown as ApiClient["call"] },
    userId: "user-dani",
    session: { state: () => ({ status: "signed_out" }) },
    businesses: {},
    supportEmail: undefined,
    apiUrl,
    app: { version: "1.0.0", build: null },
    device: "iPhone 15, iOS 18.2",
    newKey: () => "key-1",
    openUrl: async () => undefined,
  });

describe("Help: Terms and Privacy (B325)", () => {
  it("Given the phone's Help, then the Terms and Privacy rows show with no mock of the switch", () => {
    const { legal } = helpAt("https://api.example.com").view();

    expect(legal).toEqual([
      { label: "Terms of Service", url: "https://api.example.com/terms" },
      { label: "Privacy Policy", url: "https://api.example.com/privacy" },
    ]);
  });
});
