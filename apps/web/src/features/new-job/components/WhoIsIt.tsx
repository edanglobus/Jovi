// Who it is for in the new look: phone, name and address as fields of their own, in any order (B998), each finding
// who the business knows, then a card with what it knows of them. Each field is a box with its icon (B1000).
import {
  businessClock,
  type CustomerLookup,
  DEFAULT_LOCALE,
  firstNameOf,
  formatDay,
  isOddPhone,
} from "@jovi/shared";
import {
  DrawerPair,
  FieldBox,
  FindField,
  FormCard,
  FormCardRow,
  FormWarning,
  TextLink,
} from "@jovi/ui/web";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { t } from "../../../i18n";
import { dayName, jobHref, phoneText, timeText, useNow } from "../../ui";
import { openJobQuery } from "../api";
import { customerTitle, matchLine } from "../customer-search";
import { foundLine, lookupPhone } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import { Address, Matches } from "./CustomerRows";
import { LatestCustomers } from "./LatestCustomers";

const NEW = "new";

type Props = { form: NewJobForm };

/** What both fields list once something is typed: who fits, with someone new always first. */
function useFound(form: NewJobForm) {
  const { canLookup, matches } = form;
  const found = matches.by === "address" ? [] : matches.shown;
  return {
    listLabel: t("newJob.matches"),
    note: matches.more > 0 ? t("newJob.match.more", { count: matches.more }) : undefined,
    itemsFor: (typed: string) => {
      if (!canLookup || typed.trim() === "") return [];
      const someoneNew = {
        id: NEW,
        icon: "plus" as const,
        title: t("newJob.find.newNamed", { typed: typed.trim() }),
      };
      return [
        someoneNew,
        ...found.map((one) => ({ id: one.id, title: customerTitle(one), line: matchLine(one) })),
      ];
    },
    pick: (id: string) => {
      const one = found.find((customer) => customer.id === id);
      if (one) form.pickCustomer(one);
      return one !== undefined;
    },
  };
}

/** Phone and Name, each a field that finds who the business knows. */
function FindPhoneAndName({ form }: Props) {
  const { draft, errors, customer } = form;
  const found = useFound(form);
  const pair = useRef<HTMLDivElement>(null);
  const isWhole = lookupPhone(draft.phone) !== null;
  const onPick = (id: string) => {
    if (found.pick(id)) return;
    // Someone new: on to what is still to be said.
    const next = !isWhole ? "phone" : draft.customerName === "" ? "customerName" : "address";
    pair.current?.closest("[data-who]")?.querySelector<HTMLElement>(`[name="${next}"]`)?.focus();
  };
  const list = { isPlain: true, listLabel: found.listLabel, note: found.note, onPick };
  const phoneHint = isOddPhone(draft.phone)
    ? t("newJob.phone.odd")
    : customer
      ? foundLine(customer)
      : undefined;
  return (
    <div ref={pair}>
      <DrawerPair>
        <div data-field="phone">
          <FieldBox icon="phone" isDone={isWhole}>
            <FindField
              {...list}
              name="phone"
              isPhone
              label={t("newJob.phone")}
              value={draft.phone}
              onValueChange={(phone) => form.setField("phone", phone)}
              // A whole number that a customer has is that customer already.
              items={customer ? [] : found.itemsFor(draft.phone)}
              hint={phoneHint}
              error={errors.phone}
              errorPath="phone"
              placeholder={t("newJob.phone.example")}
            />
          </FieldBox>
        </div>
        <div data-field="customerName">
          <FieldBox icon="user" isDone={draft.customerName.trim().length > 1}>
            <FindField
              {...list}
              name="customerName"
              label={t("newJob.name")}
              value={draft.customerName}
              onValueChange={(name) => form.setField("customerName", name)}
              // Nobody to look for once the number is whole.
              items={customer || isWhole ? [] : found.itemsFor(draft.customerName)}
              error={errors.customerName}
              errorPath="customerName"
              placeholder={t("newJob.name.example")}
            />
          </FieldBox>
        </div>
      </DrawerPair>
    </div>
  );
}

function Fields({ form, onSomeoneElse }: Props & { onSomeoneElse: (() => void) | null }) {
  return (
    <>
      <FindPhoneAndName form={form} />
      <AddressBox form={form} />
      <Matches form={form} by="address" />
      {onSomeoneElse ? (
        <div>
          <TextLink onClick={onSomeoneElse}>{t("newJob.find.someoneElse")}</TextLink>
        </div>
      ) : (
        <LatestCustomers form={form} label={t("newJob.lately")} />
      )}
    </>
  );
}

const AddressBox = ({ form }: Props) => (
  <FieldBox icon="map" isDone={form.draft.picked !== null}>
    <Address form={form} placeholder={t("newJob.address.example")} />
  </FieldBox>
);

/** What the business knows, in one row: who, their number and where. */
function Known({
  form,
  customer,
  onChange,
}: Props & { customer: CustomerLookup; onChange: () => void }) {
  const { draft, errors, addresses } = form;
  const [isTouched, setTouched] = useState(false);
  // Typed by hand, several to pick from or a problem: then the address is a field. Once touched it stays one:
  // picking one of theirs must not take it away under the person's hands.
  const isField =
    isTouched ||
    !draft.filled.includes("address") ||
    Boolean(errors.address) ||
    addresses.length > 1;
  const touched =
    <T,>(then: (value: T) => void) =>
    (value: T) => {
      setTouched(true);
      then(value);
    };
  const kept = { ...form, setAddress: touched(form.setAddress), pick: touched(form.pick) };
  return (
    <>
      <div data-field="customer">
        <FormCard>
          <FormCardRow
            title={draft.customerName || customerTitle(customer)}
            person={draft.customerName || customerTitle(customer)}
            lines={[
              phoneText(customer.phone),
              isField ? "" : draft.address,
              foundLine(customer),
            ].filter((part) => part !== "")}
            action={
              <TextLink aria-label={t("newJob.find.changeCustomer")} onClick={onChange}>
                {t("newJob.find.change")}
              </TextLink>
            }
          />
        </FormCard>
      </div>
      <OpenJob form={form} customer={customer} />
      {isField ? <AddressBox form={kept} /> : null}
    </>
  );
}

/** They may already have one on the way: said before a second is made. */
function OpenJob({ form, customer }: Props & { customer: CustomerLookup }) {
  const { businessId, zone } = form;
  const { data: job } = useQuery(openJobQuery(businessId, customer.id));
  const now = useNow();
  if (!job || !zone.timeZone) return null;
  const start = new Date(job.start);
  const startDay = businessClock(start, zone.timeZone).day;
  const day = dayName(startDay, now, zone.timeZone);
  // "today at", "tomorrow at", "Fri, Jan 8 at".
  const isNear = day !== formatDay(startDay, DEFAULT_LOCALE);
  return (
    <FormWarning
      action={
        // In its own tab: what is typed here stays.
        <TextLink href={jobHref(job.id, businessId)} target="_blank" className="font-[600]">
          {t("newJob.find.openIt")}
        </TextLink>
      }
    >
      {t("newJob.find.hasJob", {
        name: firstNameOf(customerTitle(customer)),
        day: isNear ? day.toLowerCase() : day,
        time: timeText(start, zone.timeZone),
      })}
    </FormWarning>
  );
}

/** The part changed under the person's hands: the focus goes into the new one, never back to the page. */
function useFocusKept(part: string) {
  const box = useRef<HTMLDivElement>(null);
  const shown = useRef(part);
  useEffect(() => {
    if (shown.current === part) return;
    // A moment later: a known customer's address is filled in right after they show.
    const timer = setTimeout(() => {
      shown.current = part;
      const at = document.activeElement;
      if (at && at !== document.body && !at.matches('[role="dialog"]')) return;
      const fields = [...(box.current?.querySelectorAll<HTMLInputElement>("input") ?? [])];
      (
        fields.find((one) => one.value === "") ??
        fields[0] ??
        box.current?.querySelector("button")
      )?.focus();
    }, 0);
    return () => clearTimeout(timer);
  }, [part]);
  return box;
}

export function WhoIsIt({ form }: Props) {
  const { customer } = form;
  // Theirs are read by the number: without a name the card would have nothing to say.
  const known = customer?.name ? customer : null;
  // Whose card Change opened; another saved customer gets a card of their own.
  const [changing, setChanging] = useState<string | null>(null);
  const isChanging = changing !== null && known?.id === changing;
  const part = known && !isChanging ? "known" : "fields";
  const box = useFocusKept(part);
  const someoneElse = () => {
    form.clearCustomer();
    setChanging(null);
    box.current?.querySelector<HTMLElement>('[name="phone"]')?.focus();
  };
  return (
    <section
      ref={box}
      data-who
      aria-label={t("newJob.find.label")}
      style={{ display: "grid", gap: "var(--space-md)" }}
    >
      {known && part === "known" ? (
        <Known form={form} customer={known} onChange={() => setChanging(known.id)} />
      ) : (
        <Fields form={form} onSomeoneElse={known ? someoneElse : null} />
      )}
    </section>
  );
}
