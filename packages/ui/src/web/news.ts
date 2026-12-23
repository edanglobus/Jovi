// The colors of a number that is good or bad news (StatStrip, ListRow).
export type NewsTone = "good" | "bad";
export const NEWS_TONES: Record<NewsTone, string> = {
  good: "text-money-positive",
  bad: "text-status-danger",
};
