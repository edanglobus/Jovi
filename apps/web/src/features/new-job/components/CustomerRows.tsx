// The first rows of New job: phone and name side by side, then the address with its suggestions.
import { isOddPhone, lacksStreetNumber, propertyChoices } from "@jovi/shared";
import { DrawerPair, Input, PhoneInput } from "@jovi/ui/web";
import { useState } from "react";
import { t } from "../../../i18n";
import { AddressField } from "../../ui";
import { foundLine, isKnownAddress, isLastAddress } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";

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
  const { businessId, draft, errors, customer } = form;
  const [isLeft, setLeft] = useState(true);
  const isTown = (isLeft || draft.picked !== null) && lacksStreetNumber(draft.address);
  return (
    <div data-field="address">
      <AddressField
        name="address"
        label={t("newJob.address")}
        businessId={businessId}
        value={draft.address}
        isKnown={isKnownAddress(draft, customer)}
        properties={propertyChoices(draft.address, customer)}
        onType={form.setAddress}
        onPick={form.pick}
        onFocus={() => setLeft(false)}
        onBlur={() => setLeft(true)}
        {...(isTown && { hint: t("newJob.address.noNumber") })}
        {...(isLastAddress(draft, customer) && { hint: t("newJob.address.lastUsed") })}
        error={errors.address}
        errorPath="address"
      />
    </div>
  );
}
