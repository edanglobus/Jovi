// Web Drawer (design/v4/side-panel): the one side panel, a Base UI Dialog at the inline end (Base
// UI: "a panel that slides in and needs no swipe is a positioned Dialog"). Typing (`modal`) dims the
// page; looking (`modal` false) sits beside it from 1200 px. Its parts are in DrawerParts.tsx.
import { Dialog as Base } from "@base-ui/react/dialog";
import { type ReactElement, type ReactNode, useEffect, useLayoutEffect, useRef } from "react";
import { Button } from "./Button";
import { ButtonLink } from "./ButtonLink";
import { cn } from "./cn";
import { DrawerTabs, type DrawerTabsProps } from "./DrawerTabs";
import { CenteredDrawer, GroupedDrawer } from "./drawer-look";
import { Icon, type IconName } from "./Icon";
import { FLOAT_SHADOW, ICON_BUTTON, SCRIM } from "./layer";
import { Menu } from "./Menu";
import { TextLink } from "./TextLink";
import { useMedia } from "./use-media";

const BESIDE = "(min-width: 1200px)";
const NOT_PHONE = "(min-width: 600px)";

/** For the page behind a looking panel: keeps its 560 px free while it is open beside the page. */
export const DRAWER_ROOM = "min-[1200px]:pe-[560px]";

const DRAWER = "data-drawer";

const HEAD =
  "flex shrink-0 items-start gap-3 border-0 border-solid border-border-default px-6 pt-5 max-[600px]:px-4";

/** The panel that is open now, for a dialog over it whose opener goes away (`returnTo`). */
export const openDrawer = (): HTMLElement | null => document.querySelector(`[${DRAWER}]`);

export type DrawerAction = {
  label: string;
  onSelect?: () => void;
  /** Stands alone at the start: it cancels or removes something. */
  destructive?: boolean;
  disabled?: boolean;
  /** A real link in place of a press (a call). */
  href?: string;
  icon?: IconName;
};

export type DrawerProps = {
  title: string;
  /** A short line above the title (the job's status). */
  eyebrow?: ReactNode;
  /** The way back, above the title: "Sarah Miller · 1042" and what it does. With `here`, a trail:
   * "Sarah Miller / Job #1042". */
  back?: { label: string; onBack: () => void; disabled?: boolean; here?: string | undefined };
  /** The line under the title. */
  facts?: ReactNode;
  /** Call, Text and Map (`ButtonLink`s), under the facts. */
  links?: ReactNode;
  /** Names the X button. */
  closeLabel: string;
  /** true: typing, always dimmed, a press outside keeps it open. false: looking. */
  modal?: boolean;
  /** What it shows (a job's id; the title by default). A new one takes the focus in, and on close
   * the focus goes back to what opened that one. */
  subject?: string;
  /** Where the focus goes on opening, as one field to fill in; the panel itself by default. */
  startAt?: () => HTMLElement | null;
  /** Where the focus goes on closing when what opened it is gone; back to that by default. */
  returnTo?: () => HTMLElement | null;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** The button that opens it (focus comes back to it on close). */
  trigger?: ReactElement;
  /** The new look: gray cards with no line between the parts (B905). */
  isGrouped?: boolean;
  /** In the middle of the window, for a form with something beside it (`side`): New job (B908). */
  isCentered?: boolean;
  /** Centered: what helps to fill the form, on white at its end, as high as the panel. */
  side?: ReactNode;
  /** In place of the X: "Cancel". */
  closeWords?: string | undefined;
  /** At the side too: on the gray of the page, so the white fields of a `FieldCard` stand out (B959). */
  isForm?: boolean;
  /** Under `children`, which then is what every tab needs to see (a failed send). */
  tabs?: DrawerTabsProps | undefined;
  children?: ReactNode;
  /** The next step: the last button. */
  main?: DrawerAction | undefined;
  /** The other buttons, before `main`. Under 600 px they are in a menu behind `moreLabel`. */
  actions?: DrawerAction[];
  moreLabel?: string;
  /** Free content in place of `main` and `actions` (a form's buttons). */
  footer?: ReactNode;
  /** What the last save or send said, read out, before `footer`. A long one takes its own line. */
  footerNote?: string | null;
  /** The form in one line, in the place of an empty `footerNote`. Not read out: it changes with every key. */
  footerLine?: ReactNode;
  /** At the start of the footer, a quiet way out (`TextLink`). */
  footerStart?: ReactNode;
  className?: string;
};

const SIDE_PLACE =
  "inset-y-0 end-0 w-[560px] border-0 border-s border-solid border-border-default bg-bg-surface transition-transform duration-[350ms] ease-[cubic-bezier(0.32,0.72,0,1)] data-starting-style:translate-x-full data-ending-style:translate-x-full max-[600px]:border-s-0 rtl:data-starting-style:-translate-x-full rtl:data-ending-style:-translate-x-full";

/** As wide as what is in it, on the gray of the page so its fields stand out. */
const CENTER_PLACE =
  "inset-0 m-auto max-h-[calc(100dvh-48px)] w-fit max-w-[calc(100vw-48px)] overflow-clip rounded-sheet border-0 border-solid border-border-strong bg-bg-page dark:border max-[600px]:border-0 transition-[opacity,scale] duration-200 data-starting-style:scale-[0.98] data-starting-style:opacity-0 data-ending-style:scale-[0.98] data-ending-style:opacity-0 max-[600px]:m-0 max-[600px]:h-full max-[600px]:max-h-full max-[600px]:max-w-full max-[600px]:rounded-none";

const SIDE_HEIGHT = "h-[720px]";

/** `onGray`: a form, whose white fields stand out on the gray of the page. */
const looksOf = ({
  isGrouped = false,
  isCentered = false,
  isForm = false,
  hasSide,
}: Record<"isGrouped" | "isCentered" | "isForm", boolean | undefined> & { hasSide: boolean }) => ({
  // Beside something it has one height, so a part that opens moves nothing around it.
  place: isCentered
    ? cn(CENTER_PLACE, hasSide ? SIDE_HEIGHT : "h-fit")
    : cn(SIDE_PLACE, isForm && "bg-bg-page"),
  head: isGrouped || isCentered || isForm ? "pb-1" : "border-b pb-5",
  row: hasSide ? "flex min-h-0 flex-1" : "contents",
  column: hasSide ? "flex w-[448px] shrink-0 flex-col" : "contents",
  foot: isCentered ? "bg-bg-surface" : "",
  isGrouped,
  onGray: isCentered || isForm,
});

/** Another subject beside the page: the focus goes in again, and back to its own opener. */
function useOpener(subject: string, isClosed: boolean, startAt?: () => HTMLElement | null) {
  const popup = useRef<HTMLDivElement>(null);
  const start = useRef(startAt);
  useLayoutEffect(() => {
    start.current = startAt;
  }, [startAt]);
  const opener = useRef<HTMLElement | null>(null);
  const shown = useRef(subject);
  useEffect(() => {
    if (shown.current === subject) return;
    shown.current = subject;
    const at = document.activeElement as HTMLElement | null;
    if (!popup.current || popup.current.contains(at)) return;
    // On `body` the focused button went away with the last subject: nothing to go back to.
    if (at && at !== document.body) opener.current = at;
    (start.current?.() ?? popup.current).focus();
  }, [subject]);
  const closed = useRef(false);
  useLayoutEffect(() => {
    closed.current = isClosed;
  }, [isClosed]);
  /** Taken away while open: a form opened in its place, and the focus is the form's. */
  const goBackTo = () => closed.current && (opener.current?.isConnected ? opener.current : true);
  const onChange = (next: boolean) => {
    closed.current = !next;
  };
  return { popup, goBackTo, onChange };
}

function isInOtherDialog(event: Event, own: HTMLElement | null) {
  const dialog = (event.target as Element | null)?.closest?.('[aria-modal="true"]');
  return dialog != null && dialog !== own;
}

export function Drawer({
  title,
  eyebrow,
  back,
  facts,
  links,
  closeLabel,
  modal = true,
  subject = title,
  startAt,
  returnTo,
  open,
  defaultOpen,
  onOpenChange,
  trigger,
  isGrouped,
  isCentered,
  isForm,
  side,
  closeWords,
  tabs,
  children,
  main,
  actions = [],
  moreLabel,
  footer,
  footerNote,
  footerLine,
  footerStart,
  className,
}: DrawerProps) {
  const wide = useMedia(BESIDE);
  const beside = !modal && wide;
  const look = looksOf({ isGrouped, isCentered, isForm, hasSide: Boolean(side) });
  const { popup, goBackTo, onChange } = useOpener(subject, open === false, startAt);
  const buttons =
    footer ?? (main || actions.length > 0 ? <Actions {...{ main, actions, moreLabel }} /> : null);
  return (
    <Base.Root
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={(next, details) => {
        // Every open dialog hears Escape: one pressed in another (New job over a job) is not ours.
        if (details.reason === "escape-key" && isInOtherDialog(details.event, popup.current)) {
          details.cancel();
          return;
        }
        onChange(next);
        onOpenChange?.(next);
      }}
      modal={!beside}
      disablePointerDismissal={modal || beside}
    >
      {trigger ? <Base.Trigger render={trigger} /> : null}
      <Base.Portal>
        {beside ? null : <Base.Backdrop className={SCRIM} />}
        <Base.Popup
          ref={popup}
          {...{ [DRAWER]: "" }}
          initialFocus={() => startAt?.() ?? popup.current}
          finalFocus={() => returnTo?.() ?? goBackTo()}
          {...(beside ? { role: "region" } : { "aria-modal": true })}
          className={cn(
            "fixed z-50 m-0 box-border flex max-w-full flex-col font-sans text-text-primary outline-none max-[600px]:w-full motion-reduce:transition-none",
            look.place,
            !beside && FLOAT_SHADOW,
            className,
          )}
        >
          <div className={look.row}>
            <div className={look.column}>
              <div className={cn(HEAD, look.head)}>
                <div className="flex min-w-0 flex-1 flex-col items-start wrap-anywhere">
                  {back ? <WayBack {...back} /> : null}
                  {eyebrow ? (
                    <div className="text-body-small text-text-secondary **:text-body-small">
                      {eyebrow}
                    </div>
                  ) : null}
                  <Base.Title className="m-0 text-heading-2 text-text-primary">{title}</Base.Title>
                  {facts ? (
                    <div className="text-body-small text-text-secondary">{facts}</div>
                  ) : null}
                  {links ? (
                    <div className="mt-3.5 flex flex-wrap gap-2 max-[600px]:w-full max-[600px]:gap-1.5 max-[600px]:*:flex-1 max-[600px]:*:px-2">
                      {links}
                    </div>
                  ) : null}
                </div>
                <CloseButton label={closeLabel} words={closeWords} />
              </div>
              <div
                key={subject}
                className="min-h-0 flex-1 overflow-y-auto px-6 py-4 text-body-small max-[600px]:px-4"
              >
                <CenteredDrawer value={look.onGray}>
                  <GroupedDrawer value={look.isGrouped}>
                    {children}
                    <Tabs tabs={tabs} />
                  </GroupedDrawer>
                </CenteredDrawer>
              </div>
            </div>
            <Side>{side}</Side>
          </div>
          <Foot {...{ buttons, footerStart, footerNote, footerLine }} className={look.foot} />
        </Base.Popup>
      </Base.Portal>
    </Base.Root>
  );
}

function Side({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <aside className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto border-0 border-s border-solid border-border-default bg-bg-surface px-5 pt-5">
      <CenteredDrawer value={true}>{children}</CenteredDrawer>
    </aside>
  );
}

function CloseButton({ label, words }: { label: string; words: string | undefined }) {
  if (words) {
    return (
      <Base.Close className="-me-2 m-0 cursor-pointer rounded-full border-0 bg-transparent px-2 py-1 font-sans text-label text-text-link outline-none hover:bg-bg-selected focus-visible:ring-4 focus-visible:ring-focus-ring">
        {words}
      </Base.Close>
    );
  }
  return (
    <Base.Close aria-label={label} className={cn(ICON_BUTTON, "-me-1.5 -mt-1.5")}>
      <Icon name="x" />
    </Base.Close>
  );
}

function Foot({
  buttons,
  footerStart,
  footerNote,
  footerLine,
  className,
}: {
  buttons: ReactNode;
  footerStart: ReactNode;
  footerNote: string | null | undefined;
  footerLine: ReactNode;
  className: string;
}) {
  if (!buttons) return null;
  return (
    <footer
      className={cn(
        "flex shrink-0 flex-wrap items-center justify-end gap-2 border-0 border-t border-solid border-border-default px-6 py-3.5 max-[600px]:px-4",
        className,
      )}
    >
      {footerStart}
      <NoteAndButtons note={footerNote} line={footerLine}>
        {buttons}
      </NoteAndButtons>
    </footer>
  );
}

const Tabs = ({ tabs }: Pick<DrawerProps, "tabs">) => (tabs ? <DrawerTabs {...tabs} /> : null);

function WayBack({ label, onBack, disabled, here }: NonNullable<DrawerProps["back"]>) {
  if (here !== undefined) {
    return (
      <p className="m-0 text-body-small text-text-secondary">
        <TextLink onClick={onBack} disabled={disabled}>
          {label}
        </TextLink>{" "}
        <span aria-hidden="true" className="mx-1 text-text-tertiary">
          /
        </span>{" "}
        {here}
      </p>
    );
  }
  return (
    <TextLink onClick={onBack} disabled={disabled}>
      <span className="flex items-center gap-1.5">
        <Icon name="chevron-back" size={16} />
        {label}
      </span>
    </TextLink>
  );
}

const FOOT_NOTE = "m-0 min-w-0 flex-auto text-body-small text-text-tertiary";

/** The note is drawn empty too: a screen reader reads out only what changes in a line it knows. */
function NoteAndButtons({
  note,
  line,
  children,
}: {
  note: string | null | undefined;
  line: ReactNode;
  children: ReactNode;
}) {
  if (note === undefined) return children;
  const hasLine = line !== null && line !== undefined;
  return (
    <>
      <p role="status" className={cn(FOOT_NOTE, hasLine && "sr-only")}>
        {note}
      </p>
      {hasLine ? <p className={FOOT_NOTE}>{line}</p> : null}
      <div className="ms-auto flex flex-wrap items-center justify-end gap-2">{children}</div>
    </>
  );
}

/** Every button in a row; under 600 px one button, and the rest under More. */
function Actions({
  main,
  actions,
  moreLabel,
}: {
  main: DrawerAction | undefined;
  actions: DrawerAction[];
  moreLabel: string | undefined;
}) {
  const roomy = useMedia(NOT_PHONE);
  const small = !roomy && moreLabel !== undefined;
  const last = main ?? actions.at(-1);
  const rest = main ? actions : actions.slice(0, -1);
  const button = (action: DrawerAction, className?: string, key = action.label) => {
    const { label, icon, href, onSelect, disabled, destructive } = action;
    const variant =
      action === main ? "primary" : destructive ? "quietDestructive" : ("secondary" as const);
    const look = { size: "sm", variant, className, ...(icon && { icon }) } as const;
    return href ? (
      <ButtonLink key={key} href={href} {...look}>
        {label}
      </ButtonLink>
    ) : (
      <Button key={key} disabled={disabled} onClick={onSelect} {...look}>
        {label}
      </Button>
    );
  };
  return (
    <>
      {small && rest.length > 0 ? (
        <Menu
          label={moreLabel}
          items={rest}
          trigger={
            <Button size="sm" variant="secondary">
              {moreLabel}
            </Button>
          }
        />
      ) : null}
      {small ? null : rest.map((action) => button(action, action.destructive ? "me-auto" : ""))}
      {/* One button that changes its words, so the focus stays on it when the next step comes. */}
      {last ? button(last, small ? "flex-1" : "", "last") : null}
    </>
  );
}
