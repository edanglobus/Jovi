// The tech's open question about this job, which Today's Review opens the page for.
import { GroupCard, InfoRow } from "@jovi/ui";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { useOpenQuestion } from "../hooks/use-open-question";

export function QuestionCard({ businessId, jobId }: { businessId: string; jobId: string }) {
  const canSee = useSignedIn()?.businesses[businessId]?.includes("balance.view_all") ?? false;
  const question = useOpenQuestion(businessId, jobId, canSee);
  if (!question) return null;
  return (
    <GroupCard title={question.title}>
      <InfoRow icon="message" label={t("money.question.note")} value={question.text} />
    </GroupCard>
  );
}
