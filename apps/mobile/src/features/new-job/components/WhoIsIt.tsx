// Who the job is for, in the new look (B1033, design/v4/servlex-look/new-job-and-who-goes): phone, name and address
// as rows of one group, in any order. Who fits lies over the page, and the one line under the group says what the
// business knows of them, so nothing ever moves.
import { isOddPhone, isTooShortToAsk } from "@jovi/shared";
import { ChoiceChips, DropList, FieldGroup, FieldRow, FormNote, ListRow, space } from "@jovi/ui";
import { useEffect, useRef, useState } from "react";
import { Keyboard, StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { customerNote } from "../customer-chip";
import { customerTitle, findLine, latestThatFit, phoneFieldText } from "../customer-search";
import { lookupPhone, type NewJobDraft } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import { phoneTrouble } from "../page";
import type { CustomerFields, FieldRef } from "./CustomerRows";
import { useAddress } from "./NewCustomer";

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

/** Who fits what is typed, until one is picked or it is somebody new. */
function useFound(form: NewJobForm) {
  const { draft, customer, canSeeCustomers, isNewCustomer, isLookingUp } = form;
  // Said by a press stays; found by a number goes with that number.
  const [asNew, setNew] = useState<"said" | "found" | null>(null);
  const [isPicked, setPicked] = useState(false);
  const isBlank = !draft?.phone && !draft?.customerName && !draft?.street;
  // Just picked: the list goes before the rest of them is read.
  const isKnown = customer !== null || (isPicked && isLookingUp);
  const hasNobody = !isKnown && isNewCustomer;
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
    if (!isBlank) return;
    setNew(null);
    setPicked(false);
  }, [isBlank]);
  const isOver = asNew !== null || isKnown || !canSeeCustomers || isBlank;
  const found = isOver ? null : foundFor(form);
  return {
    isBlank,
    found: found && found.shown.length > 0 ? found : null,
    isNew: asNew !== null,
    sayNew: () => setNew("said"),
    pick: (one: NewJobForm["latest"][number]) => {
      setPicked(true);
      form.addresses.close();
      form.pickCustomer(one);
      Keyboard.dismiss();
    },
    /** The number is emptied: the next one may be somebody else's. */
    clear: () => {
      form.addresses.close();
      form.clearCustomer();
      setPicked(false);
      setNew(null);
    },
  };
}

type Who = ReturnType<typeof useFound>;

export function WhoIsIt({ form, draft, fields }: Props) {
  const who = useFound(form);
  const { errors, customer } = form;
  const name = useRef<FieldRef>(null);
  const [isTypingPhone, setTypingPhone] = useState(false);
  const isNamed = draft.customerName !== "";
  const { found, isNew } = who;
  // A phone's number pad has no Next key: somebody new goes on to what is still to be said.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only once they turn out to be new
  useEffect(() => {
    if (!isNew) return;
    if (lookupPhone(draft.phone) === null) fields.phone.current?.focus();
    else if (!isNamed) name.current?.focus();
    else if (draft.street === "") fields.address.current?.focus();
  }, [isNew]);
  const address = useAddress({
    form,
    draft,
    input: fields.address,
    found:
      found?.by === "address"
        ? { rows: <Found form={form} who={who} />, onNobody: who.sayNew }
        : null,
    isInGroup: true,
  });
  const under = (field: "phone" | "name") =>
    found?.by === field ? (
      <DropList key={`${field}-found`} isInGroup>
        <Found form={form} who={who} />
      </DropList>
    ) : null;
  const phoneError = isTypingPhone ? undefined : (phoneTrouble(draft.phone) ?? errors.phone);
  return (
    <View style={styles.part}>
      <FieldGroup>
        <FieldRow
          key="phone"
          ref={fields.phone}
          icon="phone"
          label={t("newJob.phone")}
          value={draft.phone}
          onChangeText={(text) =>
            text === "" && customer ? who.clear() : form.typePhone(phoneFieldText(text))
          }
          onFocus={() => setTypingPhone(true)}
          onBlur={() => setTypingPhone(false)}
          error={phoneError}
          // Typing over a known customer's number is how somebody else is said.
          selectTextOnFocus={customer !== null}
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          ltr
        />
        {under("phone")}
        <FieldRow
          key="name"
          ref={name}
          icon="user"
          label={t("newJob.name")}
          value={draft.customerName}
          onChangeText={(value) => form.update("customerName", value)}
          error={errors.customerName}
          textContentType="name"
          autoCapitalize="words"
        />
        {under("name")}
        <FieldRow
          key="address"
          {...address.row}
          icon="map"
          {...(address.isAsked && { usual: t("newJob.address.which") })}
        />
        {address.list}
      </FieldGroup>
      <UnderLine form={form} draft={draft} who={who} addressHint={address.hint} />
    </View>
  );
}

/** One line of one height: the latest customers to press, or what is known of this one. */
function UnderLine({
  form,
  draft,
  who,
  addressHint,
}: Omit<Props, "fields"> & { who: Who; addressHint: string | undefined }) {
  const { customer, latest, canSeeCustomers, isNewCustomer } = form;
  if (who.isBlank && canSeeCustomers && latest.length > 0) {
    return (
      <ChoiceChips
        label={t("newJob.lately")}
        hideLabel
        choices={latest.map((one) => {
          const label = customerTitle(one);
          return { value: one.id, label, avatar: label };
        })}
        picked={null}
        onPick={(id) => {
          const one = latest.find((known) => known.id === id);
          if (one) who.pick(one);
        }}
        oneLine
      />
    );
  }
  const known = customer ? customerNote(customer) : isNewCustomer ? t("newJob.newCustomer") : null;
  const line = isOddPhone(draft.phone) ? t("newJob.phone.odd") : (addressHint ?? known);
  return <View style={styles.line}>{line ? <FormNote>{line}</FormNote> : null}</View>;
}

function Found({ form, who }: { form: NewJobForm; who: Who }) {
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

const styles = StyleSheet.create({
  // Over the rest of the page, for the lists that lie on it.
  part: { gap: space.sm, zIndex: 1 },
  // As high as the pills that stand here first.
  line: { minHeight: 44, paddingHorizontal: space.md, justifyContent: "center" },
  more: { padding: space.md },
});
