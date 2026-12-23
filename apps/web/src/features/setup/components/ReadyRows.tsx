// What was set up (B472, design v4/onboarding/web-setup-ready), each with the place in Settings that
// changes it.
import {
  DEFAULT_LOCALE,
  DEFAULT_SETTLE_UP_WEEKDAY,
  type JobType,
  type TradePackKey,
  tradePacks,
  weekdayName,
} from "@jovi/shared";
import { TextLink } from "@jovi/ui/web";
import { useId } from "react";
import { t } from "../../../i18n";
import { AppLink } from "../../ui";
import type { SetupAnswers } from "../hooks/use-setup-ready";

function Row({ title, value, href }: { title: string; value: string; href?: string | false }) {
  const id = useId();
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset can't be laid out as a grid row with its legend
    <div role="group" aria-labelledby={`${id}-title`} className="setup-answer">
      <span id={`${id}-title`}>{title}</span> <strong>{value}</strong>{" "}
      {href ? (
        // Read as "Edit Tech share": the word alone is the same on every row.
        <TextLink
          id={`${id}-edit`}
          aria-labelledby={`${id}-edit ${id}-title`}
          href={href}
          render={<AppLink href={href}>{t("setUpReady.edit")}</AppLink>}
        >
          {t("setUpReady.edit")}
        </TextLink>
      ) : null}
    </div>
  );
}

function jobTypesText(jobTypes: readonly JobType[]): string {
  const priced = jobTypes.filter((one) => (one.priceMinCents ?? one.priceMaxCents) !== null).length;
  const count = jobTypes.length;
  return priced === 0 ? String(count) : t("setUpReady.withPrices", { count, priced });
}

function settleUpText(weekday: number): string {
  const day = weekdayName(weekday, DEFAULT_LOCALE);
  return weekday === DEFAULT_SETTLE_UP_WEEKDAY ? t("setUpReady.suggested", { day }) : day;
}

export function ReadyRows({
  answers: { business, jobTypes, percent, invited },
  trade,
  canEdit,
}: {
  answers: SetupAnswers;
  /** null: only the visit that picked it knows, so no row rather than a guess. */
  trade: TradePackKey | null;
  /** Settings shows this business. */
  canEdit: boolean;
}) {
  return (
    <div className="setup-answers">
      {trade ? <Row title={t("setUpReady.trade")} value={tradePacks[trade].name} /> : null}
      <Row
        title={t("setUpReady.name")}
        value={business.name}
        href={canEdit && "/settings?edit=name"}
      />
      <Row
        title={t("setUpReady.jobTypes")}
        value={jobTypesText(jobTypes)}
        href={canEdit && "/settings/job-types"}
      />
      {percent === null ? null : (
        <Row
          title={t("setUpReady.share")}
          value={t("setUpReady.shareValue", { percent })}
          href={canEdit && "/settings?edit=share"}
        />
      )}
      <Row
        title={t("setUpReady.settleUp")}
        value={settleUpText(business.settleUp.weekday)}
        href={canEdit && "/settings?edit=settleUp"}
      />
      {invited.length > 0 ? (
        <Row title={t("setUpReady.invited")} value={invited.join(", ")} />
      ) : null}
    </div>
  );
}
