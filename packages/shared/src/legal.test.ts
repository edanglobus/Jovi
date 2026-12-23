// Spec: agent-os/specs/2026-12-23-0041-terms-privacy-pages (Links). `LEGAL_PAGES` is one object that
// everything reads when it is asked, so a test can turn the switch off.
import { afterEach, describe, expect, it } from "vitest";
import * as shared from "./index";

const { LEGAL_PAGES } = shared;
const legal = LEGAL_PAGES as { areLive: boolean };
const wasLive = legal.areLive;
const { legalUrls } = shared as unknown as {
  legalUrls: (origin: string | null | undefined) => { terms: string; privacy: string } | null;
};

afterEach(() => {
  legal.areLive = wasLive;
});

describe("legal pages (B325)", () => {
  it("Given `LEGAL_PAGES`, then `areLive` is on, at `/terms` and `/privacy`", () => {
    expect(LEGAL_PAGES).toMatchObject({ areLive: true, terms: "/terms", privacy: "/privacy" });
  });

  it("Given an address with or without a slash at its end, then `legalUrls` gives both urls", () => {
    const both = {
      terms: "https://app.example.com/terms",
      privacy: "https://app.example.com/privacy",
    };

    expect(legalUrls("https://app.example.com")).toEqual(both);
    expect(legalUrls("https://app.example.com/")).toEqual(both);
  });

  it("Given no address or the pages are not live, then `legalUrls` gives null", () => {
    const noAddress = [legalUrls(null), legalUrls(undefined), legalUrls("")];
    legal.areLive = false;
    const notLive = legalUrls("https://app.example.com");

    expect(noAddress).toEqual([null, null, null]);
    expect(notLive).toBeNull();
  });
});
