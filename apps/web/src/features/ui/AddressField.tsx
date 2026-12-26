// An address with what to pick under it: the customer's own properties first, then suggestions near the
// business (B82, B626, B620).
import type { CustomerProperty } from "@jovi/shared";
import { Input, type InputProps } from "@jovi/ui/web";
import type { CSSProperties, MouseEvent } from "react";
import { t } from "../../i18n";
import { useSuggestions } from "./address-suggest";
import { text } from "./styles";

export type AddressPick = { text: string; placeId: string };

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

export function AddressField({
  businessId,
  value,
  isKnown,
  properties = [],
  onType,
  onPick,
  ...input
}: Omit<InputProps, "value" | "onChange"> & {
  businessId: string;
  value: string;
  /** Picked or saved: nothing is suggested for it. */
  isKnown: boolean;
  properties?: readonly CustomerProperty[];
  onType: (address: string) => void;
  onPick: (pick: AddressPick) => void;
}) {
  const { suggestions, isOff } = useSuggestions(businessId, value, isKnown);
  return (
    <div>
      <Input
        {...input}
        {...(isOff && !input.hint && { hint: t("newJob.address.off") })}
        autoComplete="off"
        value={value}
        onChange={(event) => onType(event.target.value)}
      />
      <Properties choices={properties} onPick={onType} />
      {suggestions.length > 0 ? (
        <ul aria-label={t("newJob.address.suggestions")} style={listStyle}>
          {suggestions.map(({ placeId, mainText, secondaryText }) => {
            const full = secondaryText ? `${mainText}, ${secondaryText}` : mainText;
            return (
              <li key={placeId}>
                <button
                  type="button"
                  data-place={placeId}
                  onMouseDown={keepField}
                  onClick={() => onPick({ text: full, placeId })}
                  style={choiceStyle}
                >
                  {full}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
