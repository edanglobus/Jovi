// Spec: agent-os/specs/2026-12-15-2210-offer-place-hardening ("Distance cap (API)", B209).
import { describe, expect, it } from "vitest";
import { measureOfferDistance } from "./measure-distance";
import type { OffersRepo } from "./ports";

const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const NEAR = { lat: 40.6935, lng: -73.9826 };

/** A repo whose point call answers the given outcome. */
const offers = (answer: unknown): Pick<OffersRepo, "point"> => ({
  point: async () => answer as never,
});

describe("measureOfferDistance cap per offer life (B209)", () => {
  it("Given `dispatch.offer_point` answers `rate_limited`, when the tech measures, then the answer is the error `rate_limited` with no miles", async () => {
    const measure = measureOfferDistance({ offers: offers({ outcome: "rate_limited" }) });

    const result = await measure(ANN, BUSINESS, JOB, NEAR);

    expect(result).toEqual({ ok: false, error: "rate_limited" });
  });
});
