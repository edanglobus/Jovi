import { FormNote } from "@jovi/ui/web";
import type { CSSProperties } from "react";
import { t } from "../../i18n";
import { SideCard } from "./SideCard";
import { text } from "./styles";

const line: CSSProperties = { ...text("callout"), margin: 0, overflowWrap: "anywhere" };
const quiet: CSSProperties = { ...line, color: "var(--color-text-secondary)" };

/** Who an estimate or an invoice goes to (B334, B562). */
export function CustomerCard({
  title,
  customer,
  email,
  noEmail,
}: {
  title: string;
  /** null: not theirs to see. */
  customer: { name: string | null; address: string | null } | null;
  /** null: the customer has none; undefined: not known. */
  email: string | null | undefined;
  /** Why it can't be emailed, once that is known. */
  noEmail: string | null;
}) {
  return (
    <SideCard title={title}>
      {customer?.name ? <p style={{ ...line, fontWeight: 600 }}>{customer.name}</p> : null}
      {email ? <p style={quiet}>{email}</p> : null}
      {customer ? null : <p style={quiet}>{t("jobs.detail.noAccess")}</p>}
      {customer?.address ? <p style={quiet}>{customer.address}</p> : null}
      {noEmail ? <FormNote>{noEmail}</FormNote> : null}
    </SideCard>
  );
}
