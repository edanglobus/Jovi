// Opens New job from Today, only for people who may create jobs (the API checks again).
import { LegacyButton as Button } from "@jovi/ui";
import { router } from "expo-router";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { jobBusinessId } from "../business";

export function NewJobButton() {
  const signedIn = useSignedIn();
  if (!signedIn || jobBusinessId(signedIn.businesses) === null) return null;
  return (
    <Button variant="accent" label={t("newJob.open")} onPress={() => router.push("/new-job")} />
  );
}
