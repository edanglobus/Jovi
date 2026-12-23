// The invoice as the customer has it (Figma 309:3183): from, bill to, lines, totals and the note.
import type { Invoice } from "@jovi/shared";
import { Card, LineItems } from "@jovi/ui/web";
import type { CSSProperties } from "react";
import { t } from "../../../i18n";
import { phoneText, text } from "../../ui";
import { addressText, dayText, moneyText, totalsText } from "../invoices";

const line: CSSProperties = { ...text("callout"), margin: 0 };
const quiet: CSSProperties = { ...line, color: "var(--color-text-secondary)" };
const strong: CSSProperties = { ...line, fontWeight: 600 };

export function InvoicePaper({ invoice, timeZone }: { invoice: Invoice; timeZone: string }) {
  const { from, number, sentAt, createdAt, note } = invoice;
  const phone = phoneText(from.phone);
  const closing = [note, phone && t("invoices.questions", { phone })].filter(Boolean);
  return (
    <Card style={{ padding: "clamp(20px, 4vw, 40px)" }}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          gap: "var(--space-lg)",
        }}
      >
        <div style={{ flex: "1 1 200px", minInlineSize: 0 }}>
          <p style={{ ...text("headline"), margin: 0 }}>{from.name}</p>
          {from.address ? <p style={quiet}>{addressText(from.address)}</p> : null}
          {phone ? <p style={quiet}>{phone}</p> : null}
        </div>
        <div style={{ textAlign: "end" }}>
          <p style={{ ...quiet, textTransform: "uppercase" }}>{t("invoices.card")}</p>
          <p style={strong}>{t("invoices.number", { number })}</p>
          <p style={quiet}>{dayText(sentAt ?? createdAt, timeZone)}</p>
        </div>
      </div>
      <BillTo billTo={invoice.billTo} />
      <LineItems
        plain
        label={t("invoices.items")}
        labels={{
          item: t("invoices.item"),
          quantity: t("invoices.quantity"),
          price: t("invoices.price"),
          total: t("invoices.total"),
        }}
        rows={invoice.lines.map((one, at) => ({
          id: String(at),
          item: one.text,
          quantity: String(one.quantity),
          price: moneyText(one.unitCents),
          total: moneyText(one.totalCents),
        }))}
        totals={totalsText(invoice)}
      />
      {closing.length > 0 ? (
        <p style={{ ...quiet, marginBlockStart: "var(--space-lg)", whiteSpace: "pre-wrap" }}>
          {closing.join(" ")}
        </p>
      ) : null}
    </Card>
  );
}

function BillTo({ billTo }: Pick<Invoice, "billTo">) {
  return (
    <div style={{ marginBlock: "var(--space-xxl)" }}>
      <p style={quiet}>{t("invoices.billTo")}</p>
      {billTo ? null : <p style={line}>{t("invoices.erased")}</p>}
      {billTo?.name ? <p style={strong}>{billTo.name}</p> : null}
      {billTo?.address ? <p style={quiet}>{billTo.address}</p> : null}
    </div>
  );
}
