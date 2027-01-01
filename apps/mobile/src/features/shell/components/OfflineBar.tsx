// The offline bar under every tab title (F15): "You're offline" and how many updates wait. Words in
// ../offline-bar.ts.
import { tokens } from "@jovi/shared";
import { Icon, space, themed, useColors } from "@jovi/ui";
import { Text, View } from "react-native";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { useOffline } from "../../auth";
import { useWaitingCount } from "../hooks/use-waiting";
import { offlineBar } from "../offline-bar";
import { AlertRow } from "./AlertRow";

export function OfflineBar() {
  const isNewLook = useIsNewLook();
  const bar = offlineBar({ offline: useOffline(), waiting: useWaitingCount() });
  if (!bar) return null;
  if (isNewLook) return <ThinLine count={bar.title === null ? bar.count : null} />;
  const { title, body, count } = bar;
  if (title === null) return <AlertRow icon="clock" title={count ?? ""} />;
  return <AlertRow icon="wifi-off" title={title} line={[body, count].filter(Boolean).join("\n")} />;
}

/** One thin line, the same on every tab (B958). `count`: back online, and some are still on their way. */
function ThinLine({ count }: { count: string | null }) {
  const styles = useStyles();
  const { fg } = useColors();
  return (
    <View role="alert" style={styles.line}>
      <View aria-hidden>
        <Icon name="clock" size={16} color={fg.icon} />
      </View>
      <Text style={styles.words}>
        {count ?? (
          <>
            <Text style={styles.strong}>{t("offline.line")}</Text> {t("offline.lineMore")}
          </>
        )}
      </Text>
    </View>
  );
}

const useStyles = themed((colors) => ({
  line: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: space.xs,
  },
  words: { flex: 1, ...tokens.text.bodySmall, color: colors.text.secondary },
  strong: { fontWeight: "600", color: colors.text.primary },
}));
