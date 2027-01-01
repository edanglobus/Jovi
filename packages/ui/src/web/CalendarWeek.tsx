// Web CalendarWeek (design v4 web-calendar-week): a row per tech and a column per day, each job a
// small card. A real table, so a card is read with its tech and day. Scrolls sideways with no room;
// the techs stay.
import { useId } from "react";
import { Badge } from "./Badge";
import {
  type CalendarMove,
  type CalendarStatus,
  type CalendarStep,
  MoveButton,
  OPEN_BUTTON,
} from "./CalendarBlock";
import { CalendarHead } from "./CalendarDay";
import { type CalendarGroupWords, CalendarJobsMenu } from "./CalendarJobsMenu";
import { CalendarStepBlock } from "./CalendarStepBlock";
import { cn } from "./cn";
import { Tooltip } from "./Tooltip";

export type CalendarCard = {
  id: string;
  title: string;
  /** "5:15 PM" */
  time: string;
  /** In the tooltip of the new look: "5:15 PM, Rekey, 14 Park Row". */
  more?: string | undefined;
  /** Read aloud; the dot shows it. */
  status: CalendarStatus;
  look: "open" | "taken" | "closed";
  /** "late", after the time. */
  late?: string | undefined;
  move?: CalendarMove | undefined;
  /** In the new look: a solid card in the step's color. */
  step?: CalendarStep | undefined;
  onOpen: () => void;
};

export type CalendarWeekDay = {
  /** `yyyy-mm-dd` */
  id: string;
  /** "Mon", or "Today". */
  weekday: string;
  date: string;
  isToday: boolean;
  onOpen: () => void;
};

export type CalendarWeekRow = {
  id: string;
  name: string;
  line: string;
  isPerson: boolean;
  /** Whose Avatar, when `name` is "You". */
  fullName?: string | undefined;
  /** One list per day, in the days' order. */
  days: readonly (readonly CalendarCard[])[];
};

export type CalendarWeekProps = {
  /** Names the table: "December 21 to 27". */
  label: string;
  days: readonly CalendarWeekDay[];
  rows: readonly CalendarWeekRow[];
  /** The new look: "No tech" in its step's color. */
  isPlain?: boolean | undefined;
  /** In the new look: what several jobs in one line are called. */
  groupWords?: CalendarGroupWords | undefined;
  /** At most as high as its box, which has a height: it scrolls inside, under the days. */
  isFull?: boolean | undefined;
};

const LINE = "border-0 border-solid border-border-default";
const TODAY = "bg-bg-page/50";
const FIRST = "sticky start-0 z-[2] w-[156px] bg-bg-surface";

/** More in one day are behind "3 more", so the whole team fits the screen. */
const CARDS_SHOWN = 4;

/** One line per job, the done ones together at the end. */
function StepCards({
  cards,
  words,
  name,
}: {
  cards: readonly CalendarCard[];
  words: CalendarGroupWords;
  /** "Chris Lane, Today 30" */
  name: string;
}) {
  const isDone = ({ step }: CalendarCard) => step?.isOver === true && step.color === "done";
  const done = cards.filter(isDone);
  const open = done.length > 1 ? cards.filter((card) => !isDone(card)) : cards;
  // "1 more" would take as much room as that one.
  const shown = open.length > CARDS_SHOWN + 1 ? open.slice(0, CARDS_SHOWN) : open;
  const rest = open.slice(shown.length);
  return (
    <div className="flex flex-col gap-1">
      {shown.map(({ id, title, time, more, step, onOpen }) =>
        step ? (
          <CalendarStepBlock
            key={id}
            {...{ id, title, step, onOpen }}
            line={time}
            {...(more && { more })}
            isOneLine
          />
        ) : null,
      )}
      {rest.length > 0 ? (
        <CalendarJobsMenu
          words={words.more(rest.length)}
          name={name}
          jobs={rest}
          className={cn(MORE, "text-text-link")}
        />
      ) : null}
      {done.length > 1 ? (
        <CalendarJobsMenu
          words={words.done(done.length)}
          name={name}
          jobs={done}
          className={cn(MORE, "text-step-done-text")}
        />
      ) : null}
    </div>
  );
}
const MORE = "min-h-6 justify-center self-start bg-transparent px-[7px] hover:bg-bg-selected";

export function CalendarWeek({
  label,
  days,
  rows,
  isPlain,
  groupWords,
  isFull = false,
}: CalendarWeekProps) {
  return (
    <div
      className={cn(
        "box-border rounded-card border border-solid border-border-default bg-bg-card font-sans",
        // What the keys move to stops under the days (65 px) and beside the names.
        isFull
          ? "isolate max-h-full scroll-ps-[156px] scroll-pt-[65px] overflow-auto"
          : "overflow-x-auto",
      )}
    >
      <table
        aria-label={label}
        className="m-0 w-full min-w-[940px] table-fixed border-separate border-spacing-0"
      >
        <thead>
          <tr>
            <td className={cn("p-0", FIRST, isFull && "top-0 z-[4]")} />
            {days.map((day) => (
              <th
                key={day.id}
                scope="col"
                aria-current={day.isToday ? "date" : undefined}
                className={cn(
                  LINE,
                  "h-16 border-s p-0 text-start",
                  isFull && "sticky top-0 z-[3] border-b bg-bg-card",
                  day.isToday && (isFull ? "bg-bg-page" : TODAY),
                )}
              >
                <button
                  type="button"
                  onClick={day.onOpen}
                  className="m-0 box-border flex size-full cursor-pointer flex-col justify-center border-0 bg-transparent px-3 text-start font-sans outline-none hover:bg-bg-hover focus-visible:ring-4 focus-visible:ring-focus-ring focus-visible:ring-inset"
                >
                  <span className="text-[13px] leading-[18px] font-[400] text-text-tertiary">
                    {day.weekday}
                  </span>{" "}
                  <span
                    className={cn(
                      "text-title leading-6 tabular-nums",
                      day.isToday ? "text-text-link" : "text-text-primary",
                    )}
                  >
                    {day.date}
                  </span>
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} data-row={row.name}>
              <th
                scope="row"
                data-head=""
                className={cn(LINE, "border-t py-3.5 ps-3 pe-1.5 text-start align-top", FIRST)}
              >
                <div className="flex items-center gap-2.5">
                  <CalendarHead
                    name={row.name}
                    line={row.line}
                    isPerson={row.isPerson}
                    fullName={row.fullName}
                    isPlain={isPlain}
                  />
                </div>
              </th>
              {days.map((day, index) => (
                // biome-ignore lint/a11y/useKeyWithClickEvents: a shortcut for the mouse, the day's head is the button
                <td
                  key={day.id}
                  data-day={day.id}
                  onClick={(event) => {
                    // A menu of this cell is drawn elsewhere, and its press comes here too.
                    if (!event.currentTarget.contains(event.target as Node)) return;
                    if (!(event.target as Element).closest("[data-job]")) day.onOpen();
                  }}
                  className={cn(
                    LINE,
                    "cursor-pointer border-s border-t px-1.5 py-2 pb-3.5 align-top",
                    day.isToday && TODAY,
                    "[&:not(:has([data-job]:hover))]:hover:bg-bg-hover",
                  )}
                >
                  {groupWords ? (
                    <StepCards
                      cards={row.days[index] ?? []}
                      words={groupWords}
                      name={`${row.name}, ${day.weekday} ${day.date}`}
                    />
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      {row.days[index]?.map((card) => (
                        <Card key={card.id} card={card} />
                      ))}
                    </div>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Card({ card }: { card: CalendarCard }) {
  const details = useId();
  const { late, move, status } = card;
  // "1:30 PM, late" takes the whole line, so the button is beside the name then.
  const button = move ? <MoveButton move={move} className="-my-1 -me-1.5 size-5" /> : null;
  return (
    <div
      data-job={card.id}
      className={cn(
        "relative box-border rounded-control border bg-bg-surface px-2 py-[5px]",
        card.look === "open"
          ? "border-dashed border-status-warning"
          : "border-solid border-border-default hover:border-border-strong",
      )}
    >
      <div className="flex items-center justify-between">
        <Tooltip words={card.title} onlyIfCut>
          <button
            type="button"
            onClick={card.onOpen}
            aria-describedby={details}
            className={cn(
              OPEN_BUTTON,
              "text-[13px] leading-[18px]",
              card.look === "closed" ? "text-text-secondary" : "text-text-primary",
            )}
          >
            {card.title}
          </button>
        </Tooltip>{" "}
        {late ? button : null}
      </div>
      <div className="flex h-[18px] items-center justify-between">
        <Badge
          id={details}
          tone={status.tone}
          hollow={status.hollow}
          className="font-[400] text-text-tertiary tabular-nums"
        >
          <span className="sr-only">{status.words} </span>
          <span>
            {card.time}
            {late ? (
              <>
                , <span className="text-status-danger">{late}</span>
              </>
            ) : null}
          </span>
        </Badge>{" "}
        {late ? null : button}
      </div>
    </div>
  );
}
