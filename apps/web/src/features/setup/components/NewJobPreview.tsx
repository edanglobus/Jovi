// The picture beside setup step 3 (B322): New job on a phone, with the ticked job types.
import { centsOfText, priceLine } from "@jovi/shared";
import { PhoneFrame } from "@jovi/ui/web";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../new-look";
import { usualPrice } from "../../ui";
import { isOffered, type JobTypeRow, type RowText } from "../job-types-steps";

const CHIPS = 3;
/** The new look asks with more of them at once. */
const MORE_CHIPS = 5;

/** "You usually charge $150 to $400", "From $150", or null with no price or a wrong one. */
function chargeText(typed: RowText): string | null {
  if (priceLine(typed)) return null;
  const min = centsOfText(typed.min) ?? null;
  const max = centsOfText(typed.max) ?? null;
  const price = usualPrice({ priceMinCents: min, priceMaxCents: max });
  const isWhole = min !== null && max !== null;
  return price && isWhole ? t("setUpJobTypes.charge", { price }) : price;
}

/** The first ones, with the picked one always among them. */
function chipsOf(
  offered: readonly JobTypeRow[],
  picked: JobTypeRow | undefined,
  count: number,
): JobTypeRow[] {
  const first = offered.slice(0, count);
  if (!picked || first.includes(picked)) return first;
  return [...first.slice(0, count - 1), picked];
}

function Chip({ isPicked = false, children }: { isPicked?: boolean; children: ReactNode }) {
  return (
    <span className="setup-phone-chip" data-picked={isPicked ? "" : undefined}>
      {children}
    </span>
  );
}

/** An answer of the form, as it stands in the app. */
function Card({ title, lines }: { title: string; lines: readonly string[] }) {
  return (
    <div className="setup-phone-card setup-phone-answer">
      <div>
        <strong>{title}</strong>
        {lines.map((line) => (
          <span key={line}>{line}</span>
        ))}
      </div>
      <b>{t("priced.change")}</b>
    </div>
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
  const isNewLook = useIsNewLook();
  const chips = chipsOf(offered, picked, isNewLook ? MORE_CHIPS : CHIPS);
  const charge = picked && chargeText(picked.typed);
  const types = (
    <div className="setup-phone-chips">
      {chips.map((row) => (
        <Chip key={row.key} isPicked={row === picked}>
          {row.typed.name.trim()}
        </Chip>
      ))}
      {offered.length > chips.length ? <Chip>{t("newJob.jobType.more")}</Chip> : null}
    </div>
  );
  if (isNewLook)
    return (
      <PhoneFrame>
        <p className="setup-phone-title">{t("newJob.title")}</p>
        <Card
          title={t("setUpJobTypes.customer")}
          lines={[t("setUpJobTypes.phoneExample"), t("setUpJobTypes.addressExample")]}
        />
        <p className="setup-phone-label">{t("newJob.what")}</p>
        {types}
        <p className="setup-phone-label">{t("newJob.when.ask")}</p>
        <div className="setup-phone-chips">
          <Chip isPicked>{t("newJob.when.now")}</Chip>
          <Chip>{t("setUpJobTypes.todayAt")}</Chip>
        </div>
        <Card title={t("setUpJobTypes.goes")} lines={[t("setUpJobTypes.goesLine")]} />
        {charge ? <p className="setup-phone-charge">{charge}</p> : null}
      </PhoneFrame>
    );
  return (
    <PhoneFrame>
      <p className="setup-phone-title">{t("newJob.title")}</p>
      <p className="setup-phone-label">{t("newJob.phone")}</p>
      <p className="setup-phone-box">{t("setUpJobTypes.phoneExample")}</p>
      <p className="setup-phone-label">{t("newJob.address")}</p>
      <p className="setup-phone-box">{t("setUpJobTypes.addressExample")}</p>
      <p className="setup-phone-label">{t("newJob.jobType")}</p>
      {types}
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
