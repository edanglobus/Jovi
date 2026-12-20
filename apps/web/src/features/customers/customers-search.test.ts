// Spec: agent-os/specs/2026-12-19-1330-shared-is-uuid (B292): the `customer` search value keeps
// the same behaviour with the shared `isUuid`.
import { describe, expect, it } from "vitest";
import { customersSearch } from ".";

describe("customersSearch uuid (B292)", () => {
  it('Given a customers search with an uppercase v4 uuid as `customer`, when `customersSearch` reads it, then it keeps it; given "not-a-uuid", then `customer` is dropped', () => {
    const upper = "3F2B8C4E-9A1D-4E6F-8B2A-5C7D9E0F1A2B";

    const kept = customersSearch({ customer: upper });
    const bad = customersSearch({ customer: "not-a-uuid" });

    expect(kept).toEqual({ customer: upper });
    expect(bad).toEqual({});
  });
});
