import { t } from "../../../i18n";
import { BackLink as WebBackLink } from "../../ui";
import { insightsHref } from "../url";

/** The way back to Insights, on the same month. */
export const BackLink = ({ month }: { month: string | null }) => (
  <WebBackLink href={month ? insightsHref(month) : "/insights"} label={t("insights.title")} />
);
