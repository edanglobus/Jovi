// When (B81): Now, or a date and time in the business time zone (never the browser's).
import { t } from "../../../i18n";
import type { NewJobForm } from "../hooks/use-new-job";
import { inputMinimum, inputValue, scheduledAtFromInput } from "../when";
import { ChipGroup, Note, Problem } from "./Fields";
import { inputStyle, labelText } from "./looks";

/** The date and time input, once Pick date & time is chosen. Off until the zone is known. */
function PickTime({ form }: { form: NewJobForm }) {
  const { draft, errors, zone } = form;
  const timeZone = zone.timeZone;
  const zoneNote =
    zone.zone === "loading"
      ? t("newJob.zoneLoading")
      : zone.zone === "failed"
        ? t("newJob.zoneFailed")
        : null;
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "var(--space-xs)",
        marginBlockStart: "var(--space-sm)",
      }}
    >
      <label style={{ display: "flex", flexDirection: "column", gap: "var(--space-xs)" }}>
        <span style={labelText}>{t("newJob.pickTime.label")}</span>
        <input
          name="scheduledAt"
          type="datetime-local"
          disabled={timeZone === null}
          min={timeZone ? inputMinimum(new Date(), timeZone) : undefined}
          value={timeZone && draft.scheduledAt ? inputValue(draft.scheduledAt, timeZone) : ""}
          onChange={(event) => {
            if (timeZone) {
              form.setField("scheduledAt", scheduledAtFromInput(event.target.value, timeZone));
            }
          }}
          style={inputStyle(Boolean(errors.scheduledAt))}
        />
      </label>
      <Note>{zoneNote}</Note>
      <Problem path="scheduledAt" message={errors.scheduledAt} />
    </div>
  );
}

export function WhenField({ form }: { form: NewJobForm }) {
  const scheduled = form.draft.when === "scheduled";
  return (
    <ChipGroup
      field="when"
      legend={t("newJob.when")}
      choices={[
        { id: "now", label: t("newJob.now"), selected: !scheduled },
        { id: "scheduled", label: t("newJob.pickTime"), selected: scheduled },
      ]}
      // Now drops a picked time, so it is never sent.
      onPick={(id) =>
        form.update(
          id === "now"
            ? { ...form.draft, when: "now", scheduledAt: null }
            : { ...form.draft, when: "scheduled" },
        )
      }
    >
      {scheduled ? <PickTime form={form} /> : null}
    </ChipGroup>
  );
}
