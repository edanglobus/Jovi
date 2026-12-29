// Job type sheet (design 252:9008): the business's job types as radio rows, each with its usual
// length, and Cancel. Rows and words come from ../edit-job.ts; the types from New job's read.
import type { JobDetail } from "@jovi/shared";
import { Button, GroupCard, ListRow } from "@jovi/ui";
import { useIsNewLook } from "../../appearance";
import { isOffline } from "../../auth";
import { useJobTypes } from "../../new-job";
import { BottomSheet } from "../../shell";
import { jobTypeRows, jobTypeSheetWords, type PickedType } from "../edit-job";
import { ownerJobStateCard } from "../owner-job";
import { JobStateNote } from "./JobStateNote";

export function JobTypeSheet({
  job,
  pickedId,
  onPick,
  onClose,
}: {
  job: JobDetail;
  pickedId: string;
  onPick: (type: PickedType) => void;
  onClose: () => void;
}) {
  // Its sheet has an X.
  const hasX = useIsNewLook();
  const read = useJobTypes(job.businessId);
  const words = jobTypeSheetWords();
  const types = read.data;
  const card = types
    ? null
    : ownerJobStateCard(read.isPending ? "loading" : isOffline(read.error) ? "offline" : "failed");
  return (
    <BottomSheet
      title={words.title}
      line={words.helper}
      closeLabel={words.cancel}
      onClose={onClose}
    >
      {card ? (
        <JobStateNote card={card} onRetry={() => void read.refetch()} />
      ) : (
        <GroupCard role="radiogroup">
          {jobTypeRows(job, types ?? [], pickedId).map((row) => (
            <ListRow
              key={row.id}
              title={row.name}
              line={row.line}
              picked={row.picked}
              onPress={() => onPick(row.type)}
            />
          ))}
        </GroupCard>
      )}
      {hasX ? null : (
        <Button variant="tertiary" onPress={onClose}>
          {words.cancel}
        </Button>
      )}
    </BottomSheet>
  );
}
