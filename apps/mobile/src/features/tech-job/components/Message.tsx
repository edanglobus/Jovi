// A full-screen message with a way back to Today (no header on these screens).
import { Button, Card } from "@jovi/ui";
import { router } from "expo-router";
import { t } from "../../../i18n";
import { FullPage } from "./FullPage";
import { CardUnder, CardWords } from "./TodayCard";

export function Message({ title, body }: { title: string; body?: string }) {
  return (
    <FullPage at="middle">
      <Card>
        <CardWords isHeading title={title} line={body} />
        <CardUnder>
          <Button variant="secondary" onPress={() => router.replace("/today")}>
            {t("techJob.backToToday")}
          </Button>
        </CardUnder>
      </Card>
    </FullPage>
  );
}
