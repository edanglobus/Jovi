// The round calendar button at the end of the Jobs title (design/v4/calendar-customers/phone-jobs.png), for
// someone who sees every job of a business. Display only: the API decides.
import { tokens } from "@jovi/shared";
import { IconButton } from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { canOpenCalendar } from "../calendar";

export function CalendarButton({ onOpen }: { onOpen: () => void }) {
  const signedIn = useSignedIn();
  if (!signedIn || !canOpenCalendar(signedIn.businesses)) return null;
  return (
    <View style={styles.round}>
      <IconButton
        look="bare"
        size={44}
        icon="calendar"
        accessibilityLabel={t("calendar.open")}
        onPress={onOpen}
      />
    </View>
  );
}

const { bg, border } = tokens.color.semantic;

const styles = StyleSheet.create({
  round: {
    borderRadius: tokens.radius.full,
    borderWidth: 1,
    borderColor: border.strong,
    backgroundColor: bg.surface,
  },
});
