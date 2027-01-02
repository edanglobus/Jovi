// "Where did they find you?" as one row of a card: while closing a job, and on a closed one in the look before (B1050).
import { tokens } from "@jovi/shared";
import { ListRow, RowButton } from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { type JobSource, sourceButton, sourceText } from "../hooks/use-job-source";
import { SourceChoices } from "./SourceChoices";

export function SourceRow({
  source,
  empty,
  hasIcon = false,
  disabled = false,
}: {
  source: JobSource;
  /** What it says with no source. */
  empty: string;
  hasIcon?: boolean;
  disabled?: boolean;
}) {
  const { label, spoken, icon } = sourceButton(source);
  const isOpen = source.isOpen && !disabled;
  return (
    <View>
      <ListRow
        {...(hasIcon && { icon: "search" as const })}
        title={t("newJob.source")}
        line={sourceText(source.value, empty)}
        end={
          <RowButton icon={icon} aria-label={spoken} disabled={disabled} onPress={source.onToggle}>
            {label}
          </RowButton>
        }
      />
      {isOpen || source.hasFailed ? (
        <View style={styles.under}>
          <SourceChoices source={{ ...source, isOpen }} onCard />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  under: { paddingHorizontal: tokens.space[4], paddingBottom: tokens.space[4] },
});
