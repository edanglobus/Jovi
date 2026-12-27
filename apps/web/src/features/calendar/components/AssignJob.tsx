// The Assign drawer for one job, outside the calendar page (B346, Today's Assign). It reads the
// calendar of the job's own day for what the drawer needs.
import type { Calendar, CalendarJob } from "@jovi/shared";
import { Button, Drawer } from "@jovi/ui/web";
import { useEffect, useState } from "react";
import { t } from "../../../i18n";
import { muted, text } from "../../ui";
import { drawerKind } from "../assign";
import { type AssignStart, type OnSent, useAssign } from "../hooks/use-assign";
import { useCalendar } from "../hooks/use-calendar";
import { AssignDrawer } from "./AssignDrawer";
import { TechBusyDialog } from "./TechBusyDialog";

export interface AssignJobProps {
  jobId: string;
  /** The job itself, when the page has it: it was just given to a tech (`onSent`). */
  job?: CalendarJob | undefined;
  /** The business day the job is on (`yyyy-mm-dd`). */
  day: string;
  /** The job type's name, for the title while its day loads or can't be read. */
  title: string;
  now: Date;
  onClose: () => void;
  /** An assign went through, or failed because something changed: read the page again. */
  onChanged: () => void;
  /** An assign that failed after this closed: for the page's `LateAssigns`. */
  onLate: AssignStart["onLate"];
  onSent: OnSent;
  /** Where the focus goes on closing: the button that opened it. */
  returnTo: () => HTMLElement | null;
}

export function AssignJob({ jobId, job: known, day, title, ...open }: AssignJobProps) {
  const { calendar, state, wasRefused, retry } = useCalendar("day", day);
  // Kept once found: a tech may take the job, or its time may move, while the drawer is open.
  const [job, setJob] = useState<CalendarJob | null>(known ?? null);
  const found = calendar?.jobs.find((one) => one.id === jobId && drawerKind(one.status) !== null);
  if (!job && found) setJob(found);
  // The kept job has the customer's name and address, so a refused day closes the drawer.
  const isLost = job !== null && wasRefused;
  const { onClose } = open;
  useEffect(() => {
    if (isLost) onClose();
  }, [isLost, onClose]);
  if (isLost) return null;
  if (job) {
    return <OpenJob job={job} calendar={calendar} {...open} />;
  }
  return (
    <Drawer
      open
      modal={false}
      subject={jobId}
      title={title}
      closeLabel={t("ui.close")}
      returnTo={open.returnTo}
      onOpenChange={(next) => {
        if (!next) open.onClose();
      }}
    >
      {state === "loading" ? (
        <p role="status" style={{ ...text("subhead"), ...muted, margin: 0 }}>
          {t("ui.loading")}
        </p>
      ) : (
        <div role="alert" style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
          <p style={{ ...text("subhead"), ...muted, margin: 0, flex: 1 }}>
            {t("calendar.assign.cantOpen")}
          </p>
          <Button variant="secondary" size="sm" onClick={() => retry()}>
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
  onLate,
  onSent,
  returnTo,
}: Pick<AssignJobProps, "now" | "onClose" | "onChanged" | "onLate" | "onSent" | "returnTo"> & {
  job: CalendarJob;
  calendar: Calendar | undefined;
}) {
  const { drawer, busy } = useAssign(calendar, now, onSent, { job, onClose, onChanged, onLate });
  return (
    <>
      {drawer ? <AssignDrawer {...drawer} returnTo={returnTo} /> : null}
      {busy ? <TechBusyDialog {...busy} /> : null}
    </>
  );
}
