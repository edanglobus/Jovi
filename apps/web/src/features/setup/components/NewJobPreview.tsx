// The picture beside setup step 3 (B322): New job on a phone, with the ticked job types.
import { centsOfText } from "@jovi/shared";
import { PhoneFrame } from "@jovi/ui/web";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { priceLine, priceRangeText, priceText } from "../../ui";
import { isOffered, type JobTypeRow, type RowText } from "../job-types-steps";

const CHIPS = 3;

/** "You usually charge $150 to $400", or null with no price or a wrong one. */
function chargeText(typed: RowText): string | null {
  if (priceLine(typed)) return null;
  const min = centsOfText(typed.min) ?? null;
  const max = centsOfText(typed.max) ?? null;
  if (min === null && max === null) return null;
  if (max === null) return t("setUpJobTypes.chargeFrom", { price: priceText(min) });
  if (min === null) return t("setUpJobTypes.chargeUpTo", { price: priceText(max) });
  const price = min === max ? priceText(min) : priceRangeText(min, max);
  return t("setUpJobTypes.charge", { price });
}

/** The first ones, with the picked one always among them. */
function chipsOf(offered: readonly JobTypeRow[], picked: JobTypeRow | undefined): JobTypeRow[] {
  const first = offered.slice(0, CHIPS);
  if (!picked || first.includes(picked)) return first;
  return [...first.slice(0, CHIPS - 1), picked];
}

function Chip({ isPicked = false, children }: { isPicked?: boolean; children: ReactNode }) {
  return (
    <span className="setup-phone-chip" data-picked={isPicked ? "" : undefined}>
      {children}
    </span>
  );
}

export function NewJobPreview({
  rows,
  touchedKey,
}: {
  rows: readonly JobTypeRow[];
  touchedKey: string | null;
}) {
  const offered = rows.filter(isOffered);
  const picked = offered.find((row) => row.key === touchedKey) ?? offered[0];
  const chips = chipsOf(offered, picked);
  const charge = picked && chargeText(picked.typed);
  return (
    <PhoneFrame>
      <p className="setup-phone-title">{t("newJob.title")}</p>
      <p className="setup-phone-label">{t("newJob.phone")}</p>
      <p className="setup-phone-box">{t("setUpJobTypes.phoneExample")}</p>
      <p className="setup-phone-label">{t("newJob.address")}</p>
      <p className="setup-phone-box">{t("setUpJobTypes.addressExample")}</p>
      <p className="setup-phone-label">{t("newJob.jobType")}</p>
      <div className="setup-phone-chips">
        {chips.map((row) => (
          <Chip key={row.key} isPicked={row === picked}>
            {row.typed.name.trim()}
          </Chip>
        ))}
        {offered.length > chips.length ? <Chip>{t("newJob.jobType.more")}</Chip> : null}
      </div>
      {charge ? <p className="setup-phone-charge">{charge}</p> : null}
      <p className="setup-phone-label">{t("newJob.when")}</p>
      <div className="setup-phone-chips">
        <Chip isPicked>{t("newJob.when.now")}</Chip>
        <Chip>{t("newJob.when.today")}</Chip>
        <Chip>{t("newJob.when.scheduled")}</Chip>
      </div>
    </PhoneFrame>
  );
}
