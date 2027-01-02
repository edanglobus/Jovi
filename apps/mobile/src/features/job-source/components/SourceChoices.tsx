// The sources to pick from, once the row's button opened them, and what went wrong (B1050).
import { leadSources } from "@jovi/shared";
import { ChoiceChips, FormNote } from "@jovi/ui";
import { t } from "../../../i18n";
import type { JobSource } from "../hooks/use-job-source";

export function SourceChoices({
  source,
  onCard = false,
}: {
  source: JobSource;
  /** They open inside a white card. */
  onCard?: boolean;
}) {
  if (source.isOpen) {
    return (
      <ChoiceChips
        label={t("newJob.source")}
        hideLabel
        onCard={onCard}
        choices={leadSources.map((value) => ({ value, label: t(`newJob.source.${value}`) }))}
        picked={source.value}
        onPick={source.onPick}
      />
    );
  }
  return source.hasFailed ? <FormNote tone="error">{t("jobPage.source.failed")}</FormNote> : null;
}
