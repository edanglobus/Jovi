// A customer to call again (B465, design/v4/insights/phone-call-again.png), on both pages.
import { Button, FormNote, ListRow, space } from "@jovi/ui";
import { useState } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import type { CallRow as Customer } from "../customers-back";

export function CallRow({ customer: { name, line, call } }: { customer: Customer }) {
  const [failed, setFailed] = useState(false);
  const onCall = () => {
    setFailed(false);
    Linking.openURL(call.href).catch(() => setFailed(true));
  };
  return (
    <View>
      <ListRow
        title={name}
        line={line}
        avatar={name}
        end={
          <Button
            variant="secondary"
            size="md"
            icon="phone"
            aria-label={call.name}
            onPress={onCall}
          >
            {t("insights.call")}
          </Button>
        }
      />
      {failed ? (
        <View style={styles.note}>
          <FormNote tone="error">{t("search.callFailed")}</FormNote>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  note: { paddingHorizontal: space.lg, paddingBottom: space.md },
});
