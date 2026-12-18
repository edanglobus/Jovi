// The words of an offer push, shown on a locked phone (B208, F2). Distance is not here: the API
// has no tech position at send time (no tracking in V0); the offer card shows it (B62).
// Spec: agent-os/specs/2026-12-18-2232-offer-push-area
import type { OfferWords } from "./ports";

/** "Lockout · Brooklyn · Urgent"; missing parts are skipped. */
export function offerPushText(words: OfferWords): { title: string; body: string } {
  const parts = [words.jobType, words.area, words.urgent ? "Urgent" : null];
  return { title: "New job offer", body: parts.filter((part) => part).join(" · ") };
}
