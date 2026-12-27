// The words of a push with no text of its own (or with only a line): a locked phone runs no app code, so the API sends
// them. The title says what happened, the body what it means for the person. No customer, street or amount:
// anyone can read a locked phone. Titles are notifications.says.* in the apps' en.ts.
// Spec: agent-os/specs/2026-12-27-2000-little-things
import type { NotificationCategory } from "@jovi/shared";

export const pushWords: Record<NotificationCategory, { title: string; body: string }> = {
  job_offer: { title: "You have a new job offer", body: "Accept it or pass." },
  job_reminder: {
    title: "Your next job starts soon",
    body: "Open it for the address and the customer's number.",
  },
  job_changed: { title: "New, changed or canceled job", body: "Open it to see what's new." },
  week_closed: {
    title: "You're settled up with the business",
    body: "Open Money to see which jobs were in it.",
  },
  fix_answered: {
    title: "Your fix request has an answer",
    body: "Open the job to see the amount now.",
  },
  offer_canceled: { title: "That job is no longer available", body: "Nothing for you to do." },
  job_taken: { title: "A tech took the job", body: "Open it to see who's going." },
  job_not_taken: {
    title: "Nobody took the job yet",
    body: "Send it to someone else, or call a tech.",
  },
  job_handed_back: { title: "A tech gave a job back", body: "It needs someone else." },
  fix_requested: {
    title: "A tech asked you to check a job",
    body: "They think its amount is wrong.",
  },
  job_closed: { title: "A job is done", body: "Open it to see how it went." },
  job_stuck: {
    title: "On the way for an hour",
    body: "The tech hasn't arrived yet. A quick call may help.",
  },
  job_added: { title: "A tech added a job", body: "Open it to see when it is." },
  invoice_email_failed: {
    title: "An invoice didn't reach the customer",
    body: "Check the email address and send it again.",
  },
  estimate_email_failed: {
    title: "An estimate didn't reach the customer",
    body: "Check the email address and send it again.",
  },
  evening_summary: { title: "How today went", body: "Open Today to see it." },
  estimate_approved: { title: "The customer approved the estimate", body: "The job can go ahead." },
  estimate_declined: {
    title: "The customer declined the estimate",
    body: "A call may still help.",
  },
  new_device_login: {
    title: "New log in on another device",
    body: "Not you? Change your password now.",
  },
  export_ready: { title: "Your Excel file is ready", body: "Open it to download the file." },
};
