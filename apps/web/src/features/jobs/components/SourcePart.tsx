// "Where did they find you?": a row while closing a job, and a line of a closed job's details (B1050). The choices stay
// open until Done, so the arrow keys can go through them.
// Spec: agent-os/specs/2027-01-02-1030-source-after-close
import { leadSources } from "@jovi/shared";
import { ChoiceChips, type DrawerFact, DrawerNote, DrawerRow, RowButton } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { type JobSource, type SourceJob, useJobSource } from "../hooks/use-job-source";

const ICONS = { add: "plus", edit: "pencil", done: "check" } as const;

function SourceButton({ source, disabled }: { source: JobSource; disabled?: boolean }) {
  const word = source.isOpen ? "done" : source.value === null ? "add" : "edit";
  const label = t(`jobPage.source.${word}`);
  return (
    <RowButton
      icon={ICONS[word]}
      aria-label={`${label}: ${t("newJob.leadSource")}`}
      aria-expanded={source.isOpen}
      disabled={disabled}
      onClick={source.onToggle}
    >
      {label}
    </RowButton>
  );
}

/** What the button opened, and what went wrong. */
export function SourceChoices({ source, disabled }: { source: JobSource; disabled?: boolean }) {
  if (!source.isOpen && !source.hasFailed) return null;
  return (
    <div className="grid gap-2 py-2">
      {source.isOpen ? (
        <ChoiceChips
          label={t("newJob.leadSource")}
          hideLabel
          choices={leadSources.map((value) => ({ value, label: t(`jobs.detail.source.${value}`) }))}
          picked={source.value}
          onPick={source.onPick}
          disabled={disabled}
        />
      ) : null}
      {source.hasFailed ? <DrawerNote role="alert">{t("jobPage.source.failed")}</DrawerNote> : null}
    </div>
  );
}

const textOf = ({ value }: JobSource, empty: string) =>
  value === null ? empty : t(`jobs.detail.source.${value}`);

export function SourceRow({
  job,
  hasIcon = false,
  disabled,
}: {
  job: SourceJob;
  hasIcon?: boolean;
  disabled: boolean;
}) {
  const source = useJobSource(job);
  return (
    <>
      <DrawerRow
        {...(hasIcon && { icon: "search" as const })}
        title={t("newJob.leadSource")}
        line={textOf(source, t("jobs.close.optional"))}
        end={<SourceButton source={source} disabled={disabled} />}
      />
      <SourceChoices source={source} disabled={disabled} />
    </>
  );
}

/** The last line of a closed job's details, for who may change it; its choices stand under them. */
export const sourceFact = (source: JobSource): DrawerFact => ({
  label: t("jobs.panel.foundYouOn"),
  value: textOf(source, t("jobPage.source.none")),
  end: <SourceButton source={source} />,
});
