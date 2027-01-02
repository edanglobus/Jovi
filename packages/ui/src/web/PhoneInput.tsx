// Web PhoneInput (B621): Input that writes a US number as 718-555-0142 while it is typed or pasted.
// With `countries` the country's code stands before the number: the browser's own list, so keys work.
import { joinPhone, PHONE_COUNTRIES, phoneCountryOf, splitPhone, typedPhone } from "@jovi/shared";
import { cn } from "./cn";
import { useFieldLook } from "./FieldCard";
import { Icon } from "./Icon";
import { Input, type InputProps } from "./Input";

export type PhoneInputProps = Omit<
  InputProps,
  "type" | "inputMode" | "onChange" | "value" | "before"
> & {
  value: string;
  onValueChange: (value: string) => void;
  /** Numbers of every country. The value then may be "+972 50-123-4567"; a US one has no code. */
  countries?: { label: string };
};

const digitsIn = (text: string) => text.replace(/\D/g, "").length;

/** The place in `text` right after its first `count` digits. */
function placeAfterDigits(text: string, count: number): number {
  let place = 0;
  for (let left = count; left > 0 && place < text.length; place++) {
    if (/\d/.test(text.charAt(place))) left--;
  }
  return place;
}

/** Shapes the field's text; the caret stays after the same digit, so a change in the middle is safe. */
function shape(field: HTMLInputElement, shown: (typed: string) => string): string {
  const typed = field.value;
  const text = shown(typed);
  if (text === typed) return text;
  const caret = field.selectionStart ?? typed.length;
  // A pasted country code goes away: count the digits after the caret, they all stay.
  const after = digitsIn(typed.slice(caret));
  // The field itself, before React draws: a later write would send the caret to the end.
  field.value = text;
  const place = after === 0 ? text.length : placeAfterDigits(text, digitsIn(text) - after);
  field.setSelectionRange(place, place);
  return text;
}

/** A US number as it is written, in the field and as the answer. */
export const shapePhone = (field: HTMLInputElement): string => shape(field, typedPhone);

type CodeSelectProps = {
  code: string;
  label: string;
  disabled: boolean;
  onPick: (code: string) => void;
};

// Made once: a key typed in the field must not draw the long list again.
const COUNTRY_OPTIONS = PHONE_COUNTRIES.map((country) => (
  <option key={country.name} value={country.name}>
    {`${country.name} (+${country.code})`}
  </option>
));

/** Shows only the code; the browser's list over it, unseen, has the names. */
function CodeSelect({ code, label, disabled, onPick }: CodeSelectProps) {
  const { isRow } = useFieldLook();
  return (
    <span
      className={cn(
        "relative flex flex-1 items-center justify-between focus-within:ring-2 focus-within:ring-border-brand",
        isRow
          ? "gap-1 rounded-control pe-1"
          : "my-px ms-px rounded-s-control border-0 border-e border-solid border-border-default ps-3 pe-2",
      )}
    >
      <span aria-hidden="true" className="text-body-small text-text-primary">
        {`+${code}`}
      </span>
      <span aria-hidden="true" className="flex rotate-90 text-fg-icon rtl:-rotate-90">
        <Icon name="chevron-forward" size={14} />
      </span>
      <select
        aria-label={label}
        value={phoneCountryOf(code)?.name}
        disabled={disabled}
        className="absolute inset-0 m-0 w-full cursor-pointer border-0 text-body-small opacity-0 disabled:cursor-default"
        onChange={(event) => {
          const name = event.target.value;
          onPick(PHONE_COUNTRIES.find((country) => country.name === name)?.code ?? code);
        }}
      >
        {COUNTRY_OPTIONS}
      </select>
    </span>
  );
}

function AnyCountry({
  onValueChange,
  countries,
  value,
  ...props
}: PhoneInputProps & { countries: { label: string } }) {
  const { code, number } = splitPhone(value);
  return (
    <Input
      {...props}
      type="tel"
      inputMode="tel"
      value={number}
      onChange={(event) => {
        const text = joinPhone(code, event.currentTarget.value);
        shape(event.currentTarget, () => splitPhone(text).number);
        onValueChange(text);
      }}
      before={
        <CodeSelect
          code={code}
          label={countries.label}
          disabled={props.disabled ?? false}
          onPick={(picked) => onValueChange(joinPhone(picked, number))}
        />
      }
    />
  );
}

export function PhoneInput({ onValueChange, countries, ...props }: PhoneInputProps) {
  if (countries) {
    return <AnyCountry {...props} onValueChange={onValueChange} countries={countries} />;
  }
  return (
    <Input
      {...props}
      type="tel"
      inputMode="tel"
      onChange={(event) => onValueChange(shapePhone(event.currentTarget))}
    />
  );
}
