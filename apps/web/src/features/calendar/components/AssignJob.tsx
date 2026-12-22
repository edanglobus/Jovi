// The Assign drawer for one job, outside the calendar page (B346, Today's Assign). It reads the
// calendar of the job's own day for what the drawer needs.
import type { Calendar, CalendarJob } from "@jovi/shared";
import { useState } from "react";
import { t } from "../../../i18n";
import { Button, Drawer, muted, text } from "../../ui";
import { drawerKind } from "../assign";
import { useAssign } from "../hooks/use-assign";
import { useCalendar } from "../hooks/use-calendar";
import { AssignDrawer } from "./AssignDrawer";
import { TechBusyDialog } from "./TechBusyDialog";

export interface AssignJobProps {
  jobId: string;
  /** The business day the job is on (`yyyy-mm-dd`). */
  day: string;
  /** The job type's name, for the title while its day loads or can't be read. */
  title: string;
  now: Date;
  onClose: () => void;
  /** An assign went through, or failed because something changed: read the page again. */
  onChanged: () => void;
}

export function AssignJob({ jobId, day, title, now, onClose, onChanged }: AssignJobProps) {
  const { calendar, state, retry } = useCalendar("day", day);
  // Kept once found: a tech may take the job, or its time may move, while the drawer is open.
  const [job, setJob] = useState<CalendarJob | null>(null);
  const found = calendar?.jobs.find((one) => one.id === jobId && drawerKind(one.status) !== null);
  if (!job && found) setJob(found);
  if (job) {
    return (
      <OpenJob job={job} calendar={calendar} now={now} onClose={onClose} onChanged={onChanged} />
    );
  }
  return (
    <Drawer open title={title} onClose={onClose}>
      {state === "loading" ? (
        <p role="status" style={{ ...text("subhead"), ...muted, margin: 0 }}>
          {t("ui.loading")}
        </p>
      ) : (
        <div role="alert" style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
          <p style={{ ...text("subhead"), ...muted, margin: 0, flex: 1 }}>
            {t("calendar.assign.cantOpen")}
          </p>
          <Button variant="ghost" onPress={retry}>
            {t("calendar.assign.tryAgain")}
          </Button>
        </div>
      )}
    </Drawer>
  );
}

function OpenJob({
  job,
  calendar,
  now,
  onClose,
  onChanged,
}: Pick<AssignJobProps, "now" | "onClose" | "onChanged"> & {
  job: CalendarJob;
  calendar: Calendar | undefined;
}) {
  const { drawer, busy } = useAssign(calendar, now, { job, onClose, onChanged });
  return (
    <>
      {drawer ? <AssignDrawer {...drawer} /> : null}
      {busy ? <TechBusyDialog {...busy} /> : null}
    </>
  );
}
