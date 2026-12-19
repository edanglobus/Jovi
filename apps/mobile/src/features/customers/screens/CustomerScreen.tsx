// Customer card (design Customer detail / Default): name, phone · last address, "Total spent"
// with the job count, the customer's jobs newest first, and "New job for Tom" pinned at the bottom
// (B84). Owes and duplicates are out of scope (shape.md).
import { Button, colors, IconButton, radius, space, textStyles, typography } from "@jovi/ui";
import { useRouter } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { newJobRoute } from "../../new-job";
import { CardJobRow } from "../components/CardJobRow";
import { StateView } from "../components/StateView";
import { cardSubtitle, cardTotals, newJobButtonLabel, showNewJobButton } from "../customers";
import { useCustomer } from "../hooks/use-customer";

export function CustomerScreen({
  businessId,
  customerId,
}: {
  businessId: string;
  customerId: string;
}) {
  const router = useRouter();
  const { customer, jobs, state, timeZone, retry } = useCustomer(businessId, customerId);
  const totals = jobs ? cardTotals(jobs, businessId) : null;
  const canCreateJob = showNewJobButton(useSignedIn()?.businesses ?? {}, businessId);

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <IconButton
          icon="chevron-back"
          accessibilityLabel={t("customers.back")}
          onPress={() => router.back()}
        />
      </View>
      {state === "ready" && customer && jobs && totals ? (
        <>
          <ScrollView contentContainerStyle={styles.content}>
            <View style={styles.who}>
              <Text accessibilityRole="header" style={styles.title}>
                {customer.name ?? t("customers.noName")}
              </Text>
              <Text style={styles.muted}>{cardSubtitle(customer.phone, customer.lastAddress)}</Text>
            </View>
            <View style={styles.totals} accessible>
              <Text style={styles.muted}>{totals.label}</Text>
              <Text style={styles.money}>{totals.spent}</Text>
              <Text style={styles.jobs}>{totals.jobs}</Text>
            </View>
            {jobs.items.length > 0 ? (
              <View style={styles.list}>
                {jobs.items.map((job, index) => (
                  <View key={job.id} style={index > 0 && styles.divider}>
                    <CardJobRow job={job} timeZone={timeZone} />
                  </View>
                ))}
              </View>
            ) : (
              <Text style={styles.muted}>{t("customers.noJobs")}</Text>
            )}
          </ScrollView>
          {canCreateJob ? (
            <View style={styles.footer}>
              <Button
                variant="accent"
                label={newJobButtonLabel(customer.name)}
                onPress={() => router.push(newJobRoute(businessId, customer))}
              />
            </View>
          ) : null}
        </>
      ) : (
        <View style={styles.content}>
          <StateView state={state === "ready" ? "failed" : state} onRetry={retry} />
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: space.lg, paddingTop: space.md },
  content: { gap: space.xl, padding: space.lg },
  who: { gap: space.sm },
  title: { ...textStyles.largeTitle, color: colors.ink },
  muted: { ...textStyles.callout, color: colors.inkMuted },
  totals: {
    alignSelf: "flex-start",
    minWidth: "50%",
    gap: space.xs,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.separator,
    backgroundColor: colors.surface,
  },
  money: { ...textStyles.numberL, fontFamily: typography.monoFamily, color: colors.ink },
  jobs: { ...textStyles.subhead, color: colors.success },
  list: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.separator,
    backgroundColor: colors.surface,
  },
  divider: { borderTopWidth: 1, borderTopColor: colors.separator },
  footer: { paddingHorizontal: space.lg, paddingBottom: space.md },
});
