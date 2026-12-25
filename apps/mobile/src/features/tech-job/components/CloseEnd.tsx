// After Close job: the API's numbers, never the app's own split (F4), or the close that waits on this
// phone and sends by itself (F15).
import { type Cents, formatMoney } from "@jovi/shared";
import { Button, Card, DonePage, FormNote, type MoneyLine, MoneyLines, SheetPage } from "@jovi/ui";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { MascotCheer } from "../../brand";
import { useLockedSheetInsets } from "../../shell";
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
  const insets = useLockedSheetInsets();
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
      title={t(summary.kind === "no_split" ? "close.doneNoSplit" : "close.doneTitle")}
      {...(number !== null && { subtitle: t("techJob.number", { number }) })}
      footer={<Button onPress={onDone}>{t("close.nextJob")}</Button>}
      {...insets}
    >
      <Card>
        <MoneyLines lines={closedLines(summary)} />
      </Card>
    </DonePage>
  );
}

export function Saved({
  body,
  button = t("close.backToToday"),
  onDone,
}: {
  body: CloseBody;
  button?: string;
  onDone: () => void;
}) {
  const money = savedMoney(body);
  return (
    <End title={t("close.savedTitle")} button={button} onDone={onDone}>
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

/** An owner closed a tech's job (B522): who has what, with no cheer. */
export function OwnerClosed({ lines, onDone }: { lines: MoneyLine[]; onDone: () => void }) {
  return (
    <End title={t("close.owner.closed")} button={t("close.done")} onDone={onDone}>
      <Card>
        <MoneyLines lines={lines} />
      </Card>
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
  const insets = useLockedSheetInsets();
  return (
    <SheetPage title={title} footer={<Button onPress={onDone}>{button}</Button>} {...insets}>
      {children}
    </SheetPage>
  );
}
