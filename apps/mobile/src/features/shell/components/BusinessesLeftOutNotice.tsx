// The notice first on Today when the token left some businesses out (B154). Words in
// ../left-out-notice.ts; display only, the API decides every action.
import { Notice } from "@jovi/ui";
import { useSignedIn } from "../../auth";
import { leftOutNotice } from "../left-out-notice";

export function BusinessesLeftOutNotice() {
  const notice = leftOutNotice(useSignedIn()?.businessesTruncated ?? false);
  return notice ? <Notice title={notice.title} body={notice.body} /> : null;
}
