// Support routes and shapes: help and feedback (B327). The help screens (B328) send feedback here;
// the API saves it and emails it to SUPPORT_EMAIL through the email port.
// Spec: agent-os/specs/2026-12-22-0500-feedback
import { z } from "zod";
import { defineRoute } from "./route";

/** Lengths the help screens check too, so the person sees the rule before sending. */
export const feedbackLimits = {
  textMaxChars: 2000,
  screenMaxChars: 100,
  appVersionMaxChars: 40,
  deviceMaxChars: 120,
} as const;

// Control characters would break the email's lines or hide text. The feedback text may hold
// new lines and tabs; the short fields hold none.
// biome-ignore lint/suspicious/noControlCharactersInRegex: the rule is about control characters
const controlExceptLines = /[\u0000-\u0008\u000B-\u001F\u007F]/;
// biome-ignore lint/suspicious/noControlCharactersInRegex: the rule is about control characters
const anyControl = /[\u0000-\u001F\u007F]/;

const shortField = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((value) => !anyControl.test(value), "No control characters");

export const feedbackInputSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1)
    .max(feedbackLimits.textMaxChars)
    .refine((value) => !controlExceptLines.test(value), "No control characters")
    .describe("What the person wrote"),
  screen: shortField(feedbackLimits.screenMaxChars).describe(
    "The screen the person sent it from, e.g. me/help or settings/help",
  ),
  appVersion: z
    .string()
    .trim()
    .min(1)
    .max(feedbackLimits.appVersionMaxChars)
    .regex(/^[0-9A-Za-z][0-9A-Za-z.+-]*$/, "Letters, digits, dots, plus and minus")
    .describe("The app's version, e.g. 1.4.0+52"),
  device: shortField(feedbackLimits.deviceMaxChars).describe(
    "The phone or browser, e.g. iPhone 15, iOS 18.2",
  ),
});
export type FeedbackInput = z.infer<typeof feedbackInputSchema>;

export const sentFeedbackSchema = z.object({
  id: z.uuid(),
  createdAt: z.iso.datetime(),
});
export type SentFeedback = z.infer<typeof sentFeedbackSchema>;

// Spec: agent-os/specs/2026-12-22-0500-feedback
export const sendFeedback = defineRoute({
  id: "sendFeedback",
  method: "post",
  path: "/v1/businesses/{businessId}/feedback",
  tag: "support",
  summary: "Send feedback from the help screen. Saved for the business and emailed to Jovi support",
  // Any member may send it (owner or tech): it is the person's own record,
  // so `signed_in` plus assertMember; the definer function checks membership live.
  access: "signed_in",
  idempotent: true,
  params: z.object({ businessId: z.uuid() }),
  body: feedbackInputSchema,
  response: { status: 201, schema: z.object({ feedback: sentFeedbackSchema }) },
  errors: [
    { status: 404, code: "not_found", when: "The caller is not in the business" },
    {
      status: 429,
      code: "rate_limited",
      when: "Too much feedback from this person or this business in a short time. Retry-After gives the seconds to wait",
    },
  ],
});

// Not in apiRoutes yet: the red step adds it with the API route (the drift test refuses a
// contract route the app does not serve).
export const supportRoutes = [sendFeedback] as const;
