// Web FieldGroup (design/v4/servlex-look/new-job-and-who-goes, 4): New job's rows in one white card, as on the phone.
// A row is a field with its icon and its name in gray where the value goes, one that opens more, a number or a switch.
import { Switch } from "@base-ui/react/switch";
import { type ReactNode, useId, useRef, useState } from "react";
import type { IconName } from "../icons/names";
import { cn } from "./cn";
import { LineFields, SideFields } from "./FieldCard";
import { FieldLine } from "./FieldLine";
import { FloatPanel } from "./FloatPanel";
import { Icon } from "./Icon";
import { JobTypeIcon } from "./JobTypeIcon";

const CARD =
  "rounded-sheet bg-bg-surface font-sans dark:border dark:border-solid dark:border-border-default";
/** A line over each row but the first, from where the words start. */
const LINES =
  "*:relative *:not-first:before:absolute *:not-first:before:top-0 *:not-first:before:inset-x-4 *:not-first:before:h-px *:not-first:before:bg-border-default";

/** The rows. No clipping: the list of a field lies over the page. */
export function FieldGroup({ children }: { children: ReactNode }) {
  return (
    <div
      className={cn(
        CARD,
        LINES,
        "*:not-first:has-[>[data-row-icon]]:before:start-12 [&>*:first-child]:rounded-t-sheet [&>*:last-child]:rounded-b-sheet",
      )}
    >
      {children}
    </div>
  );
}

/** The same with each name at the start and its value at the end, for what a row opens. */
export function SideGroup({ children }: { children: ReactNode }) {
  return (
    <SideFields>
      <div className={cn(CARD, LINES, "overflow-hidden")}>{children}</div>
    </SideFields>
  );
}

/** These three are not in the web's first load: JobTypeIcon draws them. */
type LateIconName = "car" | "tag" | "megaphone";
type RowIconName = IconName | LateIconName;
const isLate = (name: RowIconName): name is LateIconName =>
  name === "car" || name === "tag" || name === "megaphone";

const RowIcon = ({ name }: { name: RowIconName }) => (
  <span
    data-row-icon=""
    aria-hidden="true"
    className="pointer-events-none absolute start-4 top-0 flex h-11 items-center text-fg-brand"
  >
    {isLate(name) ? <JobTypeIcon name={name} size={20} /> : <Icon name={name} size={20} />}
  </span>
);

/** "+ Add": only drawn, the row itself is pressed. */
const AddMark = ({ children }: { children: ReactNode }) => (
  <span
    aria-hidden="true"
    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-solid border-border-strong px-2.5 py-px text-label leading-5 font-[600] text-text-primary"
  >
    <Icon name="plus" size={14} />
    {children}
  </span>
);

/** A field of the group: an Input, FindField or AddressField. The focus lights the whole row. */
export function IconField({
  icon,
  add,
  children,
}: {
  icon: RowIconName;
  /** "Add", at the end while the field is empty and has no focus. */
  add?: string | undefined;
  children: ReactNode;
}) {
  return (
    <div className="group focus-within:shadow-[inset_0_0_0_2px_var(--color-border-brand)] has-aria-invalid:shadow-[inset_0_0_0_1px_var(--color-status-danger)]">
      <RowIcon name={icon} />
      <LineFields>{children}</LineFields>
      {add ? (
        <span className="pointer-events-none absolute end-4 top-0 hidden h-11 items-center group-has-[input:placeholder-shown]:flex group-focus-within:hidden!">
          <AddMark>{add}</AddMark>
        </span>
      ) : null}
    </div>
  );
}

export type OpenRowProps = {
  icon: RowIconName;
  label: string;
  /** What is filled in; empty: the name, and `add` at the end. */
  value: string;
  add: string;
  error?: string | undefined;
  /** As `data-error`, so the form can go to this row: its fields are not there while it is closed. */
  errorPath?: string;
  /** What it opens has a title. */
  title?: string | undefined;
  /** Gets the way to close it, for a pick that ends it. */
  children: (close: () => void) => ReactNode;
};

/** A row that opens a small sheet over the form. */
export function OpenRow({
  icon,
  label,
  value,
  add,
  error,
  errorPath,
  title,
  children,
}: OpenRowProps) {
  const row = useRef<HTMLDivElement>(null);
  const [isOpen, setOpen] = useState(false);
  const lineId = useId();
  return (
    <div
      ref={row}
      data-row=""
      className={cn(error && "shadow-[inset_0_0_0_1px_var(--color-status-danger)]")}
    >
      <RowIcon name={icon} />
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-describedby={error ? lineId : undefined}
        onClick={() => setOpen((now) => !now)}
        className="m-0 box-border flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-[inherit] border-0 bg-transparent py-1 ps-12 pe-4 text-start font-sans text-body-small outline-none hover:bg-bg-hover focus-visible:shadow-[inset_0_0_0_2px_var(--color-border-brand)]"
      >
        <span
          className={cn(
            "min-w-0 flex-1 truncate",
            value ? "text-text-primary" : "text-text-quaternary",
          )}
        >
          <span className={cn(value && "sr-only")}>{label}</span>
          {value ? <> {value}</> : null}
        </span>
        {value ? (
          <span aria-hidden="true" className="flex text-fg-icon">
            <Icon name="chevron-forward" size={16} />
          </span>
        ) : (
          <AddMark>{add}</AddMark>
        )}
      </button>
      <div className="ps-12 pe-4 pb-2 empty:hidden">
        <FieldLine id={lineId} hint={undefined} error={error} errorPath={errorPath} />
      </div>
      <FloatPanel
        label={title ?? label}
        hasTitle={title !== undefined}
        isOpen={isOpen}
        onClose={() => setOpen(false)}
        anchor={row}
      >
        {children(() => setOpen(false))}
      </FloatPanel>
    </div>
  );
}

const ROUND =
  "m-0 box-border flex size-8 cursor-pointer items-center justify-center rounded-full border-0 bg-status-info-bg p-0 text-text-link outline-none hover:bg-bg-brand-selected focus-visible:ring-4 focus-visible:ring-focus-ring disabled:cursor-default disabled:opacity-40";

export type CountRowProps = {
  label: string;
  name?: string;
  value: string;
  onValueChange: (value: string) => void;
  /** Name the two buttons: "One less: Locks". */
  lessLabel: string;
  moreLabel: string;
  error?: string | undefined;
  errorPath?: string;
};

/** How many: a minus and a plus, and the number can be typed. */
export function CountRow({
  label,
  name,
  value,
  onValueChange,
  lessLabel,
  moreLabel,
  error,
  errorPath,
}: CountRowProps) {
  const id = useId();
  const count = Number(value) || 0;
  return (
    <div data-row="" className="flex min-h-11 flex-wrap items-center gap-x-4 px-4 py-1.5">
      <label htmlFor={id} className="min-w-0 flex-1 text-body-small text-text-secondary">
        {label}
      </label>
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label={lessLabel}
          disabled={count < 2}
          onClick={() => onValueChange(String(count - 1))}
          className={ROUND}
        >
          <Icon name="minus" size={16} />
        </button>
        <input
          id={id}
          name={name}
          inputMode="numeric"
          autoComplete="off"
          placeholder="0"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-line` : undefined}
          value={value}
          onChange={(event) => onValueChange(event.target.value.replace(/\D/g, ""))}
          className="m-0 box-border h-8 w-10 rounded-control border-0 bg-transparent p-0 text-center font-sans text-body-small font-[600] text-text-primary tabular-nums outline-none focus-visible:ring-4 focus-visible:ring-focus-ring"
        />
        <button
          type="button"
          aria-label={moreLabel}
          onClick={() => onValueChange(String(count + 1))}
          className={ROUND}
        >
          <Icon name="plus" size={16} />
        </button>
      </div>
      <div className="basis-full empty:hidden">
        <FieldLine id={`${id}-line`} hint={undefined} error={error} errorPath={errorPath} />
      </div>
    </div>
  );
}

export type SwitchRowProps = {
  label: string;
  name?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  error?: string | undefined;
  errorPath?: string;
};

/** Yes or no. */
export function SwitchRow({
  label,
  name,
  checked,
  onCheckedChange,
  error,
  errorPath,
}: SwitchRowProps) {
  const id = useId();
  return (
    <div data-row="" className="flex min-h-11 flex-wrap items-center gap-x-4 px-4 py-1.5">
      <label
        htmlFor={id}
        className="min-w-0 flex-1 cursor-pointer text-body-small text-text-secondary"
      >
        {label}
      </label>
      <Switch.Root
        id={id}
        name={name}
        nativeButton
        render={<button type="button" />}
        checked={checked}
        onCheckedChange={(next) => onCheckedChange(next)}
        className="m-0 box-border flex h-7 w-12 cursor-pointer items-center rounded-full border-0 bg-border-strong p-0.5 outline-none transition-colors focus-visible:ring-4 focus-visible:ring-focus-ring data-checked:bg-status-success motion-reduce:transition-none"
      >
        <Switch.Thumb className="size-6 rounded-full bg-white shadow-sm transition-all data-checked:ms-5 motion-reduce:transition-none" />
      </Switch.Root>
      <div className="basis-full empty:hidden">
        <FieldLine id={undefined} hint={undefined} error={error} errorPath={errorPath} />
      </div>
    </div>
  );
}
