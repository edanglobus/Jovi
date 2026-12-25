// The first rows of New job: phone and name side by side, then the address with its suggestions.
import { isOddPhone, lacksStreetNumber } from "@jovi/shared";
import { DrawerPair, Input, PhoneInput } from "@jovi/ui/web";
import { useState } from "react";
import { t } from "../../../i18n";
import { foundLine, isLastAddress } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import { suggestion, suggestionList } from "./looks";

export function PhoneAndName({ form }: { form: NewJobForm }) {
  const { draft, errors, customer } = form;
  return (
    <DrawerPair>
      <div data-field="phone">
        <PhoneInput
          name="phone"
          autoComplete="off"
          label={t("newJob.phone")}
          value={draft.phone}
          onValueChange={(phone) => form.setField("phone", phone)}
          {...(isOddPhone(draft.phone) && { hint: t("newJob.phone.odd") })}
          {...(customer && { hint: foundLine(customer) })}
          error={errors.phone}
          errorPath="phone"
        />
      </div>
      <div data-field="customerName">
        <Input
          name="customerName"
          autoComplete="off"
          label={t("newJob.name")}
          value={draft.customerName}
          onChange={(event) => form.setField("customerName", event.target.value)}
          error={errors.customerName}
          errorPath="customerName"
        />
      </div>
    </DrawerPair>
  );
}

export function Address({ form }: { form: NewJobForm }) {
  const { draft, errors, customer, suggestions } = form;
  const [isLeft, setLeft] = useState(true);
  const isTown = (isLeft || draft.picked !== null) && lacksStreetNumber(draft.address);
  return (
    <div data-field="address">
      <Input
        name="address"
        autoComplete="off"
        label={t("newJob.address")}
        value={draft.address}
        onChange={(event) => form.setAddress(event.target.value)}
        onFocus={() => setLeft(false)}
        onBlur={() => setLeft(true)}
        {...(isTown && { hint: t("newJob.address.noNumber") })}
        {...(isLastAddress(draft, customer) && { hint: t("newJob.address.lastUsed") })}
        error={errors.address}
        errorPath="address"
      />
      {suggestions.length > 0 ? (
        <ul aria-label={t("newJob.address.suggestions")} style={suggestionList}>
          {suggestions.map((one) => {
            const full = one.secondaryText ? `${one.mainText}, ${one.secondaryText}` : one.mainText;
            return (
              <li key={one.placeId}>
                <button
                  type="button"
                  data-place={one.placeId}
                  // Keeps the field: a hint that shows when it is left would move the list under the press.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => form.pick({ text: full, placeId: one.placeId })}
                  style={suggestion}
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
