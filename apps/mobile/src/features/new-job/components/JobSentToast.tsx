// "Job sent · Offered to 3 · waiting" (design owner-companion-new-job, Today / Job sent) or "Added for Bright
// Home Services" (B436) above the tab bar, with Undo on the right. Undo rules live in ../sent-toast.ts (B233).
import { type QueryKey, useQueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { api } from "../../auth";
import { UndoToast } from "../../shell";
import { isGoodNews, readAgain, sentToast } from "../sent-toast";

/** `shownIn`: the reads that list a job. The tabs give them, as those features import this one. */
export function JobSentToast({
  shownIn,
}: {
  shownIn: readonly ((businessId: string) => QueryKey)[];
}) {
  const view = useSyncExternalStore(sentToast.listen, sentToast.read);
  const queryClient = useQueryClient();
  if (!view) return null;
  const undo = () =>
    sentToast.undo({
      call: (route, input) => api.call(route, input as never),
      rereads: readAgain(queryClient, shownIn),
    });
  return (
    <UndoToast text={view.text} isGoodNews={isGoodNews(view)} undo={view.undo} onUndo={undo} />
  );
}
