// Spec: agent-os/specs/2026-12-18-2232-offer-push-area (acceptance "Push text (API)"), B208.
import { describe, expect, it } from "vitest";
import { offerPushText } from "./offer-push-text";

describe("offerPushText", () => {
  it('given words "Lockout", "Brooklyn", urgent, when the text is built, then the title is "New job offer" and the body "Lockout · Brooklyn · Urgent"', () => {
    const words = { jobType: "Lockout", area: "Brooklyn", urgent: true };

    const text = offerPushText(words);

    expect(text).toEqual({ title: "New job offer", body: "Lockout · Brooklyn · Urgent" });
  });

  it('given words with no area and not urgent, when the text is built, then the body is "Lockout"', () => {
    const words = { jobType: "Lockout", area: null, urgent: false };

    const text = offerPushText(words);

    expect(text).toEqual({ title: "New job offer", body: "Lockout" });
  });

  it('given words with area "11215" and not urgent, when the text is built, then the body is "Lockout · 11215"', () => {
    const words = { jobType: "Lockout", area: "11215", urgent: false };

    const text = offerPushText(words);

    expect(text).toEqual({ title: "New job offer", body: "Lockout · 11215" });
  });
});
