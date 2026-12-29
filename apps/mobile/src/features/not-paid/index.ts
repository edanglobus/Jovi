// Door of the not-paid feature (B933): Mark paid on a job closed as not paid, over any list or page with it. The
// part is required on first render, so a feature tested in node can import this door.
import { createElement } from "react";
import type * as Sheet from "./components/MarkJobPaid";

export type { PaidNote } from "./hooks/use-mark-job-paid";
export { owedAmount, owedText, toMarkPaid, type UnpaidJob } from "./mark-paid";

export function MarkJobPaid(props: Sheet.MarkJobPaidProps) {
  const { MarkJobPaid: sheet } = require("./components/MarkJobPaid") as typeof Sheet;
  return createElement(sheet, props);
}
