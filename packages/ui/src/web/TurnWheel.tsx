// Web TurnWheel (design/v4/servlex-look/new-job-and-who-goes, 4): the phone's lists that turn beside each other, as
// hour, minutes and AM or PM. The mouse wheel, a finger, a press or the arrow keys turn one.
import { Fragment, type KeyboardEvent, useEffect, useLayoutEffect, useRef } from "react";
import { cn } from "./cn";

export type WheelColumn = {
  id: string;
  /** Read aloud: "Hour". */
  label: string;
  /** In their order; no two the same. */
  values: readonly string[];
  picked: string;
  onPick: (value: string) => void;
  /** Stands between it and the next one (":"). */
  join?: string;
};

const ROW = 32;
/** The list stands still: what is in the middle is picked. */
const REST = 120;
/** As in every number field: up is more. */
const KEYS: Record<string, number> = { ArrowDown: -1, ArrowUp: 1, PageDown: -3, PageUp: 3 };

export function TurnWheel({ columns }: { columns: readonly WheelColumn[] }) {
  return (
    <div className="rounded-sheet bg-bg-surface p-2 font-sans">
      <div className="relative flex justify-center gap-2">
        <span
          aria-hidden="true"
          className="absolute inset-x-0 rounded-control bg-bg-selected"
          style={{ insetBlockStart: ROW, blockSize: ROW }}
        />
        {columns.map(({ join, ...column }) => (
          <Fragment key={column.id}>
            <Column {...column} />
            {join ? (
              <span
                aria-hidden="true"
                className="relative flex w-0 items-center justify-center text-title text-text-primary"
              >
                {join}
              </span>
            ) : null}
          </Fragment>
        ))}
      </div>
    </div>
  );
}

function Column({ label, values, picked, onPick }: Omit<WheelColumn, "id" | "join">) {
  const list = useRef<HTMLDivElement>(null);
  const at = Math.max(0, values.indexOf(picked));
  const drawn = useRef(false);
  const rest = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(rest.current), []);
  useLayoutEffect(() => {
    const top = at * ROW;
    const box = list.current;
    if (box && Math.round(box.scrollTop / ROW) !== at)
      box.scrollTo?.({ top, behavior: drawn.current ? "smooth" : "instant" });
    drawn.current = true;
  }, [at]);
  const turn = (to: number) => {
    const value = values[Math.max(0, Math.min(values.length - 1, to))];
    if (value !== undefined && value !== picked) onPick(value);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const step = KEYS[event.key];
    if (step === undefined) return;
    event.preventDefault();
    turn(at + step);
  };
  return (
    <div
      ref={list}
      role="spinbutton"
      tabIndex={0}
      aria-label={label}
      aria-valuenow={at}
      aria-valuemin={0}
      aria-valuemax={values.length - 1}
      aria-valuetext={picked}
      onKeyDown={onKeyDown}
      onScroll={({ currentTarget }) => {
        clearTimeout(rest.current);
        rest.current = setTimeout(() => turn(Math.round(currentTarget.scrollTop / ROW)), REST);
      }}
      style={{ blockSize: ROW * 3, paddingBlock: ROW }}
      className="relative box-border w-18 snap-y snap-mandatory overflow-y-auto rounded-control outline-none [scrollbar-width:none] focus-visible:ring-2 focus-visible:ring-border-brand"
    >
      {values.map((value, index) => (
        // The column has the keys and the name: this is for the mouse.
        // biome-ignore lint/a11y/useKeyWithClickEvents: as above
        <div
          key={value}
          aria-hidden="true"
          data-value={value}
          onClick={() => turn(index)}
          style={{ blockSize: ROW }}
          className={cn(
            "flex cursor-pointer snap-center items-center justify-center text-title tabular-nums",
            index === at ? "text-text-primary" : "font-[400] text-text-tertiary",
          )}
        >
          {value}
        </div>
      ))}
    </div>
  );
}
