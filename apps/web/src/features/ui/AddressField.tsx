// An address with what to pick under it: the customer's own properties first, then suggestions near the
// business (B82, B626, B620).
import {
  type AddressSuggestion,
  type CustomerProperty,
  pickedAddress,
  withUnit,
} from "@jovi/shared";
import { cn, FLOAT_SHADOW, Icon, Input, type InputProps } from "@jovi/ui/web";
import {
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { t } from "../../i18n";
import { useSuggestions } from "./address-suggest";
import { text } from "./styles";

export type AddressPick = { text: string; placeId: string };

/** Somebody the business knows at the typed address. */
export type AddressPerson = { id: string; title: string; line: string };

/** One row of the list: who lives there comes before the addresses. */
type Row = { id: string; main: string; rest: string; place?: AddressSuggestion };

const rowsOf = (people: readonly AddressPerson[], places: readonly AddressSuggestion[]): Row[] => [
  ...people.map(({ id, title, line }) => ({ id, main: title, rest: line })),
  ...places.map((place) => ({
    id: place.placeId,
    main: place.mainText,
    rest: place.secondaryText ?? "",
    place,
  })),
];

const listStyle: CSSProperties = {
  listStyle: "none",
  margin: "var(--space-xs) 0 0",
  padding: "var(--space-xs) 0",
  border: "1px solid var(--color-separator)",
  borderRadius: "var(--radius-sm)",
};
const choiceStyle: CSSProperties = {
  ...text("footnote"),
  margin: 0,
  inlineSize: "100%",
  textAlign: "start",
  padding: "var(--space-sm) var(--space-md)",
  border: "none",
  background: "var(--color-surface)",
  color: "var(--color-ink)",
  cursor: "pointer",
};

/** Keeps the field while a row is pressed: a hint that shows when it is left would move the list under the press. */
const keepField = (event: MouseEvent) => event.preventDefault();

/** The customer's properties to pick from, by their names. */
function Properties({
  choices,
  onPick,
}: {
  choices: readonly CustomerProperty[];
  onPick: (address: string) => void;
}) {
  if (choices.length === 0) return null;
  return (
    <ul aria-label={t("ui.address.properties")} style={listStyle}>
      {choices.map(({ label, address }) => (
        <li key={`${label} ${address}`}>
          <button
            type="button"
            onMouseDown={keepField}
            onClick={() => onPick(address)}
            style={choiceStyle}
          >
            {label ? t("ui.address.property", { label, address }) : address}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** One row: the street or the name in strong text, then the rest. A person has an icon. */
function Suggestion({
  id,
  row: { main, rest, place },
  isActive,
  onPick,
}: {
  id: string;
  row: Row;
  isActive: boolean;
  onPick: () => void;
}) {
  return (
    <button
      id={id}
      type="button"
      role="option"
      aria-selected={isActive}
      // The arrows reach it from the field.
      tabIndex={-1}
      data-place={place?.placeId}
      onMouseDown={keepField}
      onClick={onPick}
      className={cn(
        "m-0 box-border flex min-h-11 w-full cursor-pointer flex-wrap items-baseline gap-x-2 border-0 px-3.5 py-2.5 text-start font-sans text-body-small hover:bg-bg-hover",
        isActive ? "bg-bg-hover" : "bg-transparent",
      )}
    >
      {place ? null : (
        <span aria-hidden="true" className="flex self-center text-fg-icon">
          <Icon name="user" size={16} />
        </span>
      )}
      <span className="min-w-0 font-[500] text-text-primary wrap-anywhere">
        {main}
        {rest ? "," : null}
      </span>
      {rest ? <span className="text-text-tertiary">{` ${rest}`}</span> : null}
    </button>
  );
}

/** Which row the arrows are on, and if the list is open. */
function useListKeys(rows: readonly Row[], onChoose: (row: Row) => void) {
  const [isOpen, setOpen] = useState(true);
  // By its id: the rows may change under it while the next answer comes.
  const [activeId, setActiveId] = useState<string | null>(null);
  const isShown = isOpen && rows.length > 0;
  const at = rows.findIndex(({ id }) => id === activeId);
  const show = (open: boolean) => {
    setOpen(open);
    setActiveId(null);
  };
  const moveTo = (next: number) => {
    setOpen(true);
    setActiveId(rows.at(next % rows.length)?.id ?? null);
  };
  const active = rows[at];
  const keys: Record<string, (() => void) | undefined> = {
    ArrowDown: () => moveTo(at + 1),
    ArrowUp: () => moveTo(at <= 0 ? -1 : at - 1),
    ...(isShown && {
      Enter: active && (() => onChoose(active)),
      Escape: () => show(false),
    }),
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // While letters are put together (Hebrew marks, Asian scripts) the keys are the keyboard's own.
    const act = rows.length > 0 && !event.nativeEvent.isComposing ? keys[event.key] : undefined;
    if (!act) return;
    event.preventDefault();
    // Escape closes the list, not the panel around it.
    event.stopPropagation();
    event.nativeEvent.stopImmediatePropagation();
    act();
  };
  return { isShown, active: at, show, onKeyDown };
}

export function AddressField({
  businessId,
  value,
  isKnown,
  isDraft = false,
  properties = [],
  people = [],
  peopleNote,
  onPerson,
  onType,
  onPick,
  onFocus,
  onBlur,
  ...input
}: Omit<InputProps, "value" | "onChange" | "onKeyDown"> & {
  businessId: string;
  value: string;
  /** Picked or saved: nothing is suggested for it. */
  isKnown: boolean;
  /** It can open with an address typed by hand, which is searched when the field is pressed. */
  isDraft?: boolean;
  properties?: readonly CustomerProperty[];
  /** Who the business knows there, first in the same list. */
  people?: readonly AddressPerson[];
  /** Under the rows: there are more people. */
  peopleNote?: string | undefined;
  onPerson?: (id: string) => void;
  onType: (address: string) => void;
  /** Called again with the full address once it is read, unless the text was changed since. */
  onPick: (pick: AddressPick) => void;
}) {
  // A street with its typed number has no place to send, but it was picked: no more rows for it.
  const [numbered, setNumbered] = useState<string | null>(null);
  const { suggestions, trouble, start, readFull } = useSuggestions(
    businessId,
    value,
    isKnown || value === numbered,
  );
  const listId = useId();
  const idOf = (at: number) => `${listId}-${at}`;
  // The full address comes later: it goes to the form as it is then.
  const now = useRef({ value, onPick });
  useEffect(() => {
    now.current = { value, onPick };
  });
  // A form that was sent or closed must not get the late address: it would bring its draft back.
  const isMounted = useRef(true);
  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  async function pick(place: AddressSuggestion) {
    const { text, unit, isWhole } = pickedAddress(value, place);
    if (!isWhole) {
      setNumbered(text);
      onType(text);
      return;
    }
    const { placeId } = place;
    onPick({ text, placeId });
    const full = await readFull(placeId, value);
    if (full && isMounted.current && now.current.value === text) {
      now.current.onPick({ text: withUnit(full, unit), placeId });
    }
  }
  const choose = ({ id, place }: Row) => {
    if (place) void pick(place);
    else onPerson?.(id);
  };
  const rows = rowsOf(people, suggestions);
  const list = useListKeys(rows, choose);

  return (
    <div>
      <div className="relative">
        <Input
          {...input}
          // Somebody is known there: the address is fine.
          {...(trouble &&
            people.length === 0 &&
            !input.hint && { hint: t(`newJob.address.${trouble}`) })}
          autoComplete="off"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={list.isShown}
          aria-controls={list.isShown ? listId : undefined}
          aria-activedescendant={list.isShown && list.active >= 0 ? idOf(list.active) : undefined}
          value={value}
          onChange={(event) => {
            list.show(true);
            onType(event.target.value);
          }}
          onKeyDown={list.onKeyDown}
          onFocus={(event) => {
            if (isDraft) start();
            onFocus?.(event);
          }}
          onBlur={(event) => {
            list.show(false);
            onBlur?.(event);
          }}
        />
        {list.isShown ? (
          <div
            // Over the page, so nothing under the field moves.
            className={cn(
              "absolute inset-x-0 top-full z-10 mt-1.5 overflow-clip rounded-control border border-solid border-border-default bg-bg-surface",
              FLOAT_SHADOW,
            )}
          >
            <div id={listId} role="listbox" aria-label={t("newJob.address.suggestions")}>
              {rows.map((row, at) => (
                <Suggestion
                  key={row.id}
                  id={idOf(at)}
                  row={row}
                  isActive={at === list.active}
                  onPick={() => choose(row)}
                />
              ))}
            </div>
            {peopleNote ? (
              <p className="m-0 px-3.5 py-2 text-body-small text-text-tertiary">{peopleNote}</p>
            ) : null}
          </div>
        ) : null}
      </div>
      <Properties choices={properties} onPick={onType} />
    </div>
  );
}
