// One job in CalendarDay (design v4 web-calendar-day). Every line has a fixed height, so the block
// knows how tall its words are before it is drawn: `calendarBlockMinutes`.
import type { StepColor } from "@jovi/shared";
import { useId } from "react";
import { Badge, type BadgeTone } from "./Badge";
import { Button } from "./Button";
import { ButtonLink } from "./ButtonLink";
import { cn } from "./cn";
import { Icon } from "./Icon";
import { ICON_BUTTON } from "./layer";
import { Tooltip } from "./Tooltip";

export type CalendarStatus = { words: string; tone: BadgeTone; hollow?: boolean | undefined };

/** Moves the job to another tech; `name` is read aloud. */
export type CalendarMove = { name: string; onSelect: () => void };

export type CalendarBlockButton = { label: string; name: string } & (
  | { onSelect: () => void }
  | { href: string }
);

/** How far the job is, as the color of the whole block (design/v4/servlex-look, Calendar). */
export type CalendarStep = {
  color: StepColor;
  words: string;
  /** Done or canceled: a light one. */
  isOver: boolean;
};

export type CalendarBlock = {
  id: string;
  /** From the day's midnight. */
  startMinute: number;
  minutes: number;
  title: string;
  /** "Rekey, 2 locks, 5 Hill Dr" */
  line: string;
  /** Left out when its look says it (accepted). */
  status?: CalendarStatus | undefined;
  /** open: no tech yet. active: the tech is on it. closed: done or canceled. */
  look: "open" | "taken" | "active" | "closed";
  /** "40 min late, was 1:30 PM" */
  late?: string | undefined;
  /** "Urgent · Offered to 2 techs" */
  note?: string | undefined;
  button?: CalendarBlockButton | undefined;
  move?: CalendarMove | undefined;
  /** Its time alone, for a narrow column of the new look: "10:45". */
  time?: string | undefined;
  /** In the new look: a solid block with its title and `line`, and nothing else to press; this is its color. */
  step?: CalendarStep | undefined;
  onOpen: () => void;
};

/** One hour of the grid, in px; a Day with room to spare draws it higher. */
export const HOUR_HEIGHT = 64;
/** The same in the new look, whose blocks have two short lines: a laptop shows two hours more. */
export const PLAIN_HOUR_HEIGHT = 50;
/** Between a block and the lines around it. */
export const BLOCK_GAP = 3;
/** Up to this long, the status is beside the title. */
const SHORT_MINUTES = 60;

/** A solid block: 5 px over and under its two lines. */
const STEP_WORDS_HEIGHT = 42;
/** The px of each part, as the classes below draw them. */
const PART = { frame: 18, title: 20, line: 18, row: 20, statusButton: 34, ownButton: 40 };

/** Its status has only the end of the title's line, so its words must be few. */
export const isShortCalendarBlock = (block: Pick<CalendarBlock, "minutes">): boolean =>
  block.minutes <= SHORT_MINUTES;

/** Its button is at the end of the status line; else under all the lines. */
const isBesideStatus = ({
  button,
  late,
  minutes,
}: Pick<CalendarBlock, "button" | "late" | "minutes">) =>
  button !== undefined && late === undefined && !isShortCalendarBlock({ minutes });

/** The px its words need. */
function wordsHeight(block: Omit<CalendarBlock, "onOpen">): number {
  if (block.step) return STEP_WORDS_HEIGHT;
  const { button, late, note } = block;
  const besideStatus = isBesideStatus(block);
  let height = PART.frame + PART.title + PART.line;
  if (note) height += PART.row;
  if (!isShortCalendarBlock(block)) height += besideStatus ? PART.statusButton : PART.row;
  if (late) height += PART.row;
  if (button && !besideStatus) height += PART.ownButton;
  return height;
}

export const blockHeight = (
  block: Omit<CalendarBlock, "onOpen">,
  hourHeight = HOUR_HEIGHT,
): number => Math.max((block.minutes / 60) * hourHeight - 2 * BLOCK_GAP, wordsHeight(block));

/** How long the block looks on the grid: its own length, or more when its words need it. */
export const calendarBlockMinutes = (block: Omit<CalendarBlock, "onOpen">): number =>
  Math.max(
    block.minutes,
    Math.ceil(
      ((wordsHeight(block) + 2 * BLOCK_GAP) / (block.step ? PLAIN_HOUR_HEIGHT : HOUR_HEIGHT)) * 60,
    ),
  );

const LINE = "m-0 truncate text-[13px] leading-[18px]";

export const LOOKS: Record<CalendarBlock["look"], string> = {
  open: "border-dashed border-status-warning bg-bg-surface",
  taken: "border-solid border-border-strong bg-bg-surface hover:border-text-quaternary",
  active: "border-solid border-border-brand bg-bg-brand-subtle hover:border-fg-brand",
  closed: "border-solid border-border-default bg-bg-page hover:border-border-strong",
};

/** The title is the button, and its press area is the whole block. */
export const OPEN_BUTTON =
  "m-0 block max-w-full cursor-pointer truncate border-0 bg-transparent p-0 text-start font-sans font-[600] outline-none after:absolute after:-inset-px after:rounded-[inherit] after:content-[''] focus-visible:after:ring-4 focus-visible:after:ring-focus-ring";

export function MoveButton({ move, className }: { move: CalendarMove; className?: string }) {
  return (
    <Tooltip words={move.name}>
      <button
        type="button"
        aria-label={move.name}
        onClick={move.onSelect}
        className={cn(ICON_BUTTON, "relative z-[1]", className)}
      >
        <Icon name="user" size={16} />
      </button>
    </Tooltip>
  );
}

/** `isDot`: no room for the words, so they are only read aloud. */
function Status({
  status,
  className,
  isDot = false,
}: {
  status: CalendarStatus;
  className?: string;
  isDot?: boolean;
}) {
  return (
    <Badge
      tone={status.tone}
      hollow={status.hollow}
      className={cn(
        "min-w-0 gap-2 text-[13px] leading-[18px] font-[400] text-text-primary",
        className,
      )}
    >
      <span className={isDot ? "sr-only" : "truncate"}>{status.words}</span>
    </Badge>
  );
}

export function BlockButton({
  button,
  isNarrow = false,
}: {
  button: CalendarBlockButton;
  /** Beside another job: no icon, and a long name is cut, so it stays inside its block. */
  isNarrow?: boolean;
}) {
  const look = cn("relative z-[1] h-8 max-w-full text-[13px]", isNarrow ? "px-2" : "px-3");
  const words = <span className="min-w-0 truncate">{button.label}</span>;
  if ("href" in button) {
    return (
      <ButtonLink
        href={button.href}
        aria-label={button.name}
        variant="secondary"
        size="sm"
        {...(!isNarrow && { icon: "phone" as const })}
        className={look}
      >
        {words}
      </ButtonLink>
    );
  }
  return (
    <Button
      aria-label={button.name}
      variant="secondary"
      size="sm"
      onClick={button.onSelect}
      className={look}
    >
      {words}
    </Button>
  );
}

/** The gray line, the note, the status and how late, under the title. */
function Lines({ block, id, isNarrow }: { block: CalendarBlock; id: string; isNarrow: boolean }) {
  const { button, late, line, move, note, status } = block;
  const short = isShortCalendarBlock(block);
  const beside = isBesideStatus(block) ? button : undefined;
  // No room beside another job: its panel can change the tech too.
  const moveButton =
    move && !isNarrow ? <MoveButton move={move} className="-my-2 -me-2 size-7" /> : null;
  return (
    <div id={id}>
      <div className="flex h-[18px] items-center gap-2">
        <p className={cn(LINE, "min-w-0 flex-1 text-text-tertiary")}>{line}</p>{" "}
        {short ? moveButton : null}
      </div>
      {note ? <p className={cn(LINE, "mt-0.5 font-[500] text-status-warning")}>{note}</p> : null}{" "}
      {short ? null : (
        <div
          className={cn(
            "mt-0.5 flex items-center justify-between gap-2",
            beside ? "h-8" : "h-[18px]",
          )}
        >
          {status ? <Status status={status} /> : <span />}{" "}
          {beside ? <BlockButton button={beside} isNarrow={isNarrow} /> : null}
          {moveButton}
        </div>
      )}
      {late ? <p className={cn(LINE, "mt-0.5 text-status-danger")}>{late}</p> : null}
    </div>
  );
}

/** What a narrow or short block cuts, whole. */
const blockTip = ({ line, note, status, late }: CalendarBlock) =>
  [line, note, status?.words, late].filter((words) => words).join(" · ");

export function CalendarBlockView({
  block,
  top,
  lane,
}: {
  block: CalendarBlock;
  /** From the top of the column, in px. */
  top: number;
  lane: { lane: number; of: number };
}) {
  const details = useId();
  const { button, look } = block;
  const isNarrow = lane.of > 1;
  return (
    <div
      data-job={block.id}
      data-start-minute={block.startMinute}
      data-minutes={block.minutes}
      data-lane={`${lane.lane}/${lane.of}`}
      style={{
        insetBlockStart: top + BLOCK_GAP,
        blockSize: blockHeight(block),
        insetInlineStart: `calc(${(lane.lane / lane.of) * 100}% + 7px)`,
        inlineSize: `calc(${100 / lane.of}% - 14px)`,
      }}
      className={cn(
        "absolute box-border rounded-control border py-2",
        isNarrow ? "px-2" : "px-3",
        LOOKS[look],
      )}
    >
      <div data-first-line="" className="flex h-5 items-center justify-between gap-3">
        <Tooltip words={block.title} more={blockTip(block)}>
          <button
            type="button"
            onClick={block.onOpen}
            aria-describedby={details}
            className={cn(
              OPEN_BUTTON,
              "text-label",
              look === "closed" ? "text-text-secondary" : "text-text-primary",
            )}
          >
            {block.title}
          </button>
        </Tooltip>{" "}
        {isShortCalendarBlock(block) && block.status ? (
          <Status status={block.status} isDot={isNarrow} className="max-w-[60%] shrink-0" />
        ) : null}
      </div>
      <Lines block={block} id={details} isNarrow={isNarrow} />{" "}
      {button && !isBesideStatus(block) ? (
        <div className="mt-2">
          <BlockButton button={button} isNarrow={isNarrow} />
        </div>
      ) : null}
    </div>
  );
}
