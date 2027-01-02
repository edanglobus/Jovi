// Who it is for on New job's one page (B1034): phone, name and address as rows of one group, in any order. Who fits
// lies over the page, and the one line under the group says what the business knows of them, so nothing moves.
import {
  businessClock,
  type CustomerLookup,
  DEFAULT_LOCALE,
  firstNameOf,
  formatDay,
} from "@jovi/shared";
import { FieldGroup, FindField, FormWarning, IconField, TextLink } from "@jovi/ui/web";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { t } from "../../../i18n";
import { dayName, jobHref, timeText, useNow } from "../../ui";
import { openJobQuery } from "../api";
import { customerTitle, matchLine } from "../customer-search";
import { foundLine, lookupPhone } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import { phoneTrouble } from "../page";
import { Address } from "./CustomerRows";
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

export function WhoIsIt({ form }: Props) {
  const { draft, errors, customer } = form;
  const found = useFound(form);
  const box = useRef<HTMLElement>(null);
  // Said once they are done with the field, not while they type.
  const [isTyping, setTyping] = useState(false);
  const isWhole = lookupPhone(draft.phone) !== null;
  const onPick = (id: string) => {
    if (found.pick(id)) return;
    // Someone new: on to what is still to be said.
    const next = !isWhole ? "phone" : draft.customerName === "" ? "customerName" : "address";
    box.current?.querySelector<HTMLElement>(`[name="${next}"]`)?.focus();
  };
  const list = { isPlain: true, listLabel: found.listLabel, note: found.note, onPick };
  return (
    <section
      ref={box}
      data-who
      aria-label={t("newJob.find.label")}
      style={{ display: "grid", gap: "var(--space-sm)" }}
    >
      <FieldGroup>
        <IconField key="phone" icon="phone">
          <div data-field="phone">
            <FindField
              {...list}
              name="phone"
              isPhone
              onFocusChange={setTyping}
              label={t("newJob.phone")}
              placeholder={t("newJob.phone")}
              value={draft.phone}
              onValueChange={(phone) => form.setField("phone", phone)}
              // A whole number that a customer has is that customer already.
              items={customer ? [] : found.itemsFor(draft.phone)}
              error={errors.phone ?? (isTyping ? undefined : phoneTrouble(draft.phone))}
              errorPath="phone"
            />
          </div>
        </IconField>
        <IconField key="name" icon="user">
          <div data-field="customerName">
            <FindField
              {...list}
              name="customerName"
              label={t("newJob.name")}
              placeholder={t("newJob.name")}
              value={draft.customerName}
              onValueChange={(name) => form.setField("customerName", name)}
              // Nobody to look for once the number is whole.
              items={customer || isWhole ? [] : found.itemsFor(draft.customerName)}
              error={errors.customerName}
              errorPath="customerName"
            />
          </div>
        </IconField>
        <IconField key="address" icon="map">
          <Address form={form} isOnePage />
        </IconField>
      </FieldGroup>
      <Known form={form} />
    </section>
  );
}

/** One line: the latest customers to press, then what the business knows of the one who calls. */
function Known({ form }: Props) {
  const { customer, draft } = form;
  const isEmpty = draft.phone === "" && draft.customerName === "" && draft.address === "";
  return (
    <>
      <div
        data-field="customer"
        // As high as the pills that stand here first.
        style={{ minBlockSize: 36, display: "flex", alignItems: "center", minInlineSize: 0 }}
      >
        {customer ? (
          <p role="status" className="m-0 px-4 font-sans text-body-small text-text-secondary">
            {foundLine(customer)}
          </p>
        ) : null}
        {!customer && isEmpty ? <LatestCustomers form={form} isOnePage /> : null}
      </div>
      {customer ? <OpenJob form={form} customer={customer} /> : null}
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
