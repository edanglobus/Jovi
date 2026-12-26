// Customers who come back (B465, design/v4/insights/phone-returning-customers.png). ../customers-back.ts says
// what shows; this draws it.
import { router } from "expo-router";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { CustomersBackCards } from "../components/CustomersBackCards";
import { OwnPayPage, WaitingWords } from "../components/OwnPayPage";
import { useCustomersPage } from "../hooks/use-customers-back";
import { type InsightsAccess, insightsAccess, monthOrNull } from "../insights";
import { InsightsScreen } from "./InsightsScreen";

/** `month`: yyyy-mm; none, or no month: the running one. */
export function ReturningCustomersScreen({ month }: { month: string | undefined }) {
  const signedIn = useSignedIn();
  if (!signedIn) return null;
  const { userId, businesses } = signedIn;
  const access = insightsAccess(businesses);
  // Another person, business or month starts again.
  return (
    <Customers
      key={`${userId}/${access?.businessId}/${month}`}
      {...{ userId, access, month: monthOrNull(month) }}
    />
  );
}

interface CustomersProps {
  userId: string;
  access: InsightsAccess | null;
  month: string | null;
}

function Customers(props: CustomersProps) {
  const { page, isReading, isReadingList, readAgain } = useCustomersPage(props);
  const { month, body } = page;
  if (body.kind === "first") return <InsightsScreen />;
  return (
    <OwnPayPage
      title={t("insights.comeBack")}
      subtitle={month}
      back={{ label: t("insights.title"), onPress: () => router.dismissTo("/insights") }}
    >
      {body.kind === "customers" ? (
        <CustomersBackCards body={body} isReadingList={isReadingList} onReadAgain={readAgain} />
      ) : (
        <WaitingWords body={body} isReading={isReading} onReadAgain={readAgain} />
      )}
    </OwnPayPage>
  );
}
