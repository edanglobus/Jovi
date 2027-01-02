// Web ChartCard (design v4 screens-ledger, insights): a card with a title, a line and one chart.
import { type OtherAmount, turnedAmount } from "@jovi/shared";
import { type ReactElement, type ReactNode, useId, useState } from "react";
import { cn } from "./cn";
import { FLAT, LINE_SHADOW } from "./layer";
import { TurnButton } from "./TurnButton";

export type ChartCardHeadProps = {
  title: string;
  /** A small line above the title: what the card is about, when the title says what it shows. */
  topic?: string;
  /** The title is the card's big number. */
  isNumber?: boolean;
  /** What the chart says, in words. */
  line?: string | null;
  /** At the end (a secondary Button, a ChartLegend). */
  action?: ReactElement | null;
  /** The heading's id, for `aria-labelledby`. */
  titleId?: string;
};

export type ChartCardProps = Omit<ChartCardHeadProps, "titleId"> & {
  /** The page's one blue card: its title is a big number, its chart reaches the edges. */
  tint?: boolean;
  /** Of the tinted card: a press on the big number turns it, and the topic, into this, and back. */
  other?: OtherAmount;
  /** Under a line, at the card's bottom. */
  note?: string;
  /** At the end of the note's row (a TextLink); not on the tinted card. */
  noteAction?: ReactElement;
  children?: ReactNode;
};

/** The card's title row; also a DataTable's `header`. */
export function ChartCardHead({
  title,
  topic,
  isNumber = false,
  line,
  action,
  titleId,
}: ChartCardHeadProps) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 font-sans">
      <div className="min-w-0 flex-1 basis-60 wrap-anywhere">
        {topic ? (
          <p className="m-0 text-body-small font-[500] text-text-secondary">{topic}</p>
        ) : null}
        <h2
          id={titleId}
          className={cn(
            "m-0 text-text-primary",
            topic ? "text-balance text-title leading-[26px]" : "text-body font-[600]",
            isNumber && "text-display leading-[1.15] tabular-nums",
          )}
        >
          {title}
        </h2>
        {line ? <p className="m-0 text-body-small text-text-tertiary">{line}</p> : null}
      </div>
      {action}
    </div>
  );
}

/** The bottom row: a calm line, its link, or both. */
function Note({ note, action }: { note: string | undefined; action: ReactElement | undefined }) {
  return (
    <div className="mt-auto flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-0 border-t border-solid border-border-default pt-4">
      {note ? <p className="m-0 min-w-0 text-body-small text-text-tertiary">{note}</p> : null}
      {action ? <div className="ms-auto flex">{action}</div> : null}
    </div>
  );
}

function TintCard({ title, topic, line, note, other, children }: ChartCardProps) {
  const titleId = useId();
  const [isOther, setOther] = useState(false);
  const shown = turnedAmount({ label: topic ?? "", value: title, line, other }, isOther);
  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        "@container m-0 box-border flex min-w-0 flex-col overflow-clip rounded-sheet border border-chart-kept/15 bg-chart-card-tint font-sans",
        FLAT,
      )}
    >
      <div className="p-4 wrap-anywhere @min-[340px]:px-7 @min-[340px]:py-6">
        {shown.label ? <p className="m-0 text-body text-text-secondary">{shown.label}</p> : null}
        <h2
          id={titleId}
          className="relative m-0 w-fit max-w-full text-[44px] leading-[1.15] font-[600] tracking-[-0.03em] text-text-primary tabular-nums @min-[400px]:text-[60px]"
        >
          {shown.spoken ? (
            <TurnButton spoken={shown.spoken} onPress={() => setOther(!isOther)} size={18}>
              {shown.value}
            </TurnButton>
          ) : (
            shown.value
          )}
        </h2>
        {shown.line ? (
          <p className="m-0 mt-2 text-body font-[500] text-text-primary">{shown.line}</p>
        ) : null}
      </div>
      {children}
      {note ? (
        <p className="m-0 px-4 pb-4 text-body-small text-text-secondary @min-[340px]:px-7">
          {note}
        </p>
      ) : null}
    </section>
  );
}

function PlainCard({ children, note, noteAction, other: _, ...head }: ChartCardProps) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        "@container m-0 box-border min-w-0 rounded-sheet border border-border-default bg-bg-card font-sans",
        LINE_SHADOW,
        FLAT,
      )}
    >
      <div
        className={cn(
          "flex flex-col gap-5 p-4",
          head.topic ? "@min-[340px]:p-6" : "@min-[400px]:p-6",
          // As high as the card, so a note or a chart can sit at its bottom.
          (head.topic || note || noteAction) && "box-border h-full",
        )}
      >
        <ChartCardHead {...head} titleId={titleId} />
        {children}
        {note || noteAction ? <Note note={note} action={noteAction} /> : null}
      </div>
    </section>
  );
}

export function ChartCard({ tint = false, ...props }: ChartCardProps) {
  return tint ? <TintCard {...props} /> : <PlainCard {...props} />;
}
