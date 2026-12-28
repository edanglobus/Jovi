// The top of the first tab while nobody has the job (B902): who gave it back, and who can take it. It stays on the
// page, out of sight, under the other tabs: an answer that comes late still has its place to show.
import { type BusinessActions, type JobDetail, tokens, waitsForTech } from "@jovi/shared";
import { GroupCard, InfoRow } from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { canOpenWhoTakesIt, WhoCanTake } from "../../who-takes-it";
import type { OwnerJobView } from "../owner-job";

type Props = {
  job: JobDetail;
  givenBack: OwnerJobView["givenBack"];
  businesses: BusinessActions;
  isShown: boolean;
};

export function WhoTakes({ job, givenBack, businesses, isShown }: Props) {
  const canGive = waitsForTech(job.status) && canOpenWhoTakesIt(job.businessId, businesses);
  if (!givenBack && !canGive) return null;
  return (
    <View style={[styles.parts, !isShown && styles.hidden]}>
      {givenBack ? (
        <GroupCard>
          <InfoRow icon="undo" label={givenBack.title} value={givenBack.line} />
        </GroupCard>
      ) : null}
      {canGive ? <WhoCanTake businessId={job.businessId} jobId={job.id} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  parts: { gap: tokens.space[3] },
  hidden: { display: "none" },
});
