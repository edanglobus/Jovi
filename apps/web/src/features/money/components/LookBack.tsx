import { ButtonLink, GroupCard, ListRow } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { AppLink } from "../../ui";

function Open({ href, title }: { href: string; title: string }) {
  const label = t("money.lookBack.open");
  return (
    <ButtonLink
      href={href}
      variant="tertiary"
      size="sm"
      aria-label={t("money.lookBack.openName", { title })}
      render={<AppLink href={href}>{label}</AppLink>}
    >
      {label}
    </ButtonLink>
  );
}

/** The way from Money to This month and History in Insights; History then stays under Money. */
export function LookBack() {
  const month = t("money.lookBack.month");
  const history = t("money.lookBack.history");
  return (
    <GroupCard title={t("money.lookBack.title")}>
      <ListRow
        title={month}
        line={t("money.lookBack.monthLine")}
        end={<Open href="/insights" title={month} />}
      />
      <ListRow
        title={history}
        line={t("money.lookBack.historyLine")}
        end={<Open href="/insights/history?from=money" title={history} />}
      />
    </GroupCard>
  );
}
