// After Close job: the API's numbers, never the app's own split (F4), or the close that waits on this
// phone and sends by itself (F15).
import { type Cents, formatMoney, type PreviewView } from "@jovi/shared";
import { Button, Card, DonePage, FormNote, type MoneyLine, MoneyLines, SheetPage } from "@jovi/ui";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { MascotCheer } from "../../brand";
import { useLockedSheetInsets } from "../../shell";
import type { CloseBody } from "../close-form";
import { savedMoney } from "../close-outbox";
import { type ClosedSummary, closedLines, savedLines } from "../close-send";
import type { SavedState } from "../hooks/use-close-job";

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
  if (summary.kind === "canceled") {
    return (
      <End title={t("close.canceledTitle")} button={t("close.done")} onDone={onDone}>
        <FormNote>{t("close.canceledDone")}</FormNote>
      </End>
    );
  }
  return (
    <Cheer
      title={t(summary.kind === "no_split" ? "close.doneNoSplit" : "close.doneTitle")}
      number={number}
      lines={closedLines(summary)}
      onDone={onDone}
    />
  );
}

/**
 * The close waits on this phone (F15): the usual done page, with the split the API gave while there was
 * signal. An owner who closed a tech's job, and a canceled job, get the short page.
 */
export function Saved({
  body,
  view,
  number,
  isOwner,
  hasShare,
  state,
  onDone,
}: {
  body: CloseBody;
  view: PreviewView;
  number: number | null;
  isOwner: boolean;
  /** Money shows this person their own part; an owner has none. */
  hasShare: boolean;
  state: SavedState;
  onDone: () => void;
}) {
  if (isOwner || body.result !== "done") {
    return <SavedShort body={body} isOwner={isOwner} onDone={onDone} />;
  }
  const { lines, hasSplit } = savedLines(body, view);
  return (
    <Cheer
      title={t("close.savedDone")}
      number={number}
      lines={lines}
      onDone={onDone}
      note={
        <>
          {hasSplit || !hasShare ? null : (
            <FormNote align="center">{t("close.savedSplitLater")}</FormNote>
          )}
          <FormNote align="center" announce>
            {t(`close.savedNow.${state}`)}
          </FormNote>
        </>
      }
    />
  );
}

function SavedShort({
  body,
  isOwner,
  onDone,
}: {
  body: CloseBody;
  isOwner: boolean;
  onDone: () => void;
}) {
  const money = savedMoney(body);
  return (
    <End
      title={t("close.savedTitle")}
      button={t(isOwner ? "close.done" : "close.backToToday")}
      onDone={onDone}
    >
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

/** The mascot's cheer over the money lines, and Next job. */
function Cheer({
  title,
  number,
  lines,
  note,
  onDone,
}: {
  title: string;
  number: number | null;
  lines: MoneyLine[];
  note?: ReactNode;
  onDone: () => void;
}) {
  const insets = useLockedSheetInsets();
  return (
    <DonePage
      picture={<MascotCheer size={PICTURE} />}
      title={title}
      {...(number !== null && { subtitle: t("techJob.number", { number }) })}
      footer={<Button onPress={onDone}>{t("close.nextJob")}</Button>}
      {...insets}
    >
      <Card>
        <MoneyLines lines={lines} />
      </Card>
      {note}
    </DonePage>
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
