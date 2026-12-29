// The round bell at the end of Today's title, with how many notices are new (B823).
import { tokens } from "@jovi/shared";
import { CountBadge, IconButton, themed } from "@jovi/ui";
import { useRouter } from "expo-router";
import { View } from "react-native";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { useSignedIn } from "../../auth";
import { useUnread } from "../hooks/use-unread";

export function NotificationsBell() {
  return useSignedIn() ? <Bell /> : null;
}

function Bell() {
  const styles = useStyles();
  const router = useRouter();
  const unread = useUnread();
  const isNewLook = useIsNewLook();
  return (
    <View style={isNewLook ? undefined : styles.round}>
      <IconButton
        look={isNewLook ? "round" : "bare"}
        size={44}
        icon="bell"
        accessibilityLabel={
          unread > 0 ? t("notifications.bell", { count: unread }) : t("notifications.title")
        }
        onPress={() => router.push("/notifications")}
      />
      {unread > 0 ? (
        <View style={styles.count}>
          <CountBadge count={unread} />
        </View>
      ) : null}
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
  // On the ring's corner; a press on it is a press on the bell.
  count: {
    position: "absolute",
    top: -tokens.space[1],
    end: -tokens.space[1],
    pointerEvents: "none",
  },
}));
