// "While you wait" on a tech's Today (B352, design/v4/empty-states/phone-tech-today.png): one switch
// per business for new job offers. It waits for the API's answer.
import { tokens } from "@jovi/shared";
import { FormNote, GroupCard, useColors } from "@jovi/ui";
import { StyleSheet, Switch, View } from "react-native";
import { t } from "../../../i18n";
import { CheckRow } from "../../shell";
import { useTakingJobs, useTakingSwitch } from "../hooks/use-taking-jobs";
import type { TakingRow } from "../taking-jobs";

export function TakingJobs(props: { hasOffer: boolean; hasNextJob: boolean }) {
  const rows = useTakingJobs(props);
  if (rows.length === 0) return null;
  return (
    <GroupCard title={t("techToday.wait")}>
      {rows.map((row) => (
        <Row key={row.businessId} row={row} />
      ))}
    </GroupCard>
  );
}

function Row({ row: { businessId, title, on } }: { row: TakingRow }) {
  const colors = useColors();
  const { sending, failed, press } = useTakingSwitch(businessId);
  return (
    <View>
      <CheckRow
        on={on}
        title={title}
        line={t(on ? "techToday.turnOff" : "techToday.turnOn")}
        end={
          <Switch
            accessibilityLabel={title}
            value={on}
            disabled={sending}
            onValueChange={press}
            trackColor={{
              true: colors.status.success,
              false: colors.border.strong,
            }}
          />
        }
      />
      {failed ? (
        <View style={styles.failed}>
          <FormNote tone="error">{failed}</FormNote>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  failed: { paddingHorizontal: tokens.space[4], paddingBottom: tokens.space[3] },
});
