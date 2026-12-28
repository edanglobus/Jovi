// History (B71): a card per year, its months newest first. A month opens Month detail.
import { tokens } from "@jovi/shared";
import { FormNote, GroupCard, ListRow } from "@jovi/ui";
import { useRouter } from "expo-router";
import { ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { BackPage } from "../../shell";
import { monthRoute } from "../archive";
import { HistoryNote, NothingHere } from "../components/HistoryNote";
import { historyBusiness } from "../history";
import { useHistoryMonths } from "../hooks/use-history-months";

export function HistoryScreen() {
  const signedIn = useSignedIn();
  const businessId = signedIn ? historyBusiness(signedIn.businesses) : null;
  if (!businessId || !signedIn) return null;
  const canChangeDay = signedIn.businesses[businessId]?.includes("business.manage") ?? false;
  return <History businessId={businessId} canChangeDay={canChangeDay} />;
}

function History({ businessId, canChangeDay }: { businessId: string; canChangeDay: boolean }) {
  const router = useRouter();
  const { state, sections, settleUp, retry } = useHistoryMonths(businessId, canChangeDay);
  const { bottom } = useSafeAreaInsets();
  return (
    <BackPage
      title={t("archive.title")}
      {...(state === "ready" && { subtitle: t("archive.subtitle") })}
      parent={{ label: t("tabs.money"), href: "/money" }}
    >
      <ScrollView
        contentContainerStyle={{ gap: tokens.space[4], paddingBottom: bottom + tokens.space[6] }}
      >
        {state === "empty" ? (
          <NothingHere title="archive.empty" body="archive.emptyBody" />
        ) : state === "ready" ? (
          sections.map(({ year, line, months }) => (
            <GroupCard key={year} title={year} line={line}>
              {months.map((row) => (
                <ListRow
                  key={row.month}
                  title={row.title}
                  line={row.line}
                  amount={row.amount}
                  onPress={() => router.push(monthRoute(row.month))}
                />
              ))}
            </GroupCard>
          ))
        ) : (
          <HistoryNote
            state={state}
            loading="archive.loading"
            failed="archive.failed"
            onRetry={retry}
          />
        )}
        {settleUp ? <FormNote>{settleUp}</FormNote> : null}
      </ScrollView>
    </BackPage>
  );
}
