// Today for a person in no business: the way to make their own (B473).
import { Button, EmptyRow, GroupCard } from "@jovi/ui";
import { useRouter } from "expo-router";
import { t } from "../../../i18n";

export function StartBusinessCard() {
  const router = useRouter();
  // `navigate`: a double press opens one page, as a second could make a second business.
  return (
    <GroupCard>
      <EmptyRow icon="briefcase" title={t("setUp.start.title")} body={t("setUp.start.body")}>
        <Button onPress={() => router.navigate("/set-up")}>{t("setUp.start.go")}</Button>
      </EmptyRow>
    </GroupCard>
  );
}
