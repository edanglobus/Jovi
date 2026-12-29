// Web TechCell (design/v4/servlex-look): who has the job, in its row. A press opens who else can take it,
// the first free one on top. With no tech yet it is one small button.
import { Menu as Base } from "@base-ui/react/menu";
import { useEffect, useRef, useState } from "react";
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

/** More than one can be asked: the list then has boxes. */
export type AskSeveral = {
  /** The way there, under the names: "Ask several". */
  label: string;
  title: string;
  line: string;
  /** Who can be asked; the way there shows from two on. */
  ids: readonly string[];
  /** On the button: "Ask 2 techs"; with 0 what to do first. */
  send: (count: number) => string;
  onSend: (ids: string[]) => void;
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
  several?: AskSeveral;
  defaultOpen?: boolean;
};

const ITEM =
  "flex cursor-pointer select-none items-center gap-2.5 rounded-control px-2.5 py-2 outline-none data-highlighted:bg-bg-selected";

const Choice = ({ name, title = name, line, mark }: TechChoice) => (
  <>
    <span className="min-w-0 flex-1">
      <span className="block truncate text-label text-text-primary">{title}</span>
      <span className="block text-caption font-[400] text-text-secondary">{line}</span>
    </span>
    {mark ? (
      <span className="shrink-0 text-caption font-[600] text-step-done-text">{mark}</span>
    ) : null}
  </>
);

/** As Checkbox looks; the item around it is what is pressed and read. */
const Box = ({ isOn }: { isOn: boolean }) => (
  <span
    aria-hidden="true"
    className={cn(
      "box-border flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-solid bg-bg-surface text-text-on-action",
      isOn ? "border-fg-brand bg-fg-brand" : "border-border-strong",
    )}
  >
    {isOn ? <Icon name="check" size={12} /> : null}
  </span>
);

/** The names with a box each. */
function Boxes({
  several: { title, line, ids },
  choices,
  asked,
  onAsked,
}: {
  several: AskSeveral;
  choices: readonly TechChoice[];
  asked: readonly string[];
  onAsked: (ids: string[]) => void;
}) {
  const group = useRef<HTMLDivElement>(null);
  // The keyboard starts at the first name: the way here stands at another place of the list now.
  useEffect(() => {
    group.current?.querySelector<HTMLElement>('[role="menuitemcheckbox"]')?.focus();
  }, []);
  return (
    <Base.Group ref={group}>
      <Base.GroupLabel className="px-2.5 pt-1.5 pb-1">
        <span className="block text-label text-text-primary">{title}</span>{" "}
        <span className="block text-caption font-[400] text-text-secondary">{line}</span>
      </Base.GroupLabel>
      {choices
        .filter(({ id }) => ids.includes(id))
        .map((choice) => (
          <Base.CheckboxItem
            key={choice.id}
            checked={asked.includes(choice.id)}
            onCheckedChange={(isOn) =>
              onAsked(isOn ? [...asked, choice.id] : asked.filter((id) => id !== choice.id))
            }
            className={ITEM}
          >
            <Box isOn={asked.includes(choice.id)} />
            <Choice {...choice} />
          </Base.CheckboxItem>
        ))}
    </Base.Group>
  );
}

/** The way to the boxes, then what sends them. */
function Several({
  several: { label, ids, send, onSend },
  asked,
  onAsked,
}: {
  several: AskSeveral;
  asked: readonly string[] | null;
  onAsked: (ids: string[]) => void;
}) {
  if (!asked && ids.length < 2) return null;
  return (
    <Base.Item
      closeOnClick={asked !== null}
      disabled={asked?.length === 0}
      onClick={() => (asked ? onSend([...asked]) : onAsked([]))}
      className={
        asked
          ? buttonClasses("primary", "sm", "mt-1.5 w-full data-disabled:opacity-50")
          : cn(ITEM, "mt-1 text-label text-text-link")
      }
    >
      {asked ? send(asked.length) : label}
    </Base.Item>
  );
}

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
  several,
  defaultOpen,
}: TechCellProps) {
  // Null: one name is pressed, and that is it.
  const [picked, setPicked] = useState<readonly string[] | null>(null);
  // Who can go is read again while the list is open: one who left it is not asked.
  const asked = picked && several ? picked.filter((id) => several.ids.includes(id)) : null;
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
    <Base.Root
      defaultOpen={defaultOpen}
      onOpenChange={(next) => {
        if (next) setPicked(null);
        onOpenChange?.(next);
      }}
    >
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
            {several && asked ? (
              <Boxes several={several} choices={choices} asked={asked} onAsked={setPicked} />
            ) : (
              choices.map((choice) => (
                <Base.Item key={choice.id} onClick={() => onPick(choice.id)} className={ITEM}>
                  <span aria-hidden="true" className="flex">
                    <Avatar name={choice.name} />
                  </span>
                  <Choice {...choice} />
                </Base.Item>
              ))
            )}
            {several ? <Several several={several} asked={asked} onAsked={setPicked} /> : null}
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  );
}
