// The card "Customers who come back" on Insights (B465, design v4 web-insights).
import { ButtonLink, ChartCard, PersonList } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { AppLink } from "../../ui";
import type { useComeBackCard } from "../hooks/use-returning-customers";
import { comeBackCard } from "../returning-customers";
import { asTall, CardLoading } from "./CardsRow";
import { PartError } from "./PartError";

export function ComeBackCard({
  view,
  returning,
  callAgain,
  isEarlier,
  onRetry,
}: ReturnType<typeof useComeBackCard> & { isEarlier: boolean }) {
  if (view === "error") return <PartError title={t("insights.comeBackError")} onRetry={onRetry} />;
  if (!returning) return <CardLoading />;
  const { head, line, rows, href } = comeBackCard(returning, callAgain, isEarlier, new Date());
  const see = t("insights.seeComeBack");
  return (
    <div style={asTall}>
      <ChartCard {...head} line={line}>
        {rows.length > 0 ? <PersonList rows={rows} /> : null}
        <div>
          <ButtonLink
            href={href}
            variant="secondary"
            size="sm"
            render={<AppLink href={href}>{see}</AppLink>}
          >
            {see}
          </ButtonLink>
        </div>
      </ChartCard>
    </div>
  );
}
