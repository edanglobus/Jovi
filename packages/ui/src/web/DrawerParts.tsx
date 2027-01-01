// What a Drawer's body is made of (design/v4/side-panel): sections with a line under each, facts in
// two columns, and rows of people. The app can't style with classes, so the looks live here.
import type { StepColor } from "@jovi/shared";
import type { HTMLAttributes, ReactNode } from "react";
import { Avatar } from "./Avatar";
import { Badge, type BadgeTone } from "./Badge";
import { Button } from "./Button";
import { cn } from "./cn";
import { DRAWER_CARD, useIsGrouped } from "./drawer-look";
import { Icon, type IconName } from "./Icon";
import { ICON_BUTTON } from "./layer";
import { StepWord } from "./StepWord";
import { STEP_WORDS } from "./step-classes";
import { Tooltip } from "./Tooltip";

export type DrawerSectionProps = Omit<HTMLAttributes<HTMLElement>, "title"> & {
  /** Leave it out for a part with its own heading (a card); with nothing in it, it is not drawn. */
  title?: string;
  /** The title in a step's color (design/v4/servlex-look). */
  titleStep?: StepColor;
  /** At the end of the title's line ("At 3:00 PM"). */
  aside?: ReactNode;
  /** In the new look: no card around it, as it has its own (a banner, a step line). */
  isBare?: boolean;
};

const titleLook = (step: StepColor | undefined) =>
  cn("m-0 text-body font-[600]", step ? STEP_WORDS[step] : "text-text-primary");

function GroupedSection({
  title,
  titleStep,
  aside,
  isBare,
  children,
  className,
  ...props
}: DrawerSectionProps) {
  const Part = title === undefined ? "div" : "section";
  return (
    <Part {...props} className="mx-0 mt-0 mb-4 has-[>[data-card]:empty]:hidden">
      {title === undefined && !aside ? null : (
        <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3">
          <h3 className={titleLook(titleStep)}>{title}</h3>{" "}
          {aside ? <span className="text-body-small text-text-tertiary">{aside}</span> : null}
        </div>
      )}
      {isBare ? (
        children
      ) : (
        <div data-card="" className={cn(DRAWER_CARD, className)}>
          {children}
        </div>
      )}
    </Part>
  );
}

export function DrawerSection(props: DrawerSectionProps) {
  return useIsGrouped() ? <GroupedSection {...props} /> : <LinedSection {...props} />;
}

function LinedSection({
  title,
  titleStep,
  aside,
  isBare: _,
  children,
  className,
  ...props
}: DrawerSectionProps) {
  const look = cn(
    "-mx-6 my-0 box-border border-0 border-b border-solid border-border-default px-6 py-5 empty:hidden first:-mt-4 max-[600px]:-mx-4 max-[600px]:px-4",
    className,
  );
  if (title === undefined) {
    return (
      <div {...props} className={look}>
        {children}
      </div>
    );
  }
  return (
    <section {...props} className={look}>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className={titleLook(titleStep)}>{title}</h3>{" "}
        {aside ? <span className="text-body-small text-text-tertiary">{aside}</span> : null}
      </div>
      {children}
    </section>
  );
}

/** The job's papers in one section: a button for each that can be made, a line for each that is. Hidden when empty. */
export function DrawerPapers({ children }: { children: ReactNode }) {
  return <DrawerSection className="flex flex-wrap items-center gap-3">{children}</DrawerSection>;
}

/** One of them. `title` names it for a screen reader. `isNew`: only its button, beside the next one. */
export function DrawerPaper({
  title,
  isNew = false,
  children,
}: {
  title: string;
  isNew?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className={
        isNew ? undefined : "flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-2"
      }
    >
      {children}
    </section>
  );
}

export type DrawerFact = {
  label: string;
  value: ReactNode;
  /** Takes the whole line (notes). */
  wide?: boolean;
  /** A button after the value that copies it; `isDone` while it says so. */
  copy?: { label: string; onCopy: () => void; isDone: boolean };
  /** The sum of the rows over it. */
  isTotal?: boolean | undefined;
  /** What can be pressed about it ("Change"), after the value. */
  end?: ReactNode;
};

function CopyButton({ label, onCopy, isDone }: NonNullable<DrawerFact["copy"]>) {
  return (
    <Tooltip words={label}>
      <button
        type="button"
        aria-label={label}
        onClick={onCopy}
        className={cn(ICON_BUTTON, "-my-1 shrink-0 text-text-link")}
      >
        <Icon name={isDone ? "check" : "copy"} size={16} />
      </button>
    </Tooltip>
  );
}

/** Label at the start, value at the end; notes take their own line under the label. */
function FactRows({ items }: { items: DrawerFact[] }) {
  return (
    <dl className="m-0 -my-1.5">
      {items.map(({ label, value, wide, copy, end, isTotal }) => (
        <div
          key={label}
          className={cn(
            "border-0 border-solid border-border-default py-2 not-last:border-b",
            !wide && "flex items-baseline justify-between gap-x-4",
          )}
        >
          <dt
            className={cn(
              "text-body-small",
              isTotal ? "font-[600] text-text-primary" : "text-text-tertiary",
            )}
          >
            {label}
          </dt>{" "}
          <dd
            className={cn(
              "m-0 min-w-0 whitespace-pre-line text-body-small text-text-primary wrap-anywhere",
              !wide && "flex items-baseline justify-end gap-3 text-end",
            )}
          >
            <span className={cn("min-w-0", isTotal && "text-title tabular-nums")}>{value}</span>{" "}
            {copy ? <CopyButton {...copy} /> : null}
            {end}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Label over value, two in a line; a row each in the new look. */
export function DrawerFacts({ items }: { items: DrawerFact[] }) {
  if (useIsGrouped()) return <FactRows items={items} />;
  return (
    <dl className="m-0 grid grid-cols-2 gap-x-6 gap-y-3">
      {items.map(({ label, value, wide, copy, end }) => (
        <div key={label} className={cn("min-w-0 wrap-anywhere", wide && "col-span-2")}>
          <dt className="text-body-small text-text-tertiary">{label}</dt>{" "}
          <dd className="m-0 whitespace-pre-line text-body-small text-text-primary">
            <span className={copy ? "flex items-start gap-1" : undefined}>
              <span className="min-w-0">{value}</span>
              {copy ? <CopyButton {...copy} /> : null}
            </span>
            {end}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** The fields of a form, one under the other. */
export function DrawerFields({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-5">{children}</div>;
}

export type DrawerRowProps = { icon?: IconName; title: string; line?: string; end?: ReactNode };

/** One thing of a form (parts, a photo): an icon, its name over a line, what to do at the end. */
export function DrawerRow({ icon, title, line, end }: DrawerRowProps) {
  return (
    <div className="flex flex-wrap items-center gap-3 py-2.5 first:-mt-2.5 last:-mb-2.5">
      {icon ? (
        <span className="flex shrink-0 text-fg-icon">
          <Icon name={icon} />
        </span>
      ) : null}
      <div className="min-w-0 flex-1 basis-32 wrap-anywhere">
        <p className="m-0 text-body-small font-[500] text-text-primary">{title}</p>{" "}
        {line ? <p className="m-0 text-body-small text-text-tertiary">{line}</p> : null}
      </div>
      {end ? <div className="flex shrink-0 items-center gap-3">{end}</div> : null}
    </div>
  );
}

export type DrawerPersonProps = {
  name: string;
  line: string;
  end?: ReactNode;
  /** Whose letters show, when `name` is not a name ("I'll take it"). */
  avatarName?: string;
};

/** The list its `DrawerPerson`s sit in. */
export function DrawerPeople({ children }: { children: ReactNode }) {
  return <ul className="m-0 list-none p-0">{children}</ul>;
}

/** A person in `DrawerPeople`: name over a line, a button at the end. No avatar under 600 px. */
export function DrawerPerson({ name, line, end, avatarName = name }: DrawerPersonProps) {
  return (
    <li className="m-0 flex items-center gap-3 border-0 border-solid border-border-default py-2.5 not-last:border-b">
      <span aria-hidden="true" className="flex max-[600px]:hidden">
        <Avatar name={avatarName} size="sm" />
      </span>
      <div className="min-w-0 flex-1 wrap-anywhere">
        <p className="m-0 text-body-small font-[500] text-text-primary">{name}</p>{" "}
        <p className="m-0 text-body-small text-text-tertiary">{line}</p>
      </div>{" "}
      {end}
    </li>
  );
}

export type DrawerLine = {
  key: string;
  label: string;
  value: ReactNode;
  /** money (dark), positive (green, what comes to you) or time (gray). */
  look?: "money" | "positive" | "time";
  /** strong: the newest or main one. faint: not happened yet. */
  tone?: "strong" | "faint";
};

const VALUE_LOOKS = {
  money: "font-[500] text-text-primary",
  positive: "font-[500] text-money-positive",
  time: "whitespace-nowrap text-text-tertiary",
};
const LINE_TONES = { strong: "text-text-primary", faint: "text-text-tertiary" };

/** Label at the start, value at the end, one under the other (money, history). */
export function DrawerLines({
  items,
  size = "md",
}: {
  items: DrawerLine[];
  /** lg: the values stand out (the split before a close). */
  size?: "md" | "lg";
}) {
  const big = size === "lg";
  return (
    <ul
      className={cn(
        "m-0 list-none p-0 text-body-small text-text-secondary",
        big && "-mt-0.5 mb-1.5",
      )}
    >
      {items.map(({ key, label, value, look = "money", tone }) => (
        <li
          key={key}
          className={cn(
            "flex items-baseline justify-between gap-4 py-1",
            big && "py-[5px]",
            tone && LINE_TONES[tone],
          )}
        >
          <span className="min-w-0 wrap-anywhere">{label}</span>{" "}
          <span className={cn("tabular-nums", VALUE_LOOKS[look], big && "text-body font-[600]")}>
            {value}
          </span>
        </li>
      ))}
    </ul>
  );
}

export type DrawerMoneyRow = { key: string; title: string; line: string; amount: string };

/** Jobs or amounts, one under the other: what it is over a line about it, and the money at the end. */
export function DrawerMoneyRows({
  rows,
  total,
}: {
  rows: DrawerMoneyRow[];
  /** The last row, bold: what the rows add up to. */
  total?: { title: string; amount: string } | undefined;
}) {
  return (
    <ul className="m-0 list-none p-0">
      {rows.map(({ key, title, line, amount }) => (
        <li
          key={key}
          className="m-0 flex items-center gap-4 border-0 border-solid border-border-default py-2.5 not-last:border-b"
        >
          <div className="min-w-0 flex-1 wrap-anywhere">
            <p className="m-0 text-body-small font-[500] text-text-primary">{title}</p>{" "}
            <p className="m-0 text-body-small text-text-tertiary">{line}</p>
          </div>{" "}
          <span className="text-body-small font-[500] whitespace-nowrap text-text-primary tabular-nums">
            {amount}
          </span>
        </li>
      ))}
      {total ? (
        <li className="m-0 flex items-center gap-4 border-0 border-t border-solid border-border-default py-2.5 text-body-small font-[600] text-text-primary">
          <span className="min-w-0 flex-1 wrap-anywhere">{total.title}</span>{" "}
          <span className="text-body font-[600] whitespace-nowrap tabular-nums">
            {total.amount}
          </span>
        </li>
      ) : null}
    </ul>
  );
}

export type DrawerStat = {
  label: string;
  value: string;
  /** Green: money that came in. */
  positive?: boolean;
  /** Red: money that is still owed. */
  isOwed?: boolean;
};

/** A few numbers side by side, each under its label. */
export function DrawerStats({ items }: { items: DrawerStat[] }) {
  return (
    <dl className="m-0 flex flex-wrap gap-x-10 gap-y-3">
      {items.map(({ label, value, positive, isOwed }) => (
        <div key={label} className="min-w-0 wrap-anywhere">
          <dt className="text-body-small text-text-tertiary">{label}</dt>{" "}
          <dd
            className={cn(
              "m-0 text-body font-[600] tabular-nums",
              isOwed
                ? "text-step-late-text"
                : positive
                  ? "text-money-positive"
                  : "text-text-primary",
            )}
          >
            {value}
          </dd>{" "}
        </div>
      ))}
    </dl>
  );
}

function RowAction({ label, name, onSelect, busy }: NonNullable<DrawerOpenRowProps["action"]>) {
  return (
    <Button
      variant="soft"
      size="sm"
      aria-label={name}
      aria-disabled={busy || undefined}
      onClick={() => {
        if (!busy) onSelect();
      }}
    >
      {label}
    </Button>
  );
}

export type DrawerOpenRowProps = {
  title: string;
  line: string;
  amount?: string | undefined;
  /** Left out when there is nothing to say: a done job shows its amount instead. */
  badge?: { words: string; tone: BadgeTone; hollow?: boolean | undefined } | undefined;
  /** In the new look, in place of `badge`: its step in words of the step's color. */
  step?: { color: StepColor; words: string } | undefined;
  onOpen: () => void;
  /** Beside the row, in place of its arrow: "Mark paid", named with who it is for. */
  action?: { label: string; name: string; onSelect: () => void; busy?: boolean } | undefined;
};

/** A row that opens what it names (a job), all of it one button; in a list (`DrawerPeople`). */
export function DrawerOpenRow({
  title,
  line,
  amount,
  badge,
  step,
  onOpen,
  action,
}: DrawerOpenRowProps) {
  const isGrouped = useIsGrouped();
  return (
    <li className="m-0 flex items-center gap-3 border-0 border-solid border-border-default not-last:border-b">
      <button
        type="button"
        onClick={onOpen}
        className={cn(
          "m-0 box-border flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-badge border-0 bg-transparent px-0 py-2.5 text-start font-sans text-body-small outline-none focus-visible:ring-4 focus-visible:ring-focus-ring",
          // The gray card it lies in has the other look's hover color.
          isGrouped ? "hover:bg-bg-selected" : "hover:bg-bg-hover",
        )}
      >
        <span className="min-w-0 flex-1 wrap-anywhere">
          <span className="block font-[500] text-text-primary">{title}</span>{" "}
          <span className="block text-text-tertiary">{line}</span>
        </span>{" "}
        <span className="flex shrink-0 flex-col items-end">
          {amount ? (
            <span className="font-[500] text-text-primary tabular-nums">{amount}</span>
          ) : null}{" "}
          {badge ? (
            <Badge tone={badge.tone} hollow={badge.hollow}>
              {badge.words}
            </Badge>
          ) : null}
          {step ? <StepWord color={step.color}>{step.words}</StepWord> : null}
        </span>
        {action ? null : (
          <span aria-hidden="true" className="flex shrink-0 text-fg-icon">
            <Icon name="chevron-forward" size={16} />
          </span>
        )}
      </button>
      {action ? <RowAction {...action} /> : null}
    </li>
  );
}

export type DrawerActionRow = { icon: IconName; label: string } & (
  | { onSelect: () => void; disabled?: boolean; href?: never; newTab?: never }
  /** A real link; `newTab` opens it beside the page. */
  | { href: string; newTab?: boolean; onSelect?: never; disabled?: never }
);
export type DrawerActionsProps = { items: DrawerActionRow[] };

const ACTION =
  "m-0 box-border flex w-full cursor-pointer items-center gap-3 border-0 bg-transparent px-4 py-3 text-start font-sans text-body-small text-text-primary no-underline outline-none hover:bg-bg-hover focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-focus-ring disabled:cursor-default disabled:opacity-45";

/** Ways to go on, one under the other: an icon, words and a chevron. Each a button or a link. */
export function DrawerActions({ items }: DrawerActionsProps) {
  return (
    <ul className="m-0 list-none overflow-clip rounded-control border border-solid border-border-default p-0">
      {items.map(({ icon, label, href, newTab, onSelect, disabled }, index) => {
        const words = (
          <>
            <span className="flex shrink-0 text-fg-icon">
              <Icon name={icon} />
            </span>
            <span className="min-w-0 flex-1 wrap-anywhere">{label}</span>
            <span aria-hidden="true" className="flex shrink-0 text-fg-icon">
              <Icon name="chevron-forward" size={16} />
            </span>
          </>
        );
        return (
          <li
            // By place: a way whose words change ("Copied") stays the same button, with the focus.
            // biome-ignore lint/suspicious/noArrayIndexKey: the rows never change places
            key={index}
            className="m-0 border-0 border-solid border-border-default not-last:border-b"
          >
            {href === undefined ? (
              <button type="button" onClick={onSelect} disabled={disabled} className={ACTION}>
                {words}
              </button>
            ) : (
              <a
                href={href}
                {...(newTab && { target: "_blank", rel: "noopener noreferrer" })}
                className={ACTION}
              >
                {words}
              </a>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** The one big number of a panel ("$185.00"), and a line about it that must be seen (B795). */
export function DrawerAmount({ children, note }: { children: string; note?: string | null }) {
  return (
    <div className="mb-2 text-text-primary tabular-nums">
      <p className="m-0 text-heading-1">{children}</p>
      {note ? <p className="m-0 mt-1 text-body-small">{note}</p> : null}
    </div>
  );
}

export type DrawerPhotoProps = {
  /** Leave it out while it loads or when it failed: a gray box holds its place. */
  photo?: { src: string; alt: string; onOpen: () => void; onError: () => void };
  title?: string;
  line?: string;
  action?: ReactNode;
};

const PHOTO = "block h-20 w-28 shrink-0 rounded-control bg-bg-selected object-cover";

/** A small photo that opens in full, with its words beside it. */
export function DrawerPhoto({ photo, title, line, action }: DrawerPhotoProps) {
  return (
    <div className="flex items-center gap-3 text-body-small">
      {photo ? (
        <button
          type="button"
          onClick={(event) => {
            // Focus comes back to the photo; not every browser focuses a clicked button.
            event.currentTarget.focus();
            photo.onOpen();
          }}
          className="m-0 cursor-zoom-in rounded-control border-0 bg-transparent p-0 outline-none focus-visible:ring-4 focus-visible:ring-focus-ring"
        >
          <img src={photo.src} alt={photo.alt} onError={photo.onError} className={PHOTO} />
        </button>
      ) : (
        <span aria-hidden="true" className={PHOTO} />
      )}
      <div className="flex min-w-0 flex-col items-start wrap-anywhere">
        {title ? <span className="font-[500] text-text-primary">{title}</span> : null}{" "}
        {line ? <span className="text-text-tertiary">{line}</span> : null}
        {action ? <div className="mt-2">{action}</div> : null}
      </div>
    </div>
  );
}
