import { GroupCard, ListRow, useColors } from "@jovi/ui";
import { Switch } from "react-native";
import { t } from "../../../i18n";
import { newLookStore, useNewLookPick } from "../appearance-store";

/** "New look" (B893), only while each person picks for their own phone (ADR 0028). */
export function NewLookCard() {
  const colors = useColors();
  const title = t("appearance.newLook");
  return (
    <GroupCard>
      <ListRow
        title={title}
        line={t("appearance.newLookLine")}
        end={
          <Switch
            accessibilityLabel={title}
            value={useNewLookPick() === "on"}
            onValueChange={(on) => newLookStore.pick(on ? "on" : "off")}
            trackColor={{ true: colors.status.success, false: colors.border.strong }}
          />
        }
      />
    </GroupCard>
  );
}
