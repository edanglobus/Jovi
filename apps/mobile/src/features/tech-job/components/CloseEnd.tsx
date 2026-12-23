// After Close job: the API's numbers, never the app's own split (F4), or the close that waits on this
// phone and sends by itself (F15).
import { type Cents, formatMoney } from "@jovi/shared";
import { Button, Card, DonePage, FormNote, MoneyLines, SheetPage } from "@jovi/ui";
import type { ReactNode } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { MascotCheer } from "../../brand";
import type { CloseBody } from "../close-form";
import { savedMoney } from "../close-outbox";
import { type ClosedSummary, closedLines } from "../close-send";

/** The mascot's size over the split. */
const PICTURE = 240;

export function Closed({
  summary,
  number,
  onDone,
}: {
  summary: ClosedSummary;
  number: number | null;
  onDone: () => void;
}) {
  const { bottom } = useSafeAreaInsets();
  if (summary.kind === "canceled") {
    return (
      <End title={t("close.canceledTitle")} button={t("close.done")} onDone={onDone}>
        <FormNote>{t("close.canceledDone")}</FormNote>
      </End>
    );
  }
  return (
    <DonePage
      picture={<MascotCheer size={PICTURE} />}
      title={t("close.doneTitle")}
      {...(number !== null && { subtitle: t("techJob.number", { number }) })}
      footer={<Button onPress={onDone}>{t("close.nextJob")}</Button>}
      bottomInset={bottom}
    >
      <Card>
        <MoneyLines lines={closedLines(summary)} />
      </Card>
    </DonePage>
  );
}

export function Saved({ body, onDone }: { body: CloseBody; onDone: () => void }) {
  const money = savedMoney(body);
  return (
    <End title={t("close.savedTitle")} button={t("close.backToToday")} onDone={onDone}>
      {money ? (
        <FormNote>
          {t("close.savedMoney", {
            method: t(`close.method.${money.method}`),
            amount: formatMoney(money.amountCents as Cents),
          })}
        </FormNote>
      ) : null}
      <FormNote announce>{t("close.savedBody")}</FormNote>
    </End>
  );
}

function End({
  title,
  button,
  onDone,
  children,
}: {
  title: string;
  button: string;
  onDone: () => void;
  children: ReactNode;
}) {
  const { bottom } = useSafeAreaInsets();
  return (
    <SheetPage
      title={title}
      footer={<Button onPress={onDone}>{button}</Button>}
      bottomInset={bottom}
    >
      {children}
    </SheetPage>
  );
}
