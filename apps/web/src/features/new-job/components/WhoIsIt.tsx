// Who it is for in the new look (B908): one search for a name, a number or a street, then a card with what the
// business knows. Someone new gets today's three fields.
import { type CustomerLookup, fieldOfTyped, typedPhone } from "@jovi/shared";
import { FindField, FormCard, FormCardRow, TextLink } from "@jovi/ui/web";
import { useEffect, useRef, useState } from "react";
import { t } from "../../../i18n";
import { phoneText } from "../../ui";
import { customerTitle, matchLine } from "../customer-search";
import { foundLine, lookupPhone } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import { Address, Matches, PhoneAndName } from "./CustomerRows";

const NEW = "new";

type Props = { form: NewJobForm };

/** What is typed in the one search: it is always in one of the three fields. */
const typedOf = ({ draft }: NewJobForm) => draft.phone || draft.customerName || draft.address;

function Search({ form, onNew }: Props & { onNew: () => void }) {
  const { draft, errors, latest, matches } = form;
  const typed = typedOf(form);
  const found = typed === "" ? latest : matches.shown;
  const type = (text: string) => {
    const field = fieldOfTyped(text);
    form.update({
      ...draft,
      phone: "",
      customerName: "",
      address: "",
      picked: null,
      // A whole number leaves this field for the phone's own, which writes it as one.
      [field === "name" ? "customerName" : field]:
        lookupPhone(text) === null ? text : typedPhone(text),
    });
  };
  return (
    <div data-field="find">
      <FindField
        name="find"
        label={t("newJob.find.label")}
        placeholder={t("newJob.find.placeholder")}
        value={typed}
        onValueChange={type}
        listLabel={typed === "" ? t("newJob.latest") : t("newJob.matches")}
        items={[
          ...found.map((one) => ({ id: one.id, title: customerTitle(one), line: matchLine(one) })),
          {
            id: NEW,
            icon: "plus" as const,
            title: t("newJob.find.new"),
            ...(typed !== "" && { line: typed }),
          },
        ]}
        onPick={(id) => {
          const one = found.find((customer) => customer.id === id);
          if (one) form.pickCustomer(one);
          else onNew();
        }}
        note={
          typed !== "" && matches.more > 0
            ? t("newJob.match.more", { count: matches.more })
            : undefined
        }
        error={errors.phone}
        errorPath="phone"
      />
    </div>
  );
}

function Fields({ form, onSearch }: Props & { onSearch: (() => void) | null }) {
  return (
    <>
      <PhoneAndName form={form} />
      <Matches form={form} by="person" />
      <Address form={form} />
      <Matches form={form} by="address" />
      {onSearch ? (
        <div>
          <TextLink onClick={onSearch}>{t("newJob.find.search")}</TextLink>
        </div>
      ) : null}
    </>
  );
}

function Known({
  form,
  customer,
  onChange,
}: Props & { customer: CustomerLookup; onChange: () => void }) {
  const { draft, errors, addresses } = form;
  const [isChanging, setChanging] = useState(false);
  // Only an address of theirs is in the card. Typed by hand, several to pick from or a problem: then it is a field.
  const isField =
    isChanging || !draft.filled.includes("address") || errors.address || addresses.length > 1;
  // Once touched it stays a field: picking one of theirs must not take it away under the person's hands.
  const touched =
    <T,>(then: (value: T) => void) =>
    (value: T) => {
      setChanging(true);
      then(value);
    };
  const kept = { ...form, setAddress: touched(form.setAddress), pick: touched(form.pick) };
  const change = (label: string, onClick: () => void) => (
    <TextLink aria-label={label} onClick={onClick}>
      {t("newJob.find.change")}
    </TextLink>
  );
  return (
    <>
      <div data-field="customer">
        <FormCard>
          <FormCardRow
            title={draft.customerName || customerTitle(customer)}
            line={phoneText(customer.phone)}
            action={change(t("newJob.find.changeCustomer"), onChange)}
          />
          {isField ? null : (
            <FormCardRow
              title={draft.address}
              action={change(t("newJob.find.changeAddress"), () => setChanging(true))}
            />
          )}
        </FormCard>
      </div>
      <p style={{ margin: 0, color: "var(--color-text-secondary)" }}>{foundLine(customer)}</p>
      {isField ? <Address form={kept} /> : null}
    </>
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
      (fields.find((one) => one.value === "") ?? box.current?.querySelector("button"))?.focus();
    }, 0);
    return () => clearTimeout(timer);
  }, [part]);
  return box;
}

/** A number from abroad can be whole before it is typed to its end, so the fields wait for a pause. */
const PAUSE_MS = 1200;

export function WhoIsIt({ form }: Props) {
  const { draft, customer, canLookup, isLooking } = form;
  const typed = [draft.phone, draft.customerName, draft.address].filter((text) => text !== "");
  const [isNew, setNew] = useState(typed.length > 1);
  // Theirs are read by the number: without a name the card would have nothing to say.
  const known = customer?.name ? customer : null;
  const { phone } = draft;
  // A whole number that nobody has: the fields come, and stay when a digit of it goes.
  const isNobodys = !known && !isNew && !isLooking && lookupPhone(phone) !== null;
  useEffect(() => {
    if (!isNobodys) return;
    const timer = setTimeout(() => setNew(true), phone.startsWith("+") ? PAUSE_MS : 0);
    return () => clearTimeout(timer);
  }, [isNobodys, phone]);
  const part = known ? "known" : isNew || !canLookup ? "fields" : "find";
  const box = useFocusKept(part);
  const search = () => {
    form.clearCustomer();
    setNew(false);
  };
  const onNew = () => {
    if (draft.phone) form.setField("phone", typedPhone(draft.phone));
    setNew(true);
  };
  return (
    <div ref={box} style={{ display: "grid", gap: "var(--space-md)" }}>
      {part === "find" ? (
        <Search form={form} onNew={onNew} />
      ) : (
        <h3 style={{ margin: 0, font: "inherit", fontWeight: 600 }}>{t("newJob.find.label")}</h3>
      )}
      {known ? <Known form={form} customer={known} onChange={search} /> : null}
      {part === "fields" ? <Fields form={form} onSearch={canLookup ? search : null} /> : null}
    </div>
  );
}
