// Resend to (B297, design jobs-resend-pick-techs 223:12143): the tech list in the job's panel with
// checkboxes, Cancel and "Resend to N". Words, order and the button come from resend.ts.
// Spec: agent-os/specs/2026-12-20-2033-resend-pick-techs
import type { JobOpenOffer } from "@jovi/shared";
import { Button } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { Banner, muted, OffReason, text } from "../../ui";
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
        <Button variant="secondary" size="sm" onClick={list.onRetry}>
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

type ResendProps = {
  resend: ResendView;
  openOffers: readonly JobOpenOffer[];
  declinedTechIds: readonly string[];
  userId: string | null;
  now: Date;
};

function rowsOf({ resend, openOffers, declinedTechIds, userId, now }: ResendProps): ResendRow[] {
  const { list, refused } = resend;
  if (list.state !== "ready") return [];
  const { techs, timeZone } = list.free;
  return resendRows({
    techs,
    openOffers,
    callerId: userId,
    timeZone,
    now,
    refused,
    declined: declinedTechIds,
  });
}

/** The panel's body while picking: the tech list in place of the job. */
export function ResendForm(props: ResendProps) {
  const { resend } = props;
  const { failure, listNotice } = resend;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-sm)" }}>
      {listNotice ? <Banner type="error" {...listNotice} /> : null}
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
      <TechList resend={resend} rows={rowsOf(props)} />
    </div>
  );
}

/** Cancel and "Resend to N". */
export function ResendFooter(props: ResendProps) {
  const { resend } = props;
  const button = resendButton(resend.picked.length, resend.sending);
  return (
    <>
      {resend.picked.length === 0 ? <OffReason>{t("jobs.resend.missing")}</OffReason> : null}
      <Button variant="secondary" size="sm" onClick={resend.onCancel}>
        {t("jobs.resend.cancel")}
      </Button>
      <Button
        size="sm"
        onClick={() => resend.onSend(pickedInOrder(rowsOf(props), resend.picked))}
        disabled={button.disabled}
        loading={resend.sending}
        loadingLabel={t("working.sending")}
      >
        {button.label}
      </Button>
    </>
  );
}
