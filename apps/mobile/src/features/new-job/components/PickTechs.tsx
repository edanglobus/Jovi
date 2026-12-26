// The Pick techs step (design owner-companion-new-job, Pick technicians / Selection, and
// states-new-job, Pick technicians). Distance and "Off today" are left out: getFreeTechs has neither.
import { LegacyButton as Button, radius, space, textStyles, themed } from "@jovi/ui";
import { Pressable, ScrollView, Text, View } from "react-native";
import { type TextKey, t } from "../../../i18n";
import { type PickRow, type PickStepView, pickButton } from "../pick-techs";

const stateBody: Record<"error" | "offline" | "empty", TextKey> = {
  error: "newJob.pick.errorBody",
  offline: "newJob.pick.offlineBody",
  empty: "newJob.pick.emptyBody",
};

export function PickTechs(props: {
  view: PickStepView;
  ticked: readonly string[];
  message: string | null;
  sending: boolean;
  onTick: (row: PickRow) => void;
  onSend: () => void;
  onReload: () => void;
  onClose: () => void;
}) {
  const styles = useStyles();
  const { view } = props;
  const button = pickButton(props.ticked);
  return (
    <View style={styles.fill}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>
          {t("newJob.pick.title")}
        </Text>
        <Button
          variant="tinted"
          size="small"
          label={t("newJob.pick.close")}
          onPress={props.onClose}
        />
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={styles.muted}>{t("newJob.pick.intro")}</Text>
        {view.kind === "loading" ? (
          <Text style={styles.muted}>{t("newJob.pick.loading")}</Text>
        ) : null}
        {view.kind === "error" || view.kind === "offline" || view.kind === "empty" ? (
          <View style={[styles.state, view.kind === "error" && styles.stateError]}>
            <Text style={styles.stateTitle}>{view.title}</Text>
            <Text style={styles.muted}>{t(stateBody[view.kind])}</Text>
          </View>
        ) : null}
        {view.kind === "list" ? (
          <View style={styles.card}>
            {view.rows.map((row) => {
              const on = props.ticked.includes(row.id);
              const off = row.unavailable === true;
              return (
                <Pressable
                  key={row.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on, disabled: off }}
                  disabled={off}
                  onPress={off ? undefined : () => props.onTick(row)}
                  style={[styles.row, on && styles.ticked, off && styles.unavailable]}
                >
                  <View style={styles.avatar}>
                    <Text style={styles.initial}>{row.name.slice(0, 1).toUpperCase()}</Text>
                  </View>
                  <View style={styles.fill}>
                    <Text style={styles.name}>{row.name}</Text>
                    <Text style={styles.muted}>{row.detail}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </ScrollView>
      <View style={styles.footer}>
        {props.message ? (
          <Text accessibilityLiveRegion="polite" style={styles.banner}>
            {props.message}
          </Text>
        ) : null}
        {view.kind === "error" || view.kind === "offline" ? (
          <Button variant="accent" label={view.action} onPress={props.onReload} />
        ) : view.kind === "empty" ? (
          <Button variant="accent" label={t("newJob.assign.done")} onPress={props.onClose} />
        ) : (
          <Button
            variant="accent"
            label={button.label}
            disabled={button.disabled || view.kind !== "list"}
            loading={props.sending}
            onPress={props.onSend}
          />
        )}
      </View>
    </View>
  );
}

const useStyles = themed((colors) => ({
  fill: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: space.xl,
    paddingVertical: space.md,
    backgroundColor: colors.legacy.surface,
  },
  title: { ...textStyles.title1, color: colors.legacy.ink },
  body: { padding: space.xl, gap: space.lg },
  muted: { ...textStyles.footnote, color: colors.legacy.inkMuted },
  state: {
    gap: space.sm,
    padding: space.xl,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.legacy.separator,
    backgroundColor: colors.legacy.surface,
  },
  stateError: { backgroundColor: colors.legacy.dangerSoft },
  stateTitle: { ...textStyles.headline, color: colors.legacy.ink },
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.legacy.separator,
    backgroundColor: colors.legacy.surface,
    overflow: "hidden",
  },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.lg },
  ticked: { backgroundColor: colors.legacy.accentSoft },
  // Same faded look as a disabled @jovi/ui Button.
  unavailable: { opacity: 0.45 },
  avatar: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.full,
    backgroundColor: colors.legacy.accentSoft,
  },
  initial: { ...textStyles.headline, color: colors.legacy.accent },
  name: { ...textStyles.headline, color: colors.legacy.ink },
  footer: {
    gap: space.sm,
    padding: space.xl,
    backgroundColor: colors.legacy.surface,
    borderTopWidth: 1,
    borderTopColor: colors.legacy.separator,
  },
  banner: { ...textStyles.footnote, color: colors.legacy.danger, textAlign: "center" },
}));
