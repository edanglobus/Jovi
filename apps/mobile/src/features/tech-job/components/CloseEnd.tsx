// After Close job: the API's numbers, never the app's own split (F4), or the close that waits on this
// phone and sends by itself (F15).
import { type Cents, formatMoney, type PreviewView } from "@jovi/shared";
import { Button, Card, DonePage, FormNote, type MoneyLine, MoneyLines, SheetPage } from "@jovi/ui";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { MascotCheer } from "../../brand";
import { useCloseInsets } from "../../shell";
import type { CloseBody } from "../close-form";
import { savedMoney, savedOwed } from "../close-outbox";
import { type ClosedSummary, closedLines, savedLines } from "../close-send";
import type { SavedState } from "../hooks/use-close-job";
import { notPaidLines, type WhoseJob } from "../not-paid";

/** The mascot's size over the split. */
const PICTURE = 240;

export function Closed({
  summary,
  jobName,
  number,
  whose,
  onDone,
}: {
  summary: ClosedSummary;
  /** What the receipt calls the job (B1010). */
  jobName: string | undefined;
  number: number | null;
  whose: WhoseJob;
  onDone: () => void;
}) {
  if (summary.kind === "canceled") {
    return (
      <End title={t("close.canceledTitle")} button={t("close.done")} onDone={onDone}>
        <FormNote>{t("close.canceledDone")}</FormNote>
      </End>
    );
  }
  if (summary.kind === "not_paid") {
    return (
      <End title={t("close.notPaid.closed")} button={t("close.done")} onDone={onDone}>
        <Lines lines={notPaidLines(summary.owedCents, whose)} />
      </End>
    );
  }
  return (
    <Cheer
      title={t(summary.kind === "no_split" ? "close.doneNoSplit" : "close.doneTitle")}
      number={number}
      lines={closedLines(summary, jobName)}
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
  whose,
  hasShare,
  state,
  onDone,
}: {
  body: CloseBody;
  view: PreviewView;
  number: number | null;
  whose: WhoseJob;
  /** Money shows this person their own part; an owner has none. */
  hasShare: boolean;
  state: SavedState;
  onDone: () => void;
}) {
  if (whose.kind === "tech" || body.result !== "done") {
    return <SavedShort body={body} whose={whose} onDone={onDone} />;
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
  whose,
  onDone,
}: {
  body: CloseBody;
  whose: WhoseJob;
  onDone: () => void;
}) {
  const money = savedMoney(body);
  return (
    <End
      title={t("close.savedTitle")}
      button={t(whose.kind === "tech" ? "close.done" : "close.backToToday")}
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
      {body.result === "not_paid" ? <Lines lines={notPaidLines(savedOwed(body), whose)} /> : null}
      <FormNote announce>{t("close.savedBody")}</FormNote>
    </End>
  );
}

const Lines = ({ lines }: { lines: string[] }) =>
  lines.map((line) => <FormNote key={line}>{line}</FormNote>);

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
  const insets = useCloseInsets();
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
  const insets = useCloseInsets();
  return (
    <SheetPage title={title} footer={<Button onPress={onDone}>{button}</Button>} {...insets}>
      {children}
    </SheetPage>
  );
}
