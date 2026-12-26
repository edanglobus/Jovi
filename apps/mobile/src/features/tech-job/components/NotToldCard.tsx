// The customer got no message that the tech is on the way (B686,
// design/v4/paid-features/phone-5-tech-tells-customer.png): Text, with the words ready, and Call.
import { callUrl, firstNameOf, type JobWork, onTheWayText, smsUrl, tokens } from "@jovi/shared";
import { Button, Card, themed } from "@jovi/ui";
import { Text, View } from "react-native";
import { t } from "../../../i18n";

export function NotToldCard({
  customer,
  businessName,
  onOpen,
}: {
  customer: JobWork["customer"];
  /** Null when the page doesn't hold it: the text leaves it out. */
  businessName: string | null;
  /** Opens a link in the phone's own app. */
  onOpen: (url: string) => void;
}) {
  const styles = useStyles();
  const { name, phone } = customer;
  const first = firstNameOf(name);
  const message = onTheWayText({ customerName: name, businessName, who: "me" });
  return (
    <Card>
      <View style={styles.words}>
        <Text role="heading" style={styles.title}>
          {first
            ? t("techJob.notTold.title", { customer: first })
            : t("techJob.notTold.titleNoName")}
        </Text>
        <Text style={styles.line}>
          {first ? t("techJob.notTold.line", { customer: first }) : t("techJob.notTold.lineNoName")}
        </Text>
      </View>
      {phone ? (
        <View style={styles.buttons}>
          <View style={styles.button}>
            <Button
              variant="secondary"
              icon="message"
              onPress={() => onOpen(smsUrl(phone, message))}
            >
              {t("techJob.text")}
            </Button>
          </View>
          <View style={styles.button}>
            <Button variant="secondary" icon="phone" onPress={() => onOpen(callUrl(phone))}>
              {t("techJob.call")}
            </Button>
          </View>
        </View>
      ) : null}
    </Card>
  );
}

const useStyles = themed((colors) => ({
  words: { gap: tokens.space[1] },
  title: { ...tokens.text.title, color: colors.text.primary },
  line: { ...tokens.text.body, color: colors.text.tertiary },
  // Side by side, and under each other when large text needs the room.
  buttons: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: tokens.space[2],
    marginTop: tokens.space[4],
  },
  button: { flexGrow: 1 },
}));
