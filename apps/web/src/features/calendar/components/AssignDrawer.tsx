import type { CalendarJob, FreeTech, FreeTechsJob } from "@jovi/shared";
import { Button, Drawer } from "@jovi/ui/web";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { Banner, muted, Pill, statusColor, text } from "../../ui";
import {
  customerLine,
  type DrawerKind,
  drawerNote,
  headerLine,
  mainButton,
  rangeText,
  techRow,
  whenLine,
} from "../assign";

/** The tech list: loading, failed (with Try again), or the API's rows in its order. */
export type TechList =
  | { state: "loading" }
  | { state: "error"; onRetry: () => void }
  | { state: "ready"; techs: FreeTech[] };

export interface AssignDrawerProps {
  job: CalendarJob;
  kind: DrawerKind;
  timeZone: string;
  now: Date;
  /** Calendar jobs, to name a clash. */
  jobs: readonly CalendarJob[];
  /** Name of the tech who holds the job (move drawer). */
  holder: string | null;
  /** The free techs answer's header (B228); null while it loads or after it fails. */
  header: FreeTechsJob | null;
  list: TechList;
  picked: string | null;
  /** "Couldn't assign the job" banner; Try again only after a network failure. */
  failure: { reason: string; onRetry?: () => void } | null;
  /** The assign or move was sent and has not answered. */
  sending: boolean;
  onPick: (techId: string) => void;
  onSend: () => void;
  onClose: () => void;
  /** Where the focus goes on closing: the button that opened it. */
  returnTo: () => HTMLElement | null;
}

const line = { margin: 0 };

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div style={{ display: "flex", gap: "var(--space-lg)" }}>
      <dt style={{ ...text("subhead"), ...muted, minInlineSize: 64 }}>{name}</dt>
      <dd style={{ ...text("subhead"), margin: 0, color: "var(--color-ink)" }}>{children}</dd>
    </div>
  );
}

function TechButton({
  tech,
  picked,
  view,
  onPick,
}: {
  tech: FreeTech;
  picked: boolean;
  view: { timeZone: string; jobs: readonly CalendarJob[] };
  onPick: (techId: string) => void;
}) {
  const row = techRow(tech, view);
  return (
    <button
      type="button"
      data-tech={tech.id}
      aria-pressed={picked}
      disabled={!row.pickable}
      onClick={() => onPick(tech.id)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: "var(--space-md)",
        inlineSize: "100%",
        padding: "var(--space-md) var(--space-lg)",
        borderRadius: "var(--radius-md)",
        border: picked ? "2px solid var(--color-accent)" : "1px solid var(--color-separator)",
        background: picked ? "var(--color-accent-soft)" : "var(--color-surface)",
        color: "var(--color-ink)",
        textAlign: "start",
        cursor: row.pickable ? "pointer" : "default",
      }}
    >
      <span
        aria-hidden="true"
        style={{
          ...text("caption"),
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          inlineSize: 28,
          blockSize: 28,
          borderRadius: "var(--radius-full)",
          background: "var(--color-accent-soft)",
          color: "var(--color-accent)",
        }}
      >
        {row.name.slice(0, 1).toUpperCase()}
      </span>{" "}
      <span style={{ flex: 1, display: "flex", flexDirection: "column" }}>
        <span style={text("headline")}>{row.name}</span>{" "}
        <span style={{ ...text("subhead"), ...muted }}>{row.detail}</span>
      </span>{" "}
      <Pill label={row.pill} tone={row.tone} />
    </button>
  );
}

function List({
  list,
  picked,
  view,
  onPick,
}: Pick<AssignDrawerProps, "list" | "picked" | "onPick"> & {
  view: { timeZone: string; jobs: readonly CalendarJob[] };
}) {
  if (list.state === "loading") {
    return (
      <p role="status" style={{ ...text("subhead"), ...muted, ...line }}>
        {t("calendar.assign.loadingTechs")}
      </p>
    );
  }
  if (list.state === "error") {
    return (
      <div style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
        <p style={{ ...text("subhead"), ...muted, ...line, flex: 1 }}>
          {t("calendar.assign.techsError")}
        </p>
        <Button variant="secondary" size="sm" onClick={() => list.onRetry()}>
          {t("calendar.assign.tryAgain")}
        </Button>
      </div>
    );
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-sm)" }}>
      {list.techs.map((tech) => (
        <TechButton
          key={tech.id}
          tech={tech}
          picked={tech.id === picked}
          view={view}
          onPick={onPick}
        />
      ))}
    </div>
  );
}

/**
 * Assign tech / Move to another tech (design 188:9350, 188:9768) in the shared side panel (B470), beside
 * the page so that the calendar's preview is seen: the job, the techs, one action.
 */
export function AssignDrawer(props: AssignDrawerProps) {
  const { job, kind, timeZone, now, holder, list, failure, sending, onSend, onClose } = props;
  const view = { timeZone, jobs: props.jobs };
  const pickedTech =
    list.state === "ready" ? list.techs.find((tech) => tech.id === props.picked) : undefined;
  const button = mainButton(kind, pickedTech?.name ?? null);
  const note = drawerNote({ kind, status: job.status, holder, picked: pickedTech?.name ?? null });
  const customer = customerLine(props.header);
  return (
    <Drawer
      open
      modal={false}
      subject={job.id}
      title={job.jobType.name}
      closeLabel={t("ui.close")}
      returnTo={props.returnTo}
      eyebrow={
        <span
          data-status={job.status}
          style={{ ...text("caption"), color: statusColor(job.status) }}
        >
          {headerLine({ status: job.status, job: props.header, holder })}
        </span>
      }
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose}>
            {t("calendar.assign.cancel")}
          </Button>
          <Button
            size="sm"
            onClick={onSend}
            disabled={button.disabled}
            loading={sending}
            loadingLabel={t("working.sending")}
          >
            {button.label}
          </Button>
        </>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-lg)" }}>
        {failure ? (
          <Banner
            type="error"
            title={t("calendar.assign.failed")}
            body={failure.reason}
            action={
              failure.onRetry
                ? { label: t("calendar.assign.tryAgain"), onPress: failure.onRetry }
                : undefined
            }
          />
        ) : null}
        <dl
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-sm)",
            margin: 0,
            padding: "var(--space-lg)",
            borderRadius: "var(--radius-md)",
            background: "var(--color-soft)",
          }}
        >
          <Fact name={t("calendar.assign.when")}>{whenLine(job, now, timeZone)}</Fact>
          {job.address ? <Fact name={t("calendar.assign.where")}>{job.address}</Fact> : null}
          {customer ? <Fact name={t("calendar.assign.customer")}>{customer}</Fact> : null}
        </dl>
        <section style={{ display: "flex", flexDirection: "column", gap: "var(--space-sm)" }}>
          <h3 style={{ ...text("headline"), ...line, color: "var(--color-ink)" }}>
            {t(kind === "assign" ? "calendar.assign.assignTitle" : "calendar.assign.moveTitle")}
          </h3>
          <p style={{ ...text("caption"), ...muted, ...line }}>
            {t("calendar.assign.timesFor", { range: rangeText(job.start, job.minutes, timeZone) })}
          </p>
          <List list={list} picked={props.picked} view={view} onPick={props.onPick} />
          {note ? <p style={{ ...text("caption"), ...muted, ...line }}>{note}</p> : null}
        </section>
      </div>
    </Drawer>
  );
}
