import { Button, DateStepper, Segmented } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { usePhoneWindow } from "../../ui";
import type { CalendarView } from "../calendar";

/** The day or week between its arrows, Today, and the Day / Week switch. */
export function Toolbar({
  view,
  title,
  isInHeader = false,
  isByWeek = view === "week",
  onBack,
  onAhead,
  onToday,
  onView,
}: {
  view: CalendarView;
  title: string;
  /** The new look: a part of the page's top (B952). */
  isInHeader?: boolean;
  /** The arrows move seven days. */
  isByWeek?: boolean;
  onBack: () => void;
  onAhead: () => void;
  /** Null: already there. */
  onToday: (() => void) | null;
  onView: (view: CalendarView) => void;
}) {
  const isPhone = usePhoneWindow();
  const today = (
    <Button
      variant="secondary"
      // Not `disabled`: a press takes it there, and the focus stays on it.
      aria-disabled={onToday === null}
      onClick={onToday ?? undefined}
    >
      {t("calendar.today")}
    </Button>
  );
  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: "var(--space-md)",
        marginBlockEnd: isInHeader ? 0 : "var(--space-xl)",
      }}
    >
      <DateStepper
        title={title}
        back={{
          label: t(isByWeek ? "calendar.previousWeek" : "calendar.previousDay"),
          onPress: onBack,
        }}
        forward={{
          label: t(isByWeek ? "calendar.nextWeek" : "calendar.nextDay"),
          onPress: onAhead,
        }}
      />
      {isPhone ? null : today}
      <div style={{ marginInlineStart: "auto" }}>
        <Segmented
          label={t("calendar.switch")}
          options={[
            { value: "day", label: t("calendar.view.day") },
            { value: "week", label: t("calendar.view.week") },
          ]}
          value={view}
          onValueChange={onView}
        />
      </div>
      {/* On a line of its own, only when it does something: the switch stays where it is. */}
      {isPhone && onToday ? today : null}
    </div>
  );
}
