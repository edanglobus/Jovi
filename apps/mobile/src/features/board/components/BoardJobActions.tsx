// What opens from a board row (B220): Job actions, then the cancel reason sheet, and the
// "Job canceled." line under the board after a cancel.
import type { BoardJob } from "@jovi/shared";
import { colors, textStyles } from "@jovi/ui";
import { StyleSheet, Text } from "react-native";
import { useSignedIn } from "../../auth";
import { cancelHint, jobActions } from "../cancel";
import { useCancelJob } from "../hooks/use-cancel-job";
import { CancelJobSheet } from "./CancelJobSheet";
import { JobActionsSheet } from "./JobActionsSheet";

export function BoardJobActions({
  businessId,
  picked,
  onClose,
}: {
  businessId: string;
  /** The tapped job whose Job actions is open. */
  picked: BoardJob | null;
  onClose: () => void;
}) {
  const signedIn = useSignedIn();
  const cancel = useCancelJob(businessId);
  return (
    <>
      {cancel.line ? (
        <Text accessibilityLiveRegion="polite" style={styles.line}>
          {cancel.line}
        </Text>
      ) : null}
      <JobActionsSheet
        sheet={picked ? jobActions(picked, businessId, signedIn?.businesses ?? {}) : null}
        onCancelJob={() => {
          if (picked) cancel.open(picked);
          onClose();
        }}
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

const styles = StyleSheet.create({
  line: { ...textStyles.callout, color: colors.inkMuted },
});
