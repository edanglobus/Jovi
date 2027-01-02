// Who the job is for in the new look: phone, name and address as fields of their own, in any order (B998), with the
// customers who fit under them, then a card with what the business knows of the one who is picked.
import { isTooShortToAsk } from "@jovi/shared";
import { ChoiceChips, FormNote, GroupCard, ListRow, RowButton, space } from "@jovi/ui";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import type { AddressRow } from "../address-suggest";
import { customerNote } from "../customer-chip";
import { customerTitle, findLine, latestThatFit } from "../customer-search";
import { type NewJobDraft, withStreet } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import type { CustomerFields } from "./CustomerRows";
import { AddressCard, isPickingAddress, NewCustomer } from "./NewCustomer";

type Props = { form: NewJobForm; draft: NewJobDraft; fields: CustomerFields };

/** A number from abroad can be whole before it is typed to its end, so the keyboard waits for a pause. */
const PAUSE_MS = 1200;

/** The customers to offer for what is typed, and by which field. */
function foundFor({ draft, latest, matches }: NewJobForm) {
  const { phone = "", customerName = "", street = "" } = draft ?? {};
  if (matches.by !== null) {
    const typed = { phone, name: customerName, address: street }[matches.by];
    return { by: matches.by, typed, shown: matches.shown };
  }
  // Too little is typed to ask: the latest ones that fit.
  const typed = phone || customerName;
  const isShort = isTooShortToAsk({ phone, name: customerName }) && street === "";
  return {
    by: phone ? ("phone" as const) : ("name" as const),
    typed,
    shown: isShort ? latestThatFit(latest, typed) : [],
  };
}

/** Which part shows: the three fields, or the card of who was found; and whether the rest of the job waits. */
export function useWhoPart(form: NewJobForm) {
  const { draft, customer, canSeeCustomers, isNewCustomer, isLookingUp, latest } = form;
  // Said by a press stays; found by a number goes with that number.
  const [asNew, setNew] = useState<"said" | "found" | null>(null);
  const isNew = asNew !== null;
  const [isPicked, setPicked] = useState(false);
  const isBlank = !draft?.phone && !draft?.customerName && !draft?.street;
  // Just picked: the card stands before the rest of them is read.
  const isKnown = Boolean(customer?.name) || (isPicked && isLookingUp);
  // Theirs are read by the number: without a name the card would have nothing to say.
  const hasNobody = !isKnown && (isNewCustomer || customer !== null);
  const isAbroad = draft?.phone.startsWith("+") === true;
  useEffect(() => {
    if (!hasNobody) {
      setNew((now) => (now === "found" ? null : now));
      return;
    }
    const timer = setTimeout(() => setNew((now) => now ?? "found"), isAbroad ? PAUSE_MS : 0);
    return () => clearTimeout(timer);
  }, [hasNobody, isAbroad]);
  // Emptied: it starts again.
  useEffect(() => {
    if (isBlank) setNew(null);
  }, [isBlank]);
  const isOver = isNew || isKnown || !canSeeCustomers;
  const found = isOver || isBlank ? null : foundFor(form);
  return {
    part: isKnown ? ("known" as const) : ("fields" as const),
    found: found && found.shown.length > 0 ? found : null,
    /** In a row to press. They stay while more is typed and for someone new, so nothing under them moves. */
    latest: isKnown || !canSeeCustomers ? [] : latest,
    keepsLatestRoom: !isKnown && form.isLatestLoading,
    isNew,
    pick: (one: NewJobForm["latest"][number]) => {
      setPicked(true);
      form.addresses.close();
      form.pickCustomer(one);
    },
    someoneElse: () => {
      // Suggestions left open would keep the rest of the next customer's job closed.
      form.addresses.close();
      form.clearCustomer();
      form.edit((current) => withStreet(current, ""), ["address"]);
      setPicked(false);
      setNew(null);
    },
    sayNew: () => setNew("said"),
  };
}

export type WhoPart = ReturnType<typeof useWhoPart>;

export function WhoIsIt({ form, draft, fields, who }: Props & { who: WhoPart }) {
  if (who.part === "known") {
    return <Known form={form} draft={draft} fields={fields} onChange={who.someoneElse} />;
  }
  return (
    <>
      <NewCustomer
        form={form}
        draft={draft}
        fields={fields}
        isAsked={who.isNew}
        found={
          who.found && {
            by: who.found.by,
            rows: <Found form={form} who={who} />,
            onNobody: who.sayNew,
          }
        }
      />
      {who.latest.length > 0 ? (
        <ChoiceChips
          label={t("newJob.lately")}
          choices={who.latest.map((one) => {
            const label = customerTitle(one);
            return { value: one.id, label, avatar: label };
          })}
          picked={null}
          onPick={(id) => {
            const one = who.latest.find((customer) => customer.id === id);
            if (one) who.pick(one);
          }}
          oneLine
        />
      ) : who.keepsLatestRoom ? (
        <View style={styles.lately} />
      ) : null}
    </>
  );
}

function Found({ form, who }: { form: NewJobForm; who: WhoPart }) {
  const { found } = who;
  if (!found) return null;
  const { typed, shown, by } = found;
  const { more } = form.matches;
  return (
    <>
      {/* First: most calls are from someone new (Edan, 2027-01-01). A street's own list has this already. */}
      {by !== "address" ? (
        <ListRow
          icon="plus"
          title={t("newJob.find.new")}
          line={typed}
          picked={false}
          isFound
          onPress={who.sayNew}
        />
      ) : null}
      {shown.map((one) => (
        <ListRow
          key={one.id}
          title={customerTitle(one)}
          line={findLine(one, by)}
          typed={typed}
          picked={false}
          isFound
          onPress={() => who.pick(one)}
        />
      ))}
      {more > 0 ? (
        <View key="more" style={styles.more}>
          <FormNote>{t("newJob.match.more", { count: more })}</FormNote>
        </View>
      ) : null}
    </>
  );
}

function Known({ form, draft, fields, onChange }: Props & { onChange: () => void }) {
  const { customer, errors, addresses } = form;
  const [isChanging, setChanging] = useState(false);
  // None filled in means several to pick from, and a problem is said at the field.
  const isField =
    isChanging ||
    errors.address !== undefined ||
    isPickingAddress(form) ||
    (customer !== null && draft.street === "");
  const past =
    customer && (customer.pastJobCount === 0 ? t("newJob.found.new") : customerNote(customer));
  // Once touched it stays a field: it must not go away under the person's hands.
  const kept = {
    ...form,
    typeStreet: (text: string) => {
      setChanging(true);
      form.typeStreet(text);
    },
    addresses: {
      ...addresses,
      pick: (row: AddressRow) => {
        setChanging(true);
        return addresses.pick(row);
      },
    },
  };
  return (
    <View style={styles.part}>
      <GroupCard>
        <ListRow
          title={draft.customerName}
          avatar={draft.customerName}
          line={[draft.phone, isField ? "" : draft.street, past].filter(Boolean).join("\n")}
          end={
            // First the address, as the customer is mostly the right one; then somebody else.
            <RowButton
              {...(!isField && { "aria-label": t("newJob.find.changeAddress") })}
              onPress={isField ? onChange : () => setChanging(true)}
            >
              {t(isField ? "newJob.find.someoneElse" : "newJob.change")}
            </RowButton>
          }
        />
      </GroupCard>
      {isField ? <AddressCard form={kept} draft={draft} input={fields.address} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  part: { gap: space.sm, zIndex: 1 },
  // The title, the gap and a line of chips.
  lately: { height: 74 },
  more: { padding: space.md },
});
