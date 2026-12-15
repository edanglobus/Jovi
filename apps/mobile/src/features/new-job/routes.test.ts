// Spec: agent-os/specs/2026-12-15-0715-new-job-prefill (B84, "Customer card button").
// The card links to New job through the new-job door, so customers never knows its path.
import { describe, expect, it } from "vitest";
import { newJobRoute } from "./routes";

const BUSINESS_B = "0193b6a0-7c00-7000-8000-00000000000b";
const TOM_PHONE = "+17185550142";

describe("newJobRoute", () => {
  it('Given "New job for Tom" in business B, when it is tapped, then New job opens with `businessId` B and Tom\'s phone (E.164), name and last address', () => {
    const tom = {
      phone: TOM_PHONE,
      name: "Tom Becker",
      lastAddress: "88 Bay Ridge Pkwy, Brooklyn",
    };

    const route = newJobRoute(BUSINESS_B, tom);

    expect(route).toEqual({
      pathname: "/new-job",
      params: {
        businessId: BUSINESS_B,
        phone: TOM_PHONE,
        name: "Tom Becker",
        address: "88 Bay Ridge Pkwy, Brooklyn",
      },
    });
  });
});
