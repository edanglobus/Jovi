// Days off, the location switch (B802) and private notes in a tech's panel (B624), in the looks of design/v4/side-panel.
// Spec: agent-os/specs/2026-12-26-0100-team-notes-days-off
import { MAX_MEMBER_NOTES, type TeamMember, type TimeOff } from "@jovi/shared";
import { Button, DrawerFields, DrawerNote, DrawerRow, DrawerSection, Textarea } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { DayField, daysOffText } from "../../ui";
import type { CareDrafts } from "../hooks/use-care-drafts";
import { type DaysOffView, useDaysOff, useLocationSwitch, useNotes } from "../hooks/use-tech-care";
import { firstName } from "../member";

export type TimeOffRead = {
  timeOff: TimeOff[] | undefined;
  isFailed: boolean;
  retry: () => void;
  timeZone: string | null;
  /** The business's today. */
  today: string | null;
};

type CareProps = {
  businessId: string;
  member: TeamMember;
  /** null: they may not see who is off, so the days off are left out. */
  read: TimeOffRead | null;
  drafts: CareDrafts;
  onRefused: (businessId: string) => void;
};

function DaysOffFields({ view, timeZone }: { view: DaysOffView; timeZone: string | null }) {
  const { form, problems } = view;
  if (!form) return null;
  return (
    <>
      <DayField
        name="firstDay"
        label={t("team.daysOff.first")}
        timeZone={timeZone}
        disabled={view.isAdding}
        day={form.firstDay}
        error={problems?.firstDay}
        errorPath="firstDay"
        onPick={view.onFirstDay}
      />
      <DayField
        name="lastDay"
        label={t("team.daysOff.last")}
        timeZone={timeZone}
        disabled={view.isAdding}
        day={form.lastDay}
        min={form.firstDay || undefined}
        error={problems?.lastDay ?? view.error ?? undefined}
        errorPath="lastDay"
        onPick={view.onLastDay}
      />
      <DrawerNote
        action={
          <Button
            size="sm"
            variant="secondary"
            loading={view.isAdding}
            loadingLabel={t("working.saving")}
            disabled={view.isBusy}
            onClick={view.onSave}
          >
            {t("team.daysOff.save")}
          </Button>
        }
      >
        <Button size="sm" variant="secondary" disabled={view.isBusy} onClick={view.onCancel}>
          {t("team.daysOff.cancel")}
        </Button>
      </DrawerNote>
    </>
  );
}

function DaysOffRows({
  view,
  days,
  today,
}: {
  view: DaysOffView;
  days: TimeOff[];
  today: string | null;
}) {
  return days.map((one) => (
    <DrawerRow
      key={one.id}
      icon="calendar"
      title={daysOffText(one)}
      {...(today !== null && one.firstDay <= today && { line: t("team.daysOff.now") })}
      end={
        <Button
          size="sm"
          variant="tertiary"
          disabled={view.isBusy}
          aria-label={t("team.daysOff.removeSpoken", { days: daysOffText(one) })}
          onClick={() => view.onRemove(one)}
        >
          {t("team.daysOff.remove")}
        </Button>
      }
    />
  ));
}

/** What the last save did, then what days off mean: one line, so nothing jumps. */
function DaysOffNote({ view, days, name }: { view: DaysOffView; days: TimeOff[]; name: string }) {
  const note = t(days.length > 0 ? "team.daysOff.note" : "team.daysOff.none", { name });
  return (
    <DrawerNote role="status">
      {view.done ? `${t(`team.daysOff.${view.done}`)} · ${note}` : note}
    </DrawerNote>
  );
}

function DaysOffSection({ read, ...input }: CareProps & { read: TimeOffRead }) {
  const { member } = input;
  const view = useDaysOff(input);
  if (read.isFailed) {
    return (
      <DrawerSection title={t("team.daysOff")}>
        <DrawerNote
          role="alert"
          action={
            <Button size="sm" variant="tertiary" onClick={read.retry}>
              {t("ui.error.retry")}
            </Button>
          }
        >
          {t("team.daysOff.loadFailed")}
        </DrawerNote>
      </DrawerSection>
    );
  }
  const days = read.timeOff?.filter(({ userId }) => userId === member.userId);
  return (
    <DrawerSection title={t("team.daysOff")}>
      {days ? (
        <DrawerFields>
          <DaysOffRows view={view} days={days} today={read.today} />
          <DaysOffNote view={view} days={days} name={firstName(member)} />
          {view.removeError ? <DrawerNote role="alert">{view.removeError}</DrawerNote> : null}
          {view.form ? (
            <DaysOffFields view={view} timeZone={read.timeZone} />
          ) : (
            <div>
              <Button size="sm" variant="secondary" icon="plus" onClick={view.onAdd}>
                {t("team.daysOff.add")}
              </Button>
            </div>
          )}
        </DrawerFields>
      ) : (
        <DrawerNote role="status">{t("team.daysOff.loading")}</DrawerNote>
      )}
    </DrawerSection>
  );
}

function LocationSection({ businessId, member, onRefused }: Omit<CareProps, "read" | "drafts">) {
  const view = useLocationSwitch({ businessId, member, onRefused });
  const name = firstName(member);
  return (
    <DrawerSection title={t("team.location")}>
      <DrawerFields>
        <DrawerRow
          icon="map"
          title={t(view.isOn ? "team.location.on" : "team.location.off")}
          line={t("team.location.line", { name })}
          end={
            <Button
              size="sm"
              variant="secondary"
              disabled={view.isBusy}
              aria-label={t(view.isOn ? "team.location.turnOffFor" : "team.location.turnOnFor", {
                name,
              })}
              onClick={view.onPress}
            >
              {t(view.isOn ? "team.location.turnOff" : "team.location.turnOn")}
            </Button>
          }
        />
        {view.error ? <DrawerNote role="alert">{view.error}</DrawerNote> : null}
      </DrawerFields>
    </DrawerSection>
  );
}

function NotesSection(props: Omit<CareProps, "read">) {
  const view = useNotes(props);
  return (
    <DrawerSection>
      <DrawerFields>
        <Textarea
          name="notes"
          label={t("team.notes")}
          hint={t("team.notes.hint")}
          placeholder={t("team.notes.placeholder")}
          maxLength={MAX_MEMBER_NOTES}
          value={view.text}
          error={view.error}
          errorPath="notes"
          onChange={(event) => view.onType(event.target.value)}
        />
        <DrawerNote
          role="status"
          action={
            view.isChanged ? (
              <Button
                size="sm"
                variant="secondary"
                loading={view.isBusy}
                loadingLabel={t("working.saving")}
                onClick={view.onSave}
              >
                {t("team.notes.save")}
              </Button>
            ) : null
          }
        >
          {view.isSaved ? t("team.notes.saved") : null}
        </DrawerNote>
      </DrawerFields>
    </DrawerSection>
  );
}

/** Give it the tech's id as `key`: what is typed belongs to one tech. */
export const TechCare = ({ read, ...props }: CareProps) => (
  <>
    {read ? <DaysOffSection {...props} read={read} /> : null}
    {props.member.takesJobs ? <LocationSection {...props} /> : null}
    <NotesSection {...props} />
  </>
);
