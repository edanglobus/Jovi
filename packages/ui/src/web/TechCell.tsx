// Web TechCell (design/v4/servlex-look): who has the job, in its row. A press opens who else can take it,
// the first free one on top. With no tech yet it is one small button.
import { Menu as Base } from "@base-ui/react/menu";
import { Avatar } from "./Avatar";
import { buttonClasses } from "./Button";
import { cn } from "./cn";
import { Icon } from "./Icon";
import { FLOAT_SHADOW } from "./layer";

export type TechChoice = {
  id: string;
  name: string;
  /** Shown for `name` ("I'll take it"). */
  title?: string;
  /** "Free from about 12:30". */
  line: string;
  /** Green, at the end: "Free first". */
  mark?: string;
};

export type TechCellProps = {
  /** Null: no tech yet. */
  tech: { name: string; shownName?: string } | null;
  /** Read aloud: "Change the tech of Grace Kim", "Assign Nina Patel". */
  label: string;
  /** On the button of a job with no tech: "Assign". */
  assign: string;
  /** The tech can't be changed any more: only words, no list. */
  isFixed?: boolean;
  /** Another tech is being saved. */
  isDisabled?: boolean;
  choices: readonly TechChoice[];
  onPick: (id: string) => void;
  /** Asks for the choices, which are read when the list opens. */
  onOpenChange?: (open: boolean) => void;
  /** In place of the choices while they are on their way, or when there are none. */
  note?: string;
  defaultOpen?: boolean;
};

const ITEM =
  "flex cursor-pointer select-none items-center gap-2.5 rounded-control px-2.5 py-2 outline-none data-highlighted:bg-bg-selected";

export function TechCell({
  tech,
  label,
  assign,
  isFixed = false,
  isDisabled = false,
  choices,
  onPick,
  onOpenChange,
  note,
  defaultOpen,
}: TechCellProps) {
  const who = tech ? (
    <>
      <span aria-hidden="true" className="flex">
        <Avatar name={tech.name} size="sm" />
      </span>
      <span className="truncate">{tech.shownName ?? tech.name}</span>
    </>
  ) : null;
  if (tech && isFixed) {
    return (
      <span className="flex min-w-0 items-center gap-2 font-sans text-body-small text-text-primary">
        {who}
      </span>
    );
  }
  return (
    <Base.Root defaultOpen={defaultOpen} onOpenChange={onOpenChange}>
      <Base.Trigger
        disabled={isDisabled}
        // Who has it is what the button shows, so it is said too.
        aria-label={tech ? `${tech.shownName ?? tech.name}. ${label}` : label}
        className={
          tech
            ? "m-0 flex h-8 max-w-full cursor-pointer items-center gap-2 rounded-full border-0 bg-transparent p-0 pe-2 font-sans text-body-small text-text-primary outline-none hover:bg-bg-selected focus-visible:ring-4 focus-visible:ring-focus-ring data-popup-open:bg-bg-selected"
            : buttonClasses("soft", "sm", "h-8")
        }
      >
        {tech ? (
          <>
            {who}
            <span className="flex rotate-90 text-fg-icon rtl:-rotate-90">
              <Icon name="chevron-forward" size={14} />
            </span>
          </>
        ) : (
          assign
        )}
      </Base.Trigger>
      <Base.Portal>
        <Base.Positioner sideOffset={6} align="start" className="z-50 outline-none">
          <Base.Popup
            className={cn(
              "m-0 box-border max-h-(--available-height) w-[290px] origin-[var(--transform-origin)] overflow-y-auto rounded-[14px] border border-solid border-border-default bg-bg-surface p-1.5 font-sans outline-none",
              "transition-[opacity,scale] duration-150 data-starting-style:scale-[0.98] data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none",
              FLOAT_SHADOW,
            )}
          >
            {note ? (
              <p role="status" className="m-0 px-2.5 py-2 text-body-small text-text-tertiary">
                {note}
              </p>
            ) : null}
            {choices.map(({ id, name, title = name, line, mark }) => (
              <Base.Item key={id} onClick={() => onPick(id)} className={ITEM}>
                <span aria-hidden="true" className="flex">
                  <Avatar name={name} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-label text-text-primary">{title}</span>
                  <span className="block text-caption font-[400] text-text-secondary">{line}</span>
                </span>
                {mark ? (
                  <span className="shrink-0 text-caption font-[600] text-step-done-text">
                    {mark}
                  </span>
                ) : null}
              </Base.Item>
            ))}
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  );
}
