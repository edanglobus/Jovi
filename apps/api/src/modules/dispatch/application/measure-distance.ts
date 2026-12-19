// About how far an offered job is from the phone (F2, B62). The phone's point is used once and
// never saved or logged; the job's point never leaves the API.
import { milesBetween, type Point } from "./distance";
import type { OffersRepo } from "./ports";

export type MeasureResult =
  | { ok: true; value: { miles: number | null } }
  | { ok: false; error: "not_found" | "rate_limited" };

export const measureOfferDistance =
  ({ offers }: { offers: Pick<OffersRepo, "point"> }) =>
  async (
    userId: string,
    businessId: string,
    jobId: string,
    from: Point,
  ): Promise<MeasureResult> => {
    const found = await offers.point(userId, businessId, jobId);
    if (found.outcome !== "found") return { ok: false, error: found.outcome };
    return { ok: true, value: { miles: found.point ? milesBetween(from, found.point) : null } };
  };
