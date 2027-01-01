// What opens from a board row (B220): Job actions, then the job's page, the list of
// techs or the cancel reason sheet, and the "Job canceled." line under the board after a cancel.

import type { BoardJob } from "@jovi/shared";
import { tokens } from "@jovi/shared";
import { themed } from "@jovi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useRef } from "react";
import { Platform, Text } from "react-native";
import { useSignedIn } from "../../auth";
import { CancelJobSheet, useCancelJob } from "../../cancel-job";
import type { Me } from "../../job-routes";
import { jobTitle } from "../../job-words";
import { sheetHandoff } from "../../shell";
import { boardKey } from "../board-read";
import { jobActions } from "../job-actions";
import { JobActionsSheet } from "./JobActionsSheet";

type ChangeRoute = NonNullable<NonNullable<ReturnType<typeof jobActions>>["change"]>["href"];

const openTechs = (route: ChangeRoute) => router.push(route);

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
  const client = useQueryClient();
  const cancel = useCancelJob(businessId, () =>
    client.invalidateQueries({ queryKey: boardKey(businessId) }),
  );
  const handoff = useRef(sheetHandoff<BoardJob>(Platform.OS)).current;
  const changeHandoff = useRef(sheetHandoff<ChangeRoute>(Platform.OS)).current;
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
        onChangeTech={() => {
          onClose();
          if (sheet?.change) changeHandoff.hand(sheet.change.href, openTechs);
        }}
        onCancelJob={() => {
          // Close Job actions first; the reason sheet opens once it has gone.
          onClose();
          if (picked) handoff.hand(picked, cancel.open);
        }}
        onDismiss={() => {
          handoff.dismissed(cancel.open);
          changeHandoff.dismissed(openTechs);
        }}
        onClose={onClose}
      />
      <CancelJobSheet cancel={cancel} />
    </>
  );
}

const useStyles = themed((colors) => ({
  line: { ...tokens.text.bodySmall, color: colors.text.tertiary },
}));
