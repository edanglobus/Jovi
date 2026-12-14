// The job screen's one next step and its links (F3). The API keeps the legal order.
import type { ApiResult, JobStatus, MovableStatus } from "@jovi/shared";
import type { TextKey } from "../../i18n";

export interface NextStep {
  label: TextKey;
  /** null: the button shows but moves nothing here (close is its own screen, B19). */
  to: MovableStatus | null;
}

export function nextStep(status: JobStatus): NextStep | null {
  switch (status) {
    case "accepted":
      return { label: "techJob.onMyWay", to: "on_the_way" };
    case "on_the_way":
      return { label: "techJob.arrived", to: "arrived" };
    case "arrived":
      return { label: "techJob.closeJob", to: null };
    default:
      return null;
  }
}

/** Product spec F2/F3: offer to on the way in 3 taps. */
export const TAPS_TO_ON_THE_WAY = ["openOffer", "accept", "on_the_way"] as const;

export type MoveOutcome =
  | { kind: "moved" }
  /** The server refused or the job is gone: read the job again and show its real status. */
  | { kind: "reload" }
  | { kind: "offline" }
  | { kind: "failed"; error: { code: string; message: string } };

export function moveOutcome(result: ApiResult<unknown>): MoveOutcome {
  if (result.ok) return { kind: "moved" };
  const { code, message } = result.error;
  if (code === "illegal_status_change" || code === "not_found") return { kind: "reload" };
  if (code === "service_unavailable") return { kind: "offline" };
  return { kind: "failed", error: { code, message } };
}

/** Opens the phone's own maps app (no vendor SDK until the Maps key, B82). */
export function directionsUrl(address: string, os: "ios" | "android"): string {
  const place = encodeURIComponent(address);
  return os === "ios" ? `http://maps.apple.com/?daddr=${place}` : `geo:0,0?q=${place}`;
}

export const callUrl = (phone: string): string => `tel:${phone}`;
