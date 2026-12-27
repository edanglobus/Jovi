// Web PickCard (design/v4/new-job-any-order/web.png): a title on a gray band with what the choice does, rows
// that may be on together, and under them the choices that stand alone. The web's GroupCard with ListRow
// `checked` and ChoicePair of the phone.
import { type ReactNode, useId } from "react";
import { Avatar } from "./Avatar";
import { cn } from "./cn";
import { Icon, type IconName } from "./Icon";
import { LINE_SHADOW } from "./layer";

export type PickRow = {
  id: string;
  title: string;
  line?: string | undefined;
  /** warning: the line needs a look ("On a job now"). */
  tone?: "neutral" | "warning";
  /** Before the title; left out, the title is a person's name and gets their Avatar. */
  icon?: IconName;
  /** null: only words, nothing to press. */
  checked: boolean | null;
};

export type PickCardChoice = { value: string; label: string; picked: boolean };

export type PickCardProps = {
  title: string;
  /** At the end of the band: what the choice does. */
  aside?: string | undefined;
  isAsideWarning?: boolean | undefined;
  /** PickRows, and what stands in their place. */
  children: ReactNode;
  /** One of them at most is picked; a press on the picked one is told too. */
  choices: readonly PickCardChoice[];
  onChoose: (value: string) => void;
};

const LINE = "border-0 border-t border-solid border-border-default";
const FOCUS =
  "outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-focus-ring";

function Circle({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "box-border flex size-5 shrink-0 items-center justify-center rounded-full border border-solid",
        on ? "border-fg-brand bg-fg-brand text-text-on-action" : "border-border-strong",
      )}
    >
      {on ? <Icon name="check" size={14} /> : null}
    </span>
  );
}

function RowWords({ row }: { row: PickRow }) {
  const { title, line, tone = "neutral", icon } = row;
  return (
    <>
      <span aria-hidden="true" className="flex w-8 shrink-0 justify-center text-fg-icon">
        {icon ? <Icon name={icon} /> : <Avatar name={title} size="md" />}
      </span>
      <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-4 text-body-small">
        <span data-pick="" className="min-w-0 font-[500] text-text-primary wrap-anywhere">
          {title}
        </span>{" "}
        {line ? (
          <span className={tone === "warning" ? "text-status-warning" : "text-text-tertiary"}>
            {line}
          </span>
        ) : null}
      </span>
    </>
  );
}

const ROW = "m-0 box-border flex min-h-11 w-full items-center gap-3 px-4 py-2 text-start font-sans";

/** Rows with a line over each. `label` names a part of a longer list. */
export function PickRows({
  label,
  rows,
  onPress,
}: {
  label?: string | undefined;
  rows: readonly PickRow[];
  onPress: (id: string) => void;
}) {
  return (
    <>
      {label ? (
        <p className={cn("m-0 bg-bg-page px-4 py-1.5 text-caption text-text-tertiary", LINE)}>
          {label}
        </p>
      ) : null}
      {rows.map((row) =>
        row.checked === null ? (
          <div key={row.id} className={cn(ROW, LINE)}>
            <RowWords row={row} />
          </div>
        ) : (
          // biome-ignore lint/a11y/useSemanticElements: the whole row is the box, with its words in it
          <button
            key={row.id}
            type="button"
            role="checkbox"
            aria-checked={row.checked}
            onClick={() => onPress(row.id)}
            className={cn(
              ROW,
              LINE,
              FOCUS,
              "cursor-pointer",
              row.checked ? "bg-status-info-bg" : "bg-transparent hover:bg-bg-hover",
            )}
          >
            <RowWords row={row} />
            <Circle on={row.checked} />
          </button>
        ),
      )}
    </>
  );
}

/** A long list of PickRows that scrolls by itself. */
export const PickScroll = ({ children }: { children: ReactNode }) => (
  <div className="max-h-[360px] overflow-y-auto">{children}</div>
);

/** Anything else in the card: a note, a search, a button. */
export const PickPart = ({ children }: { children: ReactNode }) => (
  <div className={cn("px-4 py-3", LINE)}>{children}</div>
);

export function PickCard({
  title,
  aside,
  isAsideWarning = false,
  children,
  choices,
  onChoose,
}: PickCardProps) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        "m-0 box-border overflow-clip rounded-sheet border border-solid border-border-default bg-bg-surface font-sans",
        LINE_SHADOW,
      )}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 bg-bg-selected px-4 py-2.5">
        <h3 id={titleId} className="m-0 text-body-small font-[600] text-text-primary">
          {title}
        </h3>
        {/* The choice changes it: said aloud. */}
        <p
          role="status"
          className={cn(
            "m-0 text-caption",
            isAsideWarning ? "text-status-warning" : "text-text-tertiary",
          )}
        >
          {aside}
        </p>
      </div>
      {children}
      <div role="radiogroup" aria-labelledby={titleId} className={cn("flex", LINE)}>
        {choices.map(({ value, label, picked }) => (
          // biome-ignore lint/a11y/useSemanticElements: a press on the picked one takes it off, which an input can't
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={picked}
            onClick={() => onChoose(value)}
            className={cn(
              "m-0 min-h-11 flex-1 cursor-pointer border-0 border-solid border-border-default px-3 font-sans text-body-small font-[500] not-first:border-s",
              FOCUS,
              picked
                ? "bg-status-info-bg text-text-link"
                : "bg-transparent text-text-secondary hover:bg-bg-hover",
            )}
          >
            {label}
          </button>
        ))}
      </div>
    </section>
  );
}
