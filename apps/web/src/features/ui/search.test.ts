// Spec: agent-os/specs/2026-12-23-2045-job-text-and-lock-guard (B552)
import { searchCustomers } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { searchText } from "./search";

describe("searchText", () => {
  it("Given a search text with a tab or half an emoji inside, when the app builds the body, then it is one clean line the contract accepts", () => {
    const typed = ["Maria\tLopez", "412 7th\r\nAve", "Maria \ud83d"];

    const sent = typed.map(searchText);

    expect(sent).toEqual(["Maria Lopez", "412 7th Ave", "Maria"]);
    for (const q of sent) expect(searchCustomers.body.safeParse({ q }).success).toBe(true);
  });

  it("Given a search with fewer than 2 characters left, when it is typed, then it asks without `q`", () => {
    const typed = ["\u0000\u0007\u009f", "M\u0000", "M\ud83d", "Ma"];

    const sent = typed.map(searchText);

    expect(sent).toEqual([undefined, undefined, undefined, "Ma"]);
  });
});
