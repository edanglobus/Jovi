// Job types (design 252:9257): each live job type with its price range and tech share; a tap opens its
// sheet, and Add job type an empty one (B582). Words and rules come from ../job-types.ts.
// Specs: agent-os/specs/2026-12-21-0230-job-type-tech-share-phone, 2026-12-26-1635-phone-job-types-edit
import {
  LegacyButton as Button,
  Icon,
  IconButton,
  PressArea,
  radius,
  StateCard,
  space,
  textStyles,
  themed,
  useColors,
} from "@jovi/ui";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { JobTypeSheet } from "../components/JobTypeSheet";
import type { OpenedJobType } from "../hooks/use-job-type-sheet";
import { useJobTypes } from "../hooks/use-job-types";
import type { JobTypeRow, JobTypesView } from "../job-types";

export function JobTypesScreen() {
  const styles = useStyles();
  const router = useRouter();
  const params = useLocalSearchParams<{ businessId?: string }>();
  const businessId = params.businessId ?? "";
  const list = useJobTypes(businessId);
  const { view } = list;
  const [open, setOpen] = useState<OpenedJobType | null>(null);
  // Refused: the sheet's copies go too, set during render so none is drawn.
  if (list.isRefused && open) setOpen(null);
  const close = () => setOpen(null);
  const openRow = ({ jobTypeId, techPercent }: JobTypeRow) => {
    const jobType = list.typeOf(jobTypeId);
    if (jobType) setOpen({ jobType, techPercent });
    // The two lists are not of the same moment.
    else list.retry();
  };
  const isShown = view.kind === "list" || view.kind === "empty";
  const back = () => {
    router.back();
  };

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <IconButton icon="chevron-back" accessibilityLabel={t("common.back")} onPress={back} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>
          {t("businessSettings.jobTypes.title")}
        </Text>
        <Body view={view} onRetry={list.retry} onOpen={openRow} />
        {isShown && list.canEdit ? (
          <Button
            variant="outline"
            label={t("businessSettings.jobType.add")}
            onPress={() => setOpen({ jobType: null, techPercent: null })}
          />
        ) : null}
      </ScrollView>
      {open ? (
        <JobTypeSheet
          key={open.jobType?.id ?? "new"}
          businessId={businessId}
          opened={open}
          list={list}
          onClose={close}
        />
      ) : null}
    </SafeAreaView>
  );
}

function Body({
  view,
  onRetry,
  onOpen,
}: {
  view: JobTypesView;
  onRetry: () => void;
  onOpen: (row: JobTypeRow) => void;
}) {
  const colors = useColors();
  const styles = useStyles();
  if (view.kind === "loading") return <StateCard inline tone="neutral" title={view.title} />;
  if (view.kind === "empty") {
    return <StateCard inline tone="neutral" title={view.title} body={view.body} />;
  }
  if (view.kind === "error" || view.kind === "offline") {
    return (
      <StateCard
        inline
        tone={view.kind === "offline" ? "warning" : "danger"}
        title={view.title}
        body={view.body}
        action={{ label: view.action, onPress: onRetry }}
      />
    );
  }
  return (
    <View style={styles.card}>
      {view.rows.map((row, i) => (
        <PressArea
          key={row.jobTypeId}
          accessibilityRole="button"
          accessibilityLabel={t("businessSettings.jobTypes.open", { name: row.name })}
          onPress={() => onOpen(row)}
          style={[styles.row, i > 0 && styles.line]}
        >
          <View style={styles.rowText}>
            <Text style={styles.name}>{row.name}</Text>
            <Text style={styles.detail}>{row.line}</Text>
          </View>
          <Icon name="chevron-forward" color={colors.legacy.ink} />
        </PressArea>
      ))}
    </View>
  );
}

const useStyles = themed((colors) => ({
  screen: { flex: 1, backgroundColor: colors.legacy.background },
  header: { paddingHorizontal: space.lg, paddingTop: space.md },
  content: { gap: space.xl, padding: space.lg },
  title: { ...textStyles.largeTitle, color: colors.legacy.ink },
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.legacy.separator,
    backgroundColor: colors.legacy.surface,
    overflow: "hidden",
  },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.lg },
  rowText: { flex: 1, gap: space.xs },
  line: { borderTopWidth: 1, borderTopColor: colors.legacy.separator },
  name: { ...textStyles.body, color: colors.legacy.ink },
  detail: { ...textStyles.callout, color: colors.legacy.inkMuted },
}));
