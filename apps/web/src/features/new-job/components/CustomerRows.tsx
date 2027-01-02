// Who it is for on New job: phone and name side by side, then the address, each with the customers who fit it.
import { isOddPhone, lacksStreetNumber, propertyChoices } from "@jovi/shared";
import { DrawerPair, Input, MatchList, PhoneInput } from "@jovi/ui/web";
import { useState } from "react";
import { t } from "../../../i18n";
import { AddressField } from "../../ui";
import { customerTitle, matchLine } from "../customer-search";
import { foundLine, isKnownAddress, isLastAddress } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";

/** The customers who fit what is typed, under the field that was typed in. */
export function Matches({ form, by }: { form: NewJobForm; by: "person" | "address" }) {
  const { shown, more, ...matches } = form.matches;
  const isHere = matches.by !== null && (matches.by === "address") === (by === "address");
  if (!isHere || shown.length === 0) return null;
  return (
    <div data-field="matches">
      <MatchList
        label={t("newJob.matches")}
        items={shown.map((one) => ({
          id: one.id,
          title: customerTitle(one),
          line: matchLine(one),
        }))}
        onPick={(id) => {
          const found = shown.find((one) => one.id === id);
          if (found) form.pickCustomer(found);
        }}
        more={more > 0 ? t("newJob.match.more", { count: more }) : undefined}
      />
    </div>
  );
}

export function PhoneAndName({ form }: { form: NewJobForm }) {
  const { draft, errors, customer, matches } = form;
  const nobodyBy = matches.isNobody ? matches.by : null;
  return (
    <DrawerPair>
      <div data-field="phone">
        <PhoneInput
          name="phone"
          autoComplete="off"
          label={t("newJob.phone")}
          value={draft.phone}
          onValueChange={(phone) => form.setField("phone", phone)}
          {...(nobodyBy === "phone" && { hint: t("newJob.match.nobodyPhone") })}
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
          {...(nobodyBy === "name" && { hint: t("newJob.match.nobodyName") })}
          error={errors.customerName}
          errorPath="customerName"
        />
      </div>
    </DrawerPair>
  );
}

/** Who the business knows at the typed address, for the address's own list. */
function peopleThere({ matches, pickCustomer }: NewJobForm) {
  if (matches.by !== "address") return {};
  return {
    people: matches.shown.map((one) => ({
      id: one.id,
      title: customerTitle(one),
      line: matchLine(one),
    })),
    peopleNote: matches.more > 0 ? t("newJob.match.more", { count: matches.more }) : undefined,
    onPerson: (id: string) => {
      const found = matches.shown.find((one) => one.id === id);
      if (found) pickCustomer(found);
    },
  };
}

export function Address({
  form,
  isOnePage = false,
}: {
  form: NewJobForm;
  /** New job's one page (B1034): who lives there is in the same list (B1000). Without it, `Matches` stands under it. */
  isOnePage?: boolean;
}) {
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
        isDraft
        properties={
          form.addresses.length > 1 ? form.addresses : propertyChoices(draft.address, customer)
        }
        {...(isOnePage && { placeholder: t("newJob.address") })}
        {...(form.addresses.length > 1 && { placeholder: t("newJob.address.which") })}
        {...(isOnePage && peopleThere(form))}
        onType={form.setAddress}
        onPick={form.pick}
        onFocus={() => setLeft(false)}
        onBlur={() => setLeft(true)}
        {...(isTown && { hint: t("newJob.address.noNumber") })}
        {...(!isOnePage &&
          isLastAddress(draft, customer) && { hint: t("newJob.address.lastUsed") })}
        error={errors.address}
        errorPath="address"
      />
    </div>
  );
}
