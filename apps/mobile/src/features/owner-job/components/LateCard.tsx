// A tech who is late, on the owner's open job (B957, design/v4/servlex-look, picture 25): what is wrong and the two
// things to do about it, together. The text opens written in the phone's own app; the person sends it.
import {
  type BusinessActions,
  firstNameOf,
  type JobDetail,
  runningLateText,
  smsUrl,
  tokens,
} from "@jovi/shared";
import { Button, themed } from "@jovi/ui";
import { useRouter } from "expo-router";
import { Text, View } from "react-native";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { useBusinessName } from "../../shell";
import { changeTechRoute } from "../../who-takes-it";
import { lateOf } from "../job-tabs";
import type { OwnerJobContext } from "../owner-job";

export function LateCard({
  job,
  ctx,
  businesses,
  onOpen,
}: {
  job: JobDetail;
  ctx: OwnerJobContext;
  businesses: BusinessActions;
  /** Opens a link in the phone's own app. */
  onOpen: (url: string) => void;
}) {
  const styles = useStyles();
  const router = useRouter();
  const userId = useSignedIn()?.userId ?? "";
  const businessName = useBusinessName(userId, job.businessId);
  const late = lateOf(job, ctx, userId);
  if (!late) return null;
  const { name = null, phone } = job.customer ?? {};
  const change = changeTechRoute(job, job.businessId, businesses);
  const message = runningLateText({
    customerName: name,
    businessName,
    techName: job.techName,
    isOnTheWay: late.isOnTheWay,
  });
  const customer = firstNameOf(name);
  return (
    <View style={styles.card}>
      <View accessible style={styles.words}>
        <Text style={styles.title}>{late.title}</Text>
        <Text style={styles.line}>{late.line}</Text>
      </View>
      {phone || change ? (
        <View style={styles.buttons}>
          {phone ? (
            <View style={styles.button}>
              <Button size="md" variant="soft" onPress={() => onOpen(smsUrl(phone, message))}>
                {customer
                  ? t("jobPage.late.tell", { name: customer })
                  : t("jobPage.late.tellCustomer")}
              </Button>
            </View>
          ) : null}
          {change ? (
            <View style={styles.button}>
              <Button size="md" variant="soft" onPress={() => router.push(change)}>
                {t("whoTakesIt.changeTitle")}
              </Button>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const useStyles = themed((colors) => ({
  card: {
    gap: tokens.space[3],
    padding: tokens.space[4],
    borderRadius: tokens.radius.sheet,
    borderWidth: 1,
    borderColor: colors.step.late,
    backgroundColor: colors.bg.card,
  },
  words: { gap: tokens.space[1] },
  title: { ...tokens.text.title, color: colors.step.lateText },
  line: { ...tokens.text.bodySmall, color: colors.text.tertiary },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: tokens.space[2] },
  button: { flexGrow: 1 },
}));
