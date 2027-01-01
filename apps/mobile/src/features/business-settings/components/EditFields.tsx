// The fields of the edit pages with no picture of their own (B476): name and phone, address, Google
// reviews and time zone. Words, values and errors come from ../edit.ts.
import { BUSINESS_NAME_MAX_LENGTH, type GooglePlace } from "@jovi/shared";
import { Button, FieldCard, FormNote, GroupCard, Input, ListRow, PhoneInput } from "@jovi/ui";
import { t } from "../../../i18n";
import type { FieldErrors, ReadyView, Typed } from "../edit";

export type FieldsProps<Part extends ReadyView["part"]> = {
  view: ReadyView<Part>;
  onChange: (values: Typed) => void;
};

const errorOf = (errors: FieldErrors, field: keyof FieldErrors) => {
  const error = errors[field];
  return error ? { error } : {};
};

export function ContactFields({ view, onChange }: FieldsProps<"contact">) {
  const { values, errors, locked } = view;
  return (
    <FieldCard>
      <Input
        label={t("businessSettings.contact.name")}
        value={values.name}
        maxLength={BUSINESS_NAME_MAX_LENGTH}
        autoCapitalize="words"
        disabled={locked}
        onChangeText={(name) => onChange({ name })}
        {...errorOf(errors, "name")}
      />
      <PhoneInput
        label={t("businessSettings.contact.phone")}
        value={values.phone}
        disabled={locked}
        onChangeText={(phone) => onChange({ phone })}
        {...errorOf(errors, "phone")}
      />
    </FieldCard>
  );
}

// The lengths are the contract's.
const ADDRESS_FIELDS = [
  { field: "street", maxLength: 200, autoComplete: "address-line1" },
  { field: "unit", maxLength: 50, autoComplete: "address-line2" },
  { field: "city", maxLength: 100, autoComplete: "postal-address-locality" },
  { field: "region", maxLength: 100, autoComplete: "postal-address-region" },
  { field: "postalCode", maxLength: 20, autoComplete: "postal-code" },
] as const;

export function AddressFields({ view, onChange }: FieldsProps<"address">) {
  const { values, errors, locked } = view;
  return (
    <FieldCard>
      {ADDRESS_FIELDS.map(({ field, maxLength, autoComplete }) => (
        <Input
          key={field}
          label={t(`businessSettings.address.${field}`)}
          value={values[field]}
          maxLength={maxLength}
          autoComplete={autoComplete}
          autoCapitalize={field === "region" ? "characters" : "words"}
          disabled={locked}
          onChangeText={(text) => onChange({ [field]: text })}
          {...errorOf(errors, field)}
        />
      ))}
    </FieldCard>
  );
}

export function ReviewsFields({ view, onChange }: FieldsProps<"reviews">) {
  const { values, errors, locked, cards, searchLine } = view;
  const pick = ({ placeId, name, address }: GooglePlace) =>
    onChange({ googlePlace: { placeId, name, address } });
  return (
    <>
      <Input
        label={t("businessSettings.reviews.search")}
        icon="search"
        value={values.search}
        maxLength={200}
        autoCorrect={false}
        disabled={locked}
        onChangeText={(search) => onChange({ search })}
      />
      {searchLine ? <FormNote announce>{searchLine}</FormNote> : null}
      {cards.length > 0 ? (
        <GroupCard role="radiogroup" aria-label={view.title}>
          {cards.map((card) => (
            <ListRow
              key={card.placeId}
              title={card.name}
              {...(card.address && { line: card.address })}
              picked={card.picked}
              disabled={locked}
              onPress={() => pick(card)}
            />
          ))}
        </GroupCard>
      ) : null}
      {errors.googlePlace ? <FormNote tone="error">{errors.googlePlace}</FormNote> : null}
      {values.googlePlace ? (
        <Button
          variant="tertiary"
          disabled={locked}
          onPress={() => onChange({ googlePlace: null })}
        >
          {t("businessSettings.reviews.remove")}
        </Button>
      ) : null}
    </>
  );
}

/** Who keeps the tax (B720). */
export function TaxFields({ view, onChange }: FieldsProps<"tax">) {
  return (
    <GroupCard role="radiogroup" aria-label={view.title}>
      {view.keepers.map(({ techSharesTax, name, line, picked }) => (
        <ListRow
          key={name}
          title={name}
          line={line}
          picked={picked}
          disabled={view.locked}
          onPress={() => onChange({ techSharesTax })}
        />
      ))}
    </GroupCard>
  );
}

export function ZoneFields({ view, onChange }: FieldsProps<"time-zone">) {
  return (
    <GroupCard role="radiogroup" aria-label={view.title}>
      {view.zones.map(({ timeZone, name, city, picked }) => (
        <ListRow
          key={timeZone}
          title={name}
          {...(city !== name && { line: city })}
          picked={picked}
          disabled={view.locked}
          onPress={() => onChange({ timeZone })}
        />
      ))}
    </GroupCard>
  );
}
