// `/insights/techs/<id>`: one tech's month in this business (B460, design v4 web-one-tech). Read only.
import { callUrl } from "@jovi/shared";
import { ButtonLink, TextLink } from "@jovi/ui/web";
import { useParams } from "@tanstack/react-router";
import { personName, t } from "../../../i18n";
import { AppLink, EmptyState, PageHeader } from "../../ui";
import { ExportButton } from "../components/ExportButton";
import { MonthCards } from "../components/MonthCards";
import { MonthPicker } from "../components/MonthPicker";
import { OwnerStates } from "../components/OwnerStates";
import { TechBalanceCard, TechCards } from "../components/TechCards";
import { type OwnerPage, useOwnerInsights } from "../hooks/use-owner-insights";
import { type TechFacts, useTechFacts } from "../hooks/use-tech-facts";
import { insightsHref } from "../insights";
import { techLine } from "../owner";

/** The way back, on the same month. */
function BackLink({ month }: { month: string | null }) {
  const href = month ? insightsHref(month) : "/insights";
  const label = t("insights.title");
  return (
    <TextLink href={href} icon="chevron-back" render={<AppLink href={href}>{label}</AppLink>}>
      {label}
    </TextLink>
  );
}

function Header({ page, facts }: { page: OwnerPage; facts: TechFacts }) {
  const { insights, state, month } = page;
  // The name comes with the numbers: until then the page is only "Tech".
  const name = insights?.tech ? personName(insights.tech.name) : null;
  const line = insights && techLine(insights, facts.businessName);
  return (
    <PageHeader
      eyebrow={<BackLink month={month.shown} />}
      title={name ?? t("insights.tech")}
      {...(name !== null && { avatar: name })}
      {...(line && { subtitle: line })}
      actions={
        state === "no_access" || page.isTechMissing ? undefined : (
          <>
            <MonthPicker month={month} />
            {name !== null && facts.phone ? (
              <ButtonLink href={callUrl(facts.phone)} variant="secondary" icon="phone">
                {t("insights.call")}
              </ButtonLink>
            ) : null}
            {page.showExport ? (
              <ExportButton
                short
                on={page.canExport}
                exporting={page.exporting}
                building={page.building}
                onPress={page.onExport}
              />
            ) : null}
          </>
        )
      }
    />
  );
}

export function TechPage() {
  const { techId = "" } = useParams({ strict: false }) as { techId?: string };
  const page = useOwnerInsights(techId);
  const { businesses, businessId } = page;
  const facts = useTechFacts(businesses, businessId, techId);
  const header = <Header page={page} facts={facts} />;
  if (page.isTechMissing) {
    return (
      <>
        {header}
        <EmptyState
          icon="user"
          title={t("insights.techNotFound")}
          body={t("insights.techNotFoundBody")}
        />
      </>
    );
  }
  const { balanceCents } = facts;
  return (
    <OwnerStates
      page={page}
      header={header}
      whenEmpty={(insights) =>
        businessId ? (
          <TechBalanceCard
            insights={insights}
            businessId={businessId}
            balanceCents={balanceCents}
          />
        ) : null
      }
    >
      {(insights) => (
        <>
          <MonthCards insights={insights} />
          {businessId ? (
            <TechCards insights={insights} businessId={businessId} balanceCents={balanceCents} />
          ) : null}
        </>
      )}
    </OwnerStates>
  );
}
