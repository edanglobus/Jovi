// After Close job: the API's numbers, never the app's own split (F4), or the close that waits on this
// phone and sends by itself (F15).
import { type Cents, formatMoney } from "@jovi/shared";
import { Button, Card, FormNote, MoneyLines, SheetPage } from "@jovi/ui";
import type { ReactNode } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import type { CloseBody } from "../close-form";
import { savedMoney } from "../close-outbox";
import { type ClosedSummary, closedLines } from "../close-send";

export function Closed({ summary, onDone }: { summary: ClosedSummary; onDone: () => void }) {
  return (
    <End title={t("close.doneTitle")} button={t("close.done")} onDone={onDone}>
      {summary.kind === "canceled" ? (
        <FormNote>{t("close.canceledDone")}</FormNote>
      ) : (
        <Card>
          <MoneyLines lines={closedLines(summary)} />
        </Card>
      )}
    </End>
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
