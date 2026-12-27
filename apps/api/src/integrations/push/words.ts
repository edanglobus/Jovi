// Title of a push with no text (text null): a locked phone runs no app code, so the API sends
// the words. Same English as notifications.category.* in apps/mobile/src/i18n/en.ts.
import type { NotificationCategory } from "@jovi/shared";

export const categoryWords: Record<NotificationCategory, string> = {
  job_offer: "Job offer",
  job_reminder: "Job reminder",
  job_changed: "New, changed or canceled job",
  week_closed: "Week closed",
  fix_answered: "Fix answered",
  offer_canceled: "Job no longer available",
  job_taken: "Job taken",
  job_not_taken: "Job not taken",
  job_handed_back: "Job handed back",
  fix_requested: "Fix requested",
  job_closed: "Job closed",
  job_stuck: "Job stuck",
  job_added: "Job added by a tech",
  invoice_email_failed: "Invoice email failed",
  estimate_email_failed: "Estimate email failed",
  evening_summary: "Evening summary",
  settle_up_day: "Settle-up day reminder",
  estimate_approved: "Estimate approved",
  estimate_declined: "Estimate declined",
  new_device_login: "New sign-in on another device",
  export_ready: "Excel file ready",
};
