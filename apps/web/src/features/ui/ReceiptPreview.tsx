// A customer's receipt with an example job (B474), in Settings and setup (B322). Only for the eye: put
// it in an `aria-hidden` box.
import { businessClock, DEFAULT_LOCALE, EXAMPLE_JOB, formatDay } from "@jovi/shared";
import { t } from "../../i18n";
import { priceText } from "./job-type";
import { LogoTile } from "./LogoTile";

export function ReceiptPreview({
  name,
  phone,
  logoUrl,
  timeZone,
  job = t("receipt.jobExample"),
  isWhole = false,
}: {
  name: string;
  phone: string;
  /** null: no logo, so initials. undefined: not known, so neither. */
  logoUrl: string | null | undefined;
  timeZone: string;
  job?: string;
  /** Bigger, with the thanks, how it was paid and whom to call. */
  isWhole?: boolean;
}) {
  const today = formatDay(businessClock(new Date(), timeZone).day, DEFAULT_LOCALE);
  const lines = [
    [t("receipt.job"), job],
    [t("receipt.date"), today],
    [t("receipt.tech"), t("receipt.techExample")],
    ...(isWhole ? [[t("receipt.paidWith"), t("receipt.paidWithExample")]] : []),
  ];
  // The customer's page is always light, so its picture is too (B672).
  return (
    <div className="receipt" data-look="light" data-whole={isWhole || undefined}>
      <div className="receipt-head">
        {logoUrl === undefined ? null : <LogoTile url={logoUrl ?? undefined} name={name} />}
        <div>
          <strong>{name}</strong>
          <span>{phone}</span>
        </div>
      </div>
      {isWhole ? (
        <div className="receipt-thanks">
          <strong>{t("receipt.thanks")}</strong>
          <span>{t("receipt.thanksNote")}</span>
        </div>
      ) : null}
      <div className="receipt-lines">
        {lines.map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <span>{value}</span>
          </div>
        ))}
      </div>
      <div className="receipt-total">
        <span>{t("receipt.total")}</span>
        <span data-money="">{priceText(EXAMPLE_JOB.amount)}</span>
      </div>
      {isWhole && phone ? (
        <p className="receipt-questions">{t("receipt.questions", { name, phone })}</p>
      ) : null}
    </div>
  );
}
