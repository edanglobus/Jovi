// Today and Jobs (B822) for a person in no business: how to get into one.
import { Button, EmptyRow, GroupCard } from "@jovi/ui";
import { useRouter } from "expo-router";
import { t } from "../../../i18n";

export function JoinTeamCard() {
  const router = useRouter();
  return (
    <GroupCard title={t("team.paste.title")}>
      <EmptyRow icon="user" title={t("team.none.title")} body={t("team.none.body")}>
        <Button variant="secondary" onPress={() => router.push("/join?paste=1")}>
          {t("team.none.paste")}
        </Button>
      </EmptyRow>
    </GroupCard>
  );
}
