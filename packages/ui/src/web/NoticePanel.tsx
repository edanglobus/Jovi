// Web NoticePanel (design 254:12789): the bell with how many are new, the panel under it and its rows.
import type { StepColor } from "@jovi/shared";
import { cloneElement, type ReactElement, type ReactNode, type Ref, useId } from "react";
import { Button } from "./Button";
import { cn } from "./cn";
import { Icon, type IconName } from "./Icon";
import { FLOAT_SHADOW, ICON_BUTTON } from "./layer";
import { STEP_FILL, STEP_WORDS } from "./step-classes";

const MOST = 9;

export type NoticeBellProps = {
  label: string;
  /** "3 new"; read aloud after the label. Left out: none. */
  news?: { count: number; words: string } | undefined;
  /** The open panel's id. */
  panelId: string | undefined;
  onPress: () => void;
  ref: Ref<HTMLButtonElement>;
};

export function NoticeBell({ label, news, panelId, onPress, ref }: NoticeBellProps) {
  const newsId = useId();
  return (
    <span className="relative inline-flex font-sans">
      <Button
        ref={ref}
        variant="secondary"
        icon="bell"
        aria-label={label}
        aria-describedby={news ? newsId : undefined}
        aria-expanded={panelId !== undefined}
        aria-haspopup="dialog"
        aria-controls={panelId}
        onClick={onPress}
        className="w-10 px-0 phone:text-text-link"
      />
      {news ? (
        <>
          <span id={newsId} className="sr-only">
            {news.words}
          </span>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -end-1 -top-1 box-border flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-status-danger px-1 text-[11px] leading-none font-[600] text-bg-surface tabular-nums"
          >
            {news.count > MOST ? `${MOST}+` : news.count}
          </span>
        </>
      ) : null}
    </span>
  );
}

export type NoticePanelProps = {
  id: string;
  title: string;
  /** Beside the title, as "Mark all read". */
  action?: ReactNode;
  /** Its X, in a phone's window only: there is hardly a page beside it to press. */
  close: { label: string; onClose: () => void };
  children: ReactNode;
};

/** Hangs from the end of its `relative` parent; on a phone it is as wide as the page. */
export function NoticePanel({ id, title, action, close, children }: NoticePanelProps) {
  return (
    <div
      id={id}
      role="dialog"
      aria-label={title}
      className={cn(
        "absolute end-0 top-full z-30 mt-2 flex max-h-[min(70vh,calc(100dvh-88px-var(--tab-bar-room,0px)))] w-[min(380px,calc(100vw-32px))] flex-col overflow-hidden rounded-card border border-solid border-border-default bg-bg-surface font-sans text-text-primary",
        FLOAT_SHADOW,
      )}
    >
      <div className="flex min-h-12 shrink-0 items-center justify-between gap-4 border-0 border-b border-solid border-border-default px-4">
        <h2 className="m-0 text-label font-[600]">{title}</h2>
        <div className="flex items-center gap-2">
          {action}
          <button
            type="button"
            aria-label={close.label}
            onClick={close.onClose}
            className={cn(ICON_BUTTON, "-me-1.5 min-[600px]:hidden")}
          >
            <Icon name="x" size={16} />
          </button>
        </div>
      </div>
      <div className="overflow-y-auto">{children}</div>
    </div>
  );
}

export type NoticeRowProps = {
  title: string;
  line?: string | undefined;
  /** What the person should know before they open it. */
  hint?: string | undefined;
  time: string;
  /** Read aloud when it is new; left out: read. */
  news?: string | undefined;
  /** What kind it is, in a step's color (new look): the dot of a new one moves to the end. */
  mark?: { icon: IconName; color: StepColor } | undefined;
  /** The app's router link: the whole row opens its place. */
  link?: ReactElement<{ className?: string; children?: ReactNode }> | undefined;
  /** At the end, in the time's place, which the line then says: a small Button. */
  action?: ReactNode;
  /** Under the words, as Download. */
  children?: ReactNode;
};

export function NoticeRow({
  title,
  line,
  hint,
  time,
  news,
  mark,
  link,
  action,
  children,
}: NoticeRowProps) {
  const isNew = news !== undefined;
  const words = (
    <>
      <p className={cn("m-0 text-label", isNew ? "font-[600]" : "font-[400]")}>{title}</p>
      {line ? <p className="m-0 text-body-small text-text-secondary">{line}</p> : null}
      {hint ? <p className="m-0 text-body-small text-status-warning">{hint}</p> : null}
    </>
  );
  return (
    <li
      className={cn(
        "relative flex items-start gap-3 border-0 border-b border-solid border-border-default px-4 py-3 last:border-b-0",
        link && (mark ? "hover:bg-bg-selected" : "hover:bg-bg-hover"),
      )}
    >
      {mark ? <Mark {...mark} /> : <Dot news={news} />}
      <div className="min-w-0 flex-1 wrap-anywhere">
        {link
          ? cloneElement(link, {
              className:
                "block text-text-primary no-underline outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:ring-4 focus-visible:after:ring-focus-ring focus-visible:after:ring-inset",
              children: words,
            })
          : words}
        {children}
      </div>
      {action ? (
        <span className="relative z-1 shrink-0 self-center">{action}</span>
      ) : (
        <>
          <span className="shrink-0 text-body-small text-text-tertiary tabular-nums">{time}</span>
          {mark ? <Dot news={news} /> : null}
        </>
      )}
    </li>
  );
}

/** Its room is there for a read one too, so the words keep their line. */
function Dot({ news }: Pick<NoticeRowProps, "news">) {
  return news === undefined ? (
    <span aria-hidden="true" className="size-2 shrink-0" />
  ) : (
    <span
      role="img"
      aria-label={news}
      className="mt-1.5 size-2 shrink-0 rounded-full bg-fg-brand"
    />
  );
}

function Mark({ icon, color }: NonNullable<NoticeRowProps["mark"]>) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full text-step-on",
        STEP_FILL[color],
      )}
    >
      <Icon name={icon} size={16} />
    </span>
  );
}

/** Notices of one time, "Today", in a gray group (new look). */
export function NoticeGroup({
  title,
  color,
  children,
}: {
  title: string;
  /** Of its step: what needs the owner. */
  color?: StepColor | undefined;
  children: ReactNode;
}) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="px-3 pt-3 last:pb-3">
      <h3
        id={titleId}
        className={cn(
          "m-0 px-1 pb-1.5 text-label",
          color ? STEP_WORDS[color] : "text-text-primary",
        )}
      >
        {title}
      </h3>
      <ul className="m-0 list-none overflow-clip rounded-sheet bg-bg-hover p-0">{children}</ul>
    </section>
  );
}
