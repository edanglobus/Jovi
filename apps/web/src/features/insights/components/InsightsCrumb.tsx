import { t } from "../../../i18n";
import { Breadcrumb } from "../../ui";
import { insightsHref } from "../url";

/** "Insights / <page>": back to Insights on the same month. */
export const InsightsCrumb = ({ month = null, here }: { month?: string | null; here: string }) => (
  <Breadcrumb
    above={[{ label: t("insights.title"), href: month ? insightsHref(month) : "/insights" }]}
    here={here}
  />
);
