// The round calendar button at the end of the Jobs title (design/v4/calendar-customers/phone-jobs.png), for
// someone who sees every job of a business. Display only: the API decides.
import { tokens } from "@jovi/shared";
import { IconButton, themed } from "@jovi/ui";
import { View } from "react-native";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { useSignedIn } from "../../auth";
import { canOpenCalendar } from "../calendar";

export function CalendarButton({ onOpen }: { onOpen: () => void }) {
  const styles = useStyles();
  const signedIn = useSignedIn();
  const isNewLook = useIsNewLook();
  if (!signedIn || !canOpenCalendar(signedIn.businesses)) return null;
  return (
    <View style={isNewLook ? undefined : styles.round}>
      <IconButton
        look={isNewLook ? "round" : "bare"}
        size={44}
        icon="calendar"
        accessibilityLabel={t("calendar.open")}
        onPress={onOpen}
      />
    </View>
  );
}

const useStyles = themed((colors) => ({
  round: {
    borderRadius: tokens.radius.full,
    borderWidth: 1,
    borderColor: colors.border.strong,
    backgroundColor: colors.bg.surface,
  },
}));
