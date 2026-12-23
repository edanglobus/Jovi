// The cards beside the paper (Figma 309:3183): whether it is paid, and what happened to it; beside a
// draft's form (309:2705): who it goes to and its options.
import type { Invoice } from "@jovi/shared";
import { Button, FormNote } from "@jovi/ui/web";
import type { CSSProperties } from "react";
import { t } from "../../../i18n";
import { CustomerCard, SideCard, TaxAndNote, text } from "../../ui";
import type { InvoiceActions } from "../hooks/use-invoice-actions";
import { dayText, historyOf } from "../invoices";

/** null: the customer has none; undefined: not known (loading, or not theirs to see). */
export type Email = string | null | undefined;

const line: CSSProperties = { ...text("callout"), margin: 0 };
const quiet: CSSProperties = { ...line, color: "var(--color-text-secondary)" };

function paymentText({ status, paidAt, paymentMethod }: Invoice, timeZone: string): string {
  if (status !== "paid") return t(`invoices.payment.${status}`);
  const day = paidAt ? dayText(paidAt, timeZone) : "";
  return paymentMethod
    ? t("invoices.paidWith", { day, way: t(`jobs.payment.${paymentMethod}`) })
    : t("invoices.paidOn", { day });
}

/** Who the draft goes to. With no email the owner reads why "Send by email" is off. */
export function SendToCard({ view, email }: { view: InvoiceActions; email: Email }) {
  return (
    <CustomerCard
      title={t("priced.sendTo")}
      customer={view.shown.billTo}
      email={email}
      noEmail={email === null ? t("invoices.noEmail") : null}
    />
  );
}

export function OptionsCard({ view }: { view: InvoiceActions }) {
  return (
    <>
      <SideCard title={t("priced.options")}>
        <TaxAndNote fields={view.form} />
      </SideCard>
      <FormNote>{t("invoices.freezes")}</FormNote>
    </>
  );
}

export function PaymentCard({ view, timeZone }: { view: InvoiceActions; timeZone: string }) {
  const { shown, actions, canAct, onAction } = view;
  return (
    <SideCard title={t("invoices.payment")}>
      <p style={quiet}>{paymentText(shown, timeZone)}</p>
      {actions.includes("undo") ? (
        <div>
          <Button variant="secondary" size="sm" disabled={!canAct} onClick={onAction.undo}>
            {t("invoices.undo")}
          </Button>
        </div>
      ) : null}
    </SideCard>
  );
}

export function HistoryCard({ view, timeZone }: { view: InvoiceActions; timeZone: string }) {
  const { shown, newer, actions, canAct, onSee } = view;
  const { previousVersionId, version } = shown;
  const versions = [
    ...(newer ? [{ id: newer.id, version: newer.version }] : []),
    ...(previousVersionId ? [{ id: previousVersionId, version: version - 1 }] : []),
  ];
  return (
    <>
      <SideCard title={t("invoices.history")}>
        <ul
          style={{
            listStyle: "none",
            margin: 0,
            padding: 0,
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-md)",
          }}
        >
          {historyOf(shown, timeZone).map(({ what, when }) => (
            <li key={what}>
              <p style={line}>{what}</p> <p style={quiet}>{when}</p>
            </li>
          ))}
        </ul>
        {versions.length > 0 ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-sm)" }}>
            {versions.map((one) => (
              <Button
                key={one.id}
                variant="secondary"
                size="sm"
                disabled={!canAct}
                onClick={() => onSee(one.id)}
              >
                {t("invoices.see", { version: one.version })}
              </Button>
            ))}
          </div>
        ) : null}
      </SideCard>
      {shown.status === "draft" ? null : (
        <FormNote>
          {t(actions.includes("revise") ? "invoices.frozenFix" : "invoices.frozen")}
        </FormNote>
      )}
    </>
  );
}
