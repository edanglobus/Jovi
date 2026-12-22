// Choose a tech in the job drawer (B255, design calendar-week-and-assign: Assign tech drawer,
// Tech busy, Assign error). The jobs feature's own copy of the calendar's look: nothing comes
// from features/calendar while B228 changes it.
import { t } from "../../../i18n";
import { Banner, Button, buttonStyle, Dialog, Icon, muted, offStyle, Pill, text } from "../../ui";
import { busyButtons, busyText, mainButton, type TechRow, techRows } from "../assign";
import type { ChooseTechView } from "../hooks/use-choose-tech";

const line = { margin: 0 };

function TechButton({
  row,
  picked,
  onPick,
}: {
  row: TechRow;
  picked: boolean;
  onPick: (techId: string) => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={picked}
      disabled={!row.pickable}
      onClick={() => onPick(row.id)}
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
      <span style={{ flex: 1, display: "flex", flexDirection: "column" }}>
        <span style={text("headline")}>{row.name}</span>{" "}
        <span style={{ ...text("subhead"), ...muted }}>{row.detail}</span>
      </span>{" "}
      <Pill label={row.pill} tone={row.tone} />
    </button>
  );
}

/** The drawer body while choosing: the error banner, then the techs, free first. */
export function ChooseTechBody({ choose }: { choose: ChooseTechView }) {
  const { list, failure } = choose;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-sm)" }}>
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
      <h3 style={{ ...text("headline"), ...line, color: "var(--color-ink)" }}>
        {t("calendar.assign.assignTitle")}
      </h3>
      {list.state === "loading" ? (
        <p role="status" style={{ ...text("subhead"), ...muted, ...line }}>
          {t("calendar.assign.loadingTechs")}
        </p>
      ) : list.state === "error" ? (
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
          <p style={{ ...text("subhead"), ...muted, ...line, flex: 1 }}>
            {t("calendar.assign.techsError")}
          </p>
          <Button variant="ghost" onPress={list.onRetry}>
            {t("calendar.assign.tryAgain")}
          </Button>
        </div>
      ) : (
        techRows(list.free.techs, list.free.timeZone).map((row) => (
          <TechButton
            key={row.id}
            row={row}
            picked={row.id === choose.picked?.id}
            onPick={choose.onPick}
          />
        ))
      )}
    </div>
  );
}

/** The drawer footer while choosing: Back to the job, then "Pick a tech" / "Assign to Dani". */
export function ChooseTechFooter({ choose }: { choose: ChooseTechView }) {
  const button = mainButton(choose.picked?.name ?? null);
  return (
    <>
      <Button variant="ghost" onPress={choose.onBack}>
        {t("jobs.assign.back")}
      </Button>
      <Button onPress={() => choose.onAssign(false)} disabled={button.disabled || choose.sending}>
        {button.label}
      </Button>
    </>
  );
}

/** Tech busy (design 188:9559): pick another tech first, or assign anyway. */
export function TechBusyCheck({ choose }: { choose: ChooseTechView }) {
  const { picked, list } = choose;
  if (!choose.busy || !picked || list.state !== "ready") return null;
  const words = busyText(picked, list.free);
  const buttons = busyButtons();
  return (
    <Dialog title={words.title} onClose={choose.onPickAnother} icon={<Icon name="warning" />}>
      <p style={{ ...text("body"), ...muted, margin: 0 }}>{words.body}</p>
      <Button onPress={choose.onPickAnother}>{buttons.main}</Button>
      <button
        type="button"
        onClick={() => choose.onAssign(true)}
        disabled={choose.sending}
        style={{
          ...buttonStyle("ghost"),
          border: "none",
          background: "transparent",
          color: "var(--color-accent)",
          ...(choose.sending && offStyle),
        }}
      >
        {buttons.anyway}
      </button>
    </Dialog>
  );
}
