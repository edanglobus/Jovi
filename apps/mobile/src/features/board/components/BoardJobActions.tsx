// What opens from a board row (B220): Job actions, then the job's page or the cancel reason sheet, and
// the "Job canceled." line under the board after a cancel.
import type { BoardJob } from "@jovi/shared";
import { textStyles, themed } from "@jovi/ui";
import { router } from "expo-router";
import { useRef } from "react";
import { Platform, Text } from "react-native";
import { useSignedIn } from "../../auth";
import { jobTitle, type Me } from "../../job-words";
import { sheetHandoff } from "../../shell";
import { cancelHint, jobActions } from "../cancel";
import { useCancelJob } from "../hooks/use-cancel-job";
import { CancelJobSheet } from "./CancelJobSheet";
import { JobActionsSheet } from "./JobActionsSheet";

export function BoardJobActions({
  businessId,
  me,
  picked: jobs,
  onPick,
  onClose,
}: {
  businessId: string;
  me: Me;
  /** The job whose Job actions is open, then the others it lists; none: closed. */
  picked: readonly BoardJob[];
  onPick: (jobs: BoardJob[]) => void;
  onClose: () => void;
}) {
  const styles = useStyles();
  const signedIn = useSignedIn();
  const [picked, ...others] = jobs;
  const cancel = useCancelJob(businessId);
  const handoff = useRef(sheetHandoff<BoardJob>(Platform.OS)).current;
  const sheet = picked ? jobActions(picked, businessId, signedIn?.businesses ?? {}, me) : null;
  return (
    <>
      {cancel.line ? (
        <Text accessibilityLiveRegion="polite" style={styles.line}>
          {cancel.line}
        </Text>
      ) : null}
      <JobActionsSheet
        sheet={sheet}
        others={others.map((job) => ({ id: job.id, title: jobTitle(job) }))}
        onOther={(id) =>
          onPick([...jobs.filter((job) => job.id === id), ...jobs.filter((job) => job.id !== id)])
        }
        onOpenJob={() => {
          onClose();
          if (sheet?.open) router.push(sheet.open.href);
        }}
        onCancelJob={() => {
          // Close Job actions first; the reason sheet opens once it has gone.
          onClose();
          if (picked) handoff.hand(picked, cancel.open);
        }}
        onDismiss={() => handoff.dismissed(cancel.open)}
        onClose={onClose}
      />
      <CancelJobSheet
        key={cancel.job?.id ?? "closed"}
        job={cancel.job}
        hint={cancel.job ? cancelHint(cancel.job, signedIn?.userId ?? "") : null}
        sending={cancel.sending}
        card={cancel.card}
        onSend={(choice, note) => void cancel.send(choice, note)}
        onAgain={() => void cancel.again()}
        onKeep={cancel.keep}
      />
    </>
  );
}

const useStyles = themed((colors) => ({
  line: { ...textStyles.callout, color: colors.legacy.inkMuted },
}));
