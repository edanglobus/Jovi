// Who a tech's job is for (B436, design/v4/tech-accounts/phone-add-job-pick.png): a card per business, the
// picked one with Change, or the only one by name.
import { Button, colors, FormNote, GroupCard, ListRow, space, textStyles } from "@jovi/ui";
import { type ReactNode, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import type { OwnJobForm } from "../hooks/use-own-job";
import { businessesLine } from "../own-job";

type Fields = Pick<OwnJobForm, "business" | "businesses" | "pickBusiness">;

export function ForBusiness({ form }: { form: Fields }) {
  const { business, businesses, pickBusiness } = form;
  const { list = [], state, readAgain } = businesses;
  const [isChanging, setChanging] = useState(false);
  const line = businessesLine(list, state);
  if (line) {
    return (
      <Part label={t("addJob.whoFor")}>
        <FormNote tone={state === "loading" || state === "ready" ? "neutral" : "error"}>
          {t(line)}
        </FormNote>
        <Button variant="secondary" size="sm" style={styles.start} onPress={readAgain}>
          {t("newJob.retry")}
        </Button>
      </Part>
    );
  }
  if (business && list.length === 1) {
    return (
      <Part label={t("addJob.isFor")}>
        <GroupCard>
          <ListRow title={business.name} avatar={business.name} />
        </GroupCard>
      </Part>
    );
  }
  if (business && !isChanging) {
    return (
      <Part label={t("addJob.whoFor")}>
        <GroupCard>
          <ListRow
            title={business.name}
            avatar={business.name}
            end={
              <Button variant="tertiary" size="sm" onPress={() => setChanging(true)}>
                {t("addJob.change")}
              </Button>
            }
          />
        </GroupCard>
      </Part>
    );
  }
  return (
    <Part label={t("addJob.whoFor")} isChoice>
      {list.map((one) => (
        <GroupCard key={one.id}>
          <ListRow
            title={one.name}
            avatar={one.name}
            picked={one.id === business?.id}
            onPress={() => {
              pickBusiness(one);
              setChanging(false);
            }}
          />
        </GroupCard>
      ))}
    </Part>
  );
}

/** The label over it, as over a field. */
function Part({
  label,
  isChoice = false,
  children,
}: {
  label: string;
  isChoice?: boolean;
  children: ReactNode;
}) {
  return (
    <View style={styles.part} {...(isChoice && { role: "radiogroup", "aria-label": label })}>
      <Text style={styles.label}>{label}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  part: { gap: space.sm },
  label: { ...textStyles.subhead, color: colors.inkMuted },
  start: { alignSelf: "flex-start" },
});
