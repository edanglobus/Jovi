// Edit job in the job drawer (B273, design jobs-edit-job-drawer 222:11608): Job card with Job
// type, Date, Start time and Length, the push line, Cancel and Save changes, and Tech busy.
// What shows and what is sent: ../edit.ts and ../hooks/use-edit-job.ts.
import { businessClock } from "@jovi/shared";
import { t } from "../../../i18n";
import { Card, inputStyle, LengthChips, labelText, Problem } from "../../new-job";
import {
  Banner,
  Button,
  buttonStyle,
  Dialog,
  Drawer,
  Icon,
  muted,
  offStyle,
  text,
  useNow,
} from "../../ui";
import {
  dateOptions,
  type EditOption,
  jobLine,
  jobTypeOptions,
  movedTime,
  pushLine,
  shownLength,
  shownTime,
  timeOptions,
} from "../edit";
import type { EditJobView } from "../hooks/use-edit-job";

function Select({
  name,
  label,
  value,
  options,
  error,
  onChange,
}: {
  name: string;
  label: string;
  value: string;
  options: readonly EditOption[];
  error?: string | undefined;
  onChange: (value: string) => void;
}) {
  return (
    <div
      data-field={name}
      style={{ display: "flex", flexDirection: "column", gap: "var(--space-xs)" }}
    >
      <label style={{ display: "flex", flexDirection: "column", gap: "var(--space-xs)" }}>
        <span style={labelText}>{label}</span>
        <select
          name={name}
          value={value}
          aria-invalid={error ? true : undefined}
          onChange={(event) => onChange(event.target.value)}
          style={inputStyle(Boolean(error))}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <Problem path={name} message={error} />
    </div>
  );
}

/** The drawer in Edit job: replaces the job view until Cancel or a save. */
export function EditJobDrawer({
  edit,
  timeZone,
  userId,
  onClose,
}: {
  edit: EditJobView;
  timeZone: string;
  userId: string | null;
  onClose: () => void;
}) {
  const now = useNow();
  const { job, draft } = edit;
  if (!job || !draft) return null;
  const shown = shownTime(draft, job);
  const clock = businessClock(new Date(shown), timeZone);
  const push = pushLine(job, userId);
  const footer = (
    <>
      <Button variant="ghost" onPress={edit.onCancel}>
        {t("jobs.edit.cancel")}
      </Button>
      <Button onPress={() => edit.onSave(timeZone)} disabled={edit.sending}>
        {t("jobs.edit.save")}
      </Button>
    </>
  );
  return (
    <Drawer
      open
      title={t("jobs.edit.title", { number: job.number })}
      onClose={() => {
        edit.onCancel();
        onClose();
      }}
      footer={footer}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-lg)" }}>
        {edit.banner ? <Banner type="warning" title={edit.banner} body="" /> : null}
        <Card title={t("jobs.edit.job")} line={jobLine(job)}>
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-md)" }}>
            <Select
              name="jobTypeId"
              label={t("jobs.edit.jobType")}
              value={draft.jobTypeId}
              options={jobTypeOptions(job, edit.jobTypes)}
              error={edit.problems.jobType}
              onChange={edit.onJobType}
            />
            <Select
              name="date"
              label={t("jobs.edit.date")}
              value={clock.day}
              options={dateOptions(shown, now, timeZone)}
              onChange={(day) => edit.onStart(movedTime(shown, timeZone, { day }))}
            />
            <Select
              name="startTime"
              label={t("jobs.edit.startTime")}
              value={String(clock.minute)}
              options={timeOptions(shown, timeZone)}
              error={edit.problems.startTime}
              onChange={(minute) =>
                edit.onStart(movedTime(shown, timeZone, { minute: Number(minute) }))
              }
            />
            <LengthChips
              key={draft.jobTypeId}
              minutes={shownLength(draft, job, edit.jobTypes)}
              error={edit.problems.length}
              onChange={(minutes) => {
                if (minutes !== null) edit.onLength(minutes);
              }}
            />
          </div>
        </Card>
        {push ? <Banner type="info" title={push} body="" /> : null}
      </div>
      {/* Inside the drawer, so its focus trap keeps the check reachable. */}
      <EditBusyCheck edit={edit} timeZone={timeZone} />
    </Drawer>
  );
}

/** The calendar's Tech busy words after the save answered 409, with Change time and Save anyway. */
function EditBusyCheck({ edit, timeZone }: { edit: EditJobView; timeZone: string }) {
  const { busy } = edit;
  if (!busy) return null;
  return (
    <Dialog
      title={busy.title}
      role="dialog"
      onClose={edit.onChangeTime}
      icon={<Icon name="warning" />}
    >
      <p style={{ ...text("body"), ...muted, margin: 0 }}>{busy.words}</p>
      <Button onPress={edit.onChangeTime}>{t("jobs.edit.changeTime")}</Button>
      <button
        type="button"
        onClick={() => edit.onSaveAnyway(timeZone)}
        disabled={edit.sending}
        style={{
          ...buttonStyle("ghost"),
          border: "none",
          background: "transparent",
          color: "var(--color-accent)",
          ...(edit.sending && offStyle),
        }}
      >
        {t("jobs.edit.saveAnyway")}
      </button>
    </Dialog>
  );
}
