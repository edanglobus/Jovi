// What a typing Drawer's body is made of (design/v4/side-panel/web-new-job): rows of fields, two in a
// line, a part that opens under a link, and rows of people. The app can't style with classes.
import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { type ReactNode, useEffect, useRef } from "react";
import { Button } from "./Button";
import { cn } from "./cn";
import { FieldLine } from "./FieldLine";
import { Icon } from "./Icon";
import { TextLink } from "./TextLink";

/** Two fields in a line, equally wide. */
export function DrawerPair({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 items-start gap-4 *:min-w-0">{children}</div>;
}

export type DrawerFieldProps = {
  label: string;
  children: ReactNode;
  error?: string | undefined;
  /** The request field the error is about (`data-error` on its line). */
  errorPath?: string;
};

/** A label over a line in a field's place, e.g. while its choices load. */
export function DrawerField({ label, children, error, errorPath }: DrawerFieldProps) {
  return (
    <div className="flex flex-col gap-1.5 font-sans">
      <span className="text-label text-text-primary">{label}</span>
      {children}
      <FieldLine id={undefined} hint={undefined} error={error} errorPath={errorPath} />
    </div>
  );
}

export type DrawerMoreProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The link that opens it. */
  label: string;
  title: string;
  hideLabel: string;
  children: ReactNode;
  /** A small blue button in a row with others like it (`FormAdd`), in place of a link. */
  beside?: ReactNode;
  isButton?: boolean;
};

/** The rest of a form under one link. A press moves the focus: to its first field, or back to the link. */
export function DrawerMore({
  open,
  onOpenChange,
  label,
  title,
  hideLabel,
  children,
  beside,
  isButton = false,
}: DrawerMoreProps) {
  const hasBeside = beside !== undefined;
  const box = useRef<HTMLDivElement>(null);
  const pressed = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when it opened or closed
  useEffect(() => {
    if (!pressed.current) return;
    pressed.current = false;
    box.current
      ?.querySelector<HTMLElement>(
        "[data-more] :is(input:not([aria-hidden]), select, textarea, [role=radio]), [data-add]",
      )
      ?.focus();
  }, [open]);
  const change = (next: boolean) => {
    pressed.current = true;
    onOpenChange(next);
  };
  if (isButton && !open) {
    return (
      <div ref={box} className="flex flex-wrap gap-2">
        {beside}
        <Button data-add="" size="sm" variant="soft" icon="plus" onClick={() => change(true)}>
          {label}
        </Button>
      </div>
    );
  }
  return (
    <div ref={box} className={hasBeside ? "flex flex-col gap-5" : undefined}>
      {hasBeside ? <div className="flex flex-wrap gap-2">{beside}</div> : null}
      {open ? (
        <section className="flex flex-col gap-5 border-0 border-t border-solid border-border-default pt-5">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="m-0 text-body font-[600] text-text-primary">{title}</h3>
            <TextLink onClick={() => change(false)}>{hideLabel}</TextLink>
          </div>
          <div data-more="" className="flex flex-col gap-5">
            {children}
          </div>
        </section>
      ) : (
        <TextLink data-add="" onClick={() => change(true)}>
          <span className="flex items-center gap-2 py-1">
            <span className="flex text-fg-icon">
              <Icon name="plus" size={16} />
            </span>
            {label}
          </span>
        </TextLink>
      )}
    </div>
  );
}

export type DrawerPick = { id: string; name: string; line?: string | undefined };

const ROW =
  "flex flex-wrap items-baseline justify-between gap-x-4 py-2.5 text-body-small border-0 border-solid border-border-default";
const LIST =
  "m-0 list-none rounded-control border border-solid border-border-default px-3.5 py-1 look:in-data-dialog:rounded-sheet look:in-data-dialog:border-transparent look:in-data-dialog:bg-bg-surface";

function PickWords({ name, line }: { name: string; line: string | undefined }) {
  return (
    <>
      <span className="min-w-0 font-[500] text-text-primary wrap-anywhere">{name}</span>{" "}
      {line ? <span className="text-text-tertiary">{line}</span> : null}
    </>
  );
}

/** People with what they do now: a plain list, or one to pick with `onPick`. */
export function DrawerPicks({
  label,
  items,
  picked = null,
  onPick,
}: {
  label: string;
  items: readonly DrawerPick[];
  picked?: string | null;
  onPick?: (id: string) => void;
}) {
  if (!onPick) {
    return (
      <ul aria-label={label} className={LIST}>
        {items.map(({ id, name, line }) => (
          <li key={id} className={cn(ROW, "m-0 not-last:border-b")}>
            <PickWords name={name} line={line} />
          </li>
        ))}
      </ul>
    );
  }
  return (
    <RadioGroup
      aria-label={label}
      value={picked}
      onValueChange={(value) => onPick(value as string)}
      className={LIST}
    >
      {items.map(({ id, name, line }, index) => (
        <Radio.Root
          key={id}
          value={id}
          className={cn(
            ROW,
            // By index: Base UI puts an input after each, so none is the last child.
            index < items.length - 1 && "border-b",
            "group cursor-pointer items-center outline-none focus-visible:rounded-badge focus-visible:ring-4 focus-visible:ring-focus-ring",
          )}
        >
          <span
            aria-hidden="true"
            className="box-border size-4 shrink-0 rounded-full border border-solid border-border-strong group-data-checked:border-[5px] group-data-checked:border-fg-brand"
          />
          <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-4">
            <PickWords name={name} line={line} />
          </span>
        </Radio.Root>
      ))}
    </RadioGroup>
  );
}
