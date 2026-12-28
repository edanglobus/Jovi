// A customer's receipt with an example job (B474), in Settings and setup (B322): the same parts, in the
// same order, as the real page (apps/api, receipt.page.ts). Only for the eye: put
// it in an `aria-hidden` box.
import { businessClock, DEFAULT_LOCALE, EXAMPLE_JOB, formatDay, priceText } from "@jovi/shared";
import { t } from "../../i18n";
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
  /** Bigger, for a page with room. */
  isWhole?: boolean;
}) {
  const { day } = businessClock(new Date(), timeZone);
  const amount = priceText(EXAMPLE_JOB.amount);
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
      <div className="receipt-sum">
        <span>{t("receipt.number")}</span>
        <strong data-money="">{amount}</strong>
        <span className="receipt-paid">
          {t("receipt.paid", { day: formatDay(day, DEFAULT_LOCALE) })}
        </span>
      </div>
      <div className="receipt-line">
        <span>
          {job}
          <small>{t("receipt.customer")}</small>
        </span>
        <span data-money="">{amount}</span>
      </div>
      <div className="receipt-line receipt-total">
        <span>{t("receipt.total")}</span>
        <span data-money="">{amount}</span>
      </div>
      <p className="receipt-note">{t("receipt.method")}</p>
      <p className="receipt-note">{t("receipt.tech")}</p>
    </div>
  );
}
