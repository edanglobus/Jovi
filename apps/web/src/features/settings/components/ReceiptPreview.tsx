// "How it looks to a customer" (B474): the top of a receipt with an example job. Only for the eye:
// every word that matters is in the rows, so screen readers skip it.
import { businessClock, DEFAULT_LOCALE, formatDay } from "@jovi/shared";
import { t } from "../../../i18n";
import type { BusinessLogoState } from "../hooks/use-business-logo";
import { exampleTotal } from "../tech-share";
import { LogoTile } from "./LogoTile";

export function ReceiptPreview({
  name,
  phone,
  logo,
  timeZone,
}: {
  name: string;
  phone: string;
  logo: BusinessLogoState;
  timeZone: string;
}) {
  const today = formatDay(businessClock(new Date(), timeZone).day, DEFAULT_LOCALE);
  const lines = [
    [t("settings.preview.job"), t("settings.preview.jobExample")],
    [t("settings.preview.date"), today],
    [t("settings.preview.tech"), t("settings.preview.techExample")],
  ] as const;
  return (
    <aside aria-hidden="true" className="settings-preview">
      <p>{t("settings.preview.title")}</p>
      <div className="settings-receipt">
        <div className="settings-receipt-head">
          {/* Initials only when there is no logo for sure. */}
          {logo.state === "ready" ? <LogoTile url={logo.logo?.url} name={name} /> : null}
          <div>
            <strong>{name}</strong>
            <span>{phone}</span>
          </div>
        </div>
        <div className="settings-receipt-lines">
          {lines.map(([label, value]) => (
            <div key={label}>
              <span>{label}</span>
              <span>{value}</span>
            </div>
          ))}
        </div>
        <div className="settings-receipt-total">
          <span>{t("settings.preview.total")}</span>
          <span data-money="">{exampleTotal()}</span>
        </div>
      </div>
    </aside>
  );
}
