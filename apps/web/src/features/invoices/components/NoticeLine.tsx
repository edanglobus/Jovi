import { Banner } from "../../ui";
import type { LineNotice } from "../invoices";

/** How an action went, in one line that is read out. */
export function NoticeLine({ notice }: { notice: LineNotice }) {
  return (
    <Banner type={notice.kind === "done" ? "success" : "warning"} title={notice.line} body="" />
  );
}
