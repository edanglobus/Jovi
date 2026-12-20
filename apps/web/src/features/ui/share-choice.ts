// The tech share choice (F4): follow what the close uses without one, or a whole percent. Added
// for the job drawer's change card (B296); team keeps its own copy until PR 516 lands.

/** Follow the business default (or what it follows), or a whole percent of its own. */
export type ShareChoice = { kind: "default" } | { kind: "custom"; percent: number };

/** What Save sends: a whole percent, or null to follow the default. */
export const percentBody = (choice: ShareChoice): number | null =>
  choice.kind === "default" ? null : choice.percent;
