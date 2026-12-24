// The notice first on Today when the token left some businesses out (B154). Words in
// ../left-out-notice.ts; display only, the API decides every action.
import { useSignedIn } from "../../auth";
import { leftOutNotice } from "../left-out-notice";
import { AlertRow } from "./AlertRow";

export function BusinessesLeftOutNotice() {
  const notice = leftOutNotice(useSignedIn()?.businessesTruncated ?? false);
  return notice ? <AlertRow icon="info" title={notice.title} line={notice.body} /> : null;
}
