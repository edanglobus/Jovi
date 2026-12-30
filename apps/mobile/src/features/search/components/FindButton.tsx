// The round search at the top of Today (B934), beside the bell: it opens Find.
import type { BusinessActions } from "@jovi/shared";
import { IconButton } from "@jovi/ui";
import { useRouter } from "expo-router";
import { t } from "../../../i18n";
import { canFind } from "../find-look";

export function FindButton({ businesses }: { businesses: BusinessActions }) {
  const router = useRouter();
  if (!canFind(businesses)) return null;
  return (
    <IconButton
      look="round"
      size={44}
      icon="search"
      accessibilityLabel={t("find.title")}
      onPress={() => router.push("/find")}
    />
  );
}
