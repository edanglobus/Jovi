import type { TextEntry } from "@jovi/shared";

// Every word the web shows, by key (constants-and-text.md). US English for V0; `he.ts` comes
// later with the same keys. Words fit any service business, not only locksmiths.
export const en = {
  "app.name": "Jovi",

  // Log in (B97). Phone code only until password login (B37, B44).
  "logIn.title": "Log in to Jovi",
  "logIn.subtitle": "For owners and office staff. Technicians use the phone app.",
  "logIn.phone.label": "Phone number",
  "logIn.phone.prefix": "+1",
  "logIn.phone.placeholder": "(555) 214-0198",
  "logIn.phone.send": "Send code",
  "logIn.phone.sending": "Sending…",
  "logIn.phone.rates": "Message and data rates may apply.",
  "logIn.phone.invalid": "Enter a valid US phone number.",
  "logIn.phone.failed": "We couldn't send the code. Try again.",
  "logIn.code.label": "6-digit code",
  "logIn.code.sentTo": "Sent to {phone}",
  "logIn.code.change": "Change number",
  "logIn.code.resendIn": "Didn't get it? Resend in {time}",
  "logIn.code.resend": "Resend code",
  "logIn.code.wrong": "That code didn't work. Check it and try again.",
  "logIn.code.failed": "We couldn't check the code. Try again.",

  // Signed in without owner actions (a tech): the web is for owners (ADR 0016).
  "usePhoneApp.title": "Use the Jovi phone app",
  "usePhoneApp.body": "Technicians use the Jovi phone app",
  "usePhoneApp.logOut": "Log out",

  // Owner web layout (B99): sidebar sections, shell and page states.
  "nav.label": "Main",
  "nav.dashboard": "Dashboard",
  "nav.calendar": "Calendar",
  "nav.jobs": "Jobs",
  "nav.customers": "Customers",
  "nav.money": "Money",
  "nav.insights": "Insights",
  "nav.team": "Team",
  "nav.settings": "Settings",
  "nav.collapse": "Collapse sidebar",
  "nav.expand": "Expand sidebar",
  "comingSoon.title": "Coming soon",
  "comingSoon.body": "This page is on its way.",
  "notFound.title": "We can't find that page",
  "notFound.body": "The link may be old, or the page was moved.",
  "notFound.action": "Go to Dashboard",
  "ui.close": "Close",
  "ui.loading": "Loading…",
  "ui.error.title": "Something went wrong",
  "ui.error.body": "We couldn't load this page. Check your connection and try again.",
  "ui.error.retry": "Try again",
  "ui.offline.title": "You're offline",
  "ui.offline.body":
    "You're seeing what was saved last. Changes can't be sent until you're back online.",
  "ui.offline.retry": "Retry connection",

  // Dashboard (B100): today's board for the owner (design web 01).
  "dashboard.title": "Business overview",
  "dashboard.revenue": "Revenue today",
  "dashboard.jobs": "Jobs today",
  "dashboard.jobsLine": "{done} done · {moving} moving · {waiting} waiting",
  "dashboard.unassigned": "Unassigned",
  "dashboard.oldest": "Oldest {time}",
  "dashboard.cash": "Cash techs hold",
  "dashboard.cashFrom": { one: "From {count} tech", other: "From {count} techs" },
  "dashboard.needsAttention": "Needs attention",
  "dashboard.needsAttentionHint": "No tech has accepted these jobs yet",
  "dashboard.offeredTo": {
    one: "Offered to {count} tech · {time}",
    other: "Offered to {count} techs · {time}",
  },
  "dashboard.noTechYet": "No tech yet · {time}",
  "dashboard.urgent": "Urgent",
  "dashboard.nothingNeeded": "Nothing needs you right now",
  "dashboard.teamJobs": "Team jobs today",
  "dashboard.teamJobsHint": "In progress, later today and closed",
  "dashboard.column.job": "Job",
  "dashboard.column.tech": "Technician",
  "dashboard.column.status": "Status",
  "dashboard.column.amount": "Amount",
  "dashboard.noTech": "No tech yet",
  "dashboard.minutes": "{minutes} min",
  "dashboard.hours": "{hours} h {minutes} min",
  "dashboard.status.new": "New",
  "dashboard.status.offered": "Offered",
  "dashboard.status.accepted": "Accepted",
  "dashboard.status.on_the_way": "On the way",
  "dashboard.status.arrived": "Arrived",
  "dashboard.status.done": "Done",
  "dashboard.status.canceled": "Canceled",
  "dashboard.error": "Dashboard couldn't load",
  "dashboard.empty": "No activity today",
  "dashboard.emptyBody": "New jobs, payments and closed jobs will appear here.",

  // Shown when config.json is missing or wrong. The detail goes to the console only.
  "start.error.title": "Jovi can't start",
  "start.error.body": "Something is wrong with this site's setup. Try again later.",
} satisfies Record<string, TextEntry>;

export type TextKey = keyof typeof en;
