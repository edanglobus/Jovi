import type { TextEntry } from "@jovi/shared";

// Every word the app shows, by key (constants-and-text.md). US English for V0; `he.ts` comes
// later with the same keys. Words fit any service business, not only locksmiths.
export const en = {
  "app.name": "Jovi",
  "app.tagline": "Jobs, team and money in one place",
  "app.crash.title": "Something went wrong",
  "app.crash.body": "Your data is safe. Try again.",
  "app.crash.retry": "Try again",

  "common.back": "Back",

  // Sign in (B11). Design: design/mobile/onboarding-and-login
  "auth.welcome.title": "Sign in to Jovi",
  "auth.welcome.body": "See your job offers, manage today's work, and track what you earned.",
  "auth.welcome.phone": "Text me a sign-in code",
  "auth.welcome.email": "Use email or username",
  "auth.welcome.terms": "By continuing, you agree to the Terms and Privacy Policy.",
  "auth.phone.title": "What's your number?",
  "auth.phone.body": "We'll text you a 6-digit code. No password needed.",
  "auth.phone.label": "Phone number",
  "auth.phone.send": "Send code",
  "auth.phone.rates": "Message and data rates may apply.",
  "auth.phone.invalid": "Enter a valid US phone number.",
  "auth.phone.failed": "We couldn't send the code. Try again.",
  "auth.code.title": "Enter the code",
  "auth.code.sentTo": "Sent to {phone} · ",
  "auth.code.edit": "Edit",
  "auth.code.label": "6-digit code",
  "auth.code.resendIn": "Didn't get it? Resend in {time}",
  "auth.code.resend": "Resend code",
  "auth.code.verify": "Verify code",
  "auth.code.wrong": "That code didn't work. Check it and try again.",
  "auth.code.failed": "We couldn't check the code. Try again.",

  // The four tabs, the same for owner and tech
  "tabs.today": "Today",
  "tabs.jobs": "Jobs",
  "tabs.money": "Money",
  "tabs.me": "Me",
  "tabs.soon": "Coming soon",
  "tabs.soonBody": "This part of Jovi is being built.",
  "me.signOut": "Sign out",

  // One per common API error code; module codes are added with their screens.
  "errors.general": "Something went wrong. Try again.",
  "errors.validation_failed": "Check the highlighted fields.",
  "errors.unauthorized": "Your session ended. Sign in again.",
  "errors.forbidden": "You don't have access to this.",
  "errors.not_found": "We couldn't find that. It may have been removed.",
  "errors.conflict": "This changed in the meantime. Refresh and try again.",
  "errors.rate_limited": "Too many tries. Wait a moment and try again.",
  "errors.service_unavailable": "We can't reach Jovi right now. Try again soon.",
  "errors.internal_error": "Something went wrong on our side. Try again.",
} as const satisfies Record<string, TextEntry>;

export type TextKey = keyof typeof en;
