// The facts of an open job, where and who to call last, and one press that copies all of it (B902, B903).
import { type FactRow, FactRows, RowButton } from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { useContactFacts } from "../hooks/use-contact-facts";

type Props = { rows: readonly FactRow[] } & Parameters<typeof useContactFacts>[0];

export function FactsToCopy({ rows, ...who }: Props) {
  const { rows: contact, copyAll } = useContactFacts(who);
  return (
    <>
      <FactRows rows={[...rows, ...contact]} />
      {copyAll ? (
        <View style={styles.all}>
          <RowButton
            icon={copyAll.isDone ? "check" : "copy"}
            aria-label={t("copy.allSpoken")}
            onPress={copyAll.onPress}
          >
            {copyAll.label}
          </RowButton>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({ all: { alignItems: "center" } });
