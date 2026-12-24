import { TextLink } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { AppLink } from "../../ui";
import { insightsHref } from "../insights";

/** The way back to Insights, on the same month. */
export function BackLink({ month }: { month: string | null }) {
  const href = month ? insightsHref(month) : "/insights";
  const label = t("insights.title");
  return (
    <TextLink href={href} icon="chevron-back" render={<AppLink href={href}>{label}</AppLink>}>
      {label}
    </TextLink>
  );
}
