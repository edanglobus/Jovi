// Resend to (B297, design jobs-resend-pick-techs 223:12143): the job drawer's tech list with
// checkboxes, Cancel and "Resend to N". Words, order and the button come from resend.ts.
// Spec: agent-os/specs/2026-12-20-2033-resend-pick-techs
import type { JobOpenOffer } from "@jovi/shared";
import { t } from "../../../i18n";
import { Banner, Button, Drawer, muted, text, useNow } from "../../ui";
import type { ResendView } from "../hooks/use-resend";
import { pickedInOrder, type ResendRow, resendButton, resendRows } from "../resend";

const line = { margin: 0 };

function TechCheck({
  row,
  picked,
  onPick,
}: {
  row: ResendRow;
  picked: boolean;
  onPick: (techId: string) => void;
}) {
  return (
    <label
      style={{
        display: "flex",
        alignItems: "center",
        gap: "var(--space-md)",
        padding: "var(--space-md) var(--space-lg)",
        borderRadius: "var(--radius-md)",
        border: picked ? "2px solid var(--color-accent)" : "1px solid var(--color-separator)",
        background: picked ? "var(--color-accent-soft)" : "var(--color-surface)",
        color: "var(--color-ink)",
        cursor: row.pickable ? "pointer" : "default",
      }}
    >
      <input
        type="checkbox"
        checked={picked}
        disabled={!row.pickable}
        onChange={() => onPick(row.id)}
      />
      <span style={{ flex: 1, display: "flex", flexDirection: "column" }}>
        <span style={text("headline")}>{row.name}</span>{" "}
        <span style={{ ...text("subhead"), ...muted }}>{row.detail}</span>
      </span>
    </label>
  );
}

function TechList({ resend, rows }: { resend: ResendView; rows: ResendRow[] }) {
  const { list } = resend;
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
        <Button variant="ghost" onPress={list.onRetry}>
          {t("calendar.assign.tryAgain")}
        </Button>
      </div>
    );
  }
  return rows.map((row) => (
    <TechCheck
      key={row.id}
      row={row}
      picked={resend.picked.includes(row.id)}
      onPick={resend.onPick}
    />
  ));
}

/** The job drawer while picking: the list in place of the job, Cancel and "Resend to N". */
export function ResendDrawer({
  title,
  resend,
  openOffers,
  declinedTechIds,
  userId,
  onClose,
}: {
  title: string;
  resend: ResendView;
  openOffers: readonly JobOpenOffer[];
  declinedTechIds: readonly string[];
  userId: string | null;
  onClose: () => void;
}) {
  const now = useNow();
  const { list, failure } = resend;
  const rows =
    list.state === "ready"
      ? resendRows({
          techs: list.free.techs,
          openOffers,
          callerId: userId,
          timeZone: list.free.timeZone,
          now,
          refused: resend.refused,
          declined: declinedTechIds,
        })
      : [];
  const button = resendButton(resend.picked.length, resend.sending);
  const footer = (
    <>
      <Button variant="ghost" onPress={resend.onCancel}>
        {t("jobs.resend.cancel")}
      </Button>
      <Button
        onPress={() => resend.onSend(pickedInOrder(rows, resend.picked))}
        disabled={button.disabled}
      >
        {button.label}
      </Button>
    </>
  );
  return (
    <Drawer open title={title} onClose={onClose} footer={footer}>
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-sm)" }}>
        {failure ? (
          <Banner
            type="error"
            title={failure.message}
            body=""
            action={{ label: t("calendar.assign.tryAgain"), onPress: failure.onRetry }}
          />
        ) : null}
        <div>
          <h3 style={{ ...text("headline"), ...line, color: "var(--color-ink)" }}>
            {t("jobs.resend.title")}
          </h3>
          <p style={{ ...text("subhead"), ...muted, ...line }}>{t("jobs.resend.sub")}</p>
        </div>
        <TechList resend={resend} rows={rows} />
      </div>
    </Drawer>
  );
}
