// The parts of Close the job (B321): one row that says how many and what they cost, and the lines
// that open under it. Same rules as the phone (@jovi/shared `close-job`).
import { dayMoneyText, firstNameOf, MAX_PART_NAME, oneLine, partsTotals } from "@jovi/shared";
import {
  Button,
  DrawerFields,
  DrawerRow,
  FormNote,
  Input,
  RowButton,
  Segmented,
  TextLink,
} from "@jovi/ui/web";
import { t } from "../../../i18n";
import {
  type CloseDraft,
  customerPriceCents,
  partEach,
  partPriceCents,
  partsRow,
  type TypedPart,
} from "../close";
import type { CloseJobView } from "../hooks/use-close-job";
import { TWO } from "./two-fields";

const TOGGLE_ICONS = { add: "plus", edit: "pencil", done: "check" } as const;

type Props = { close: CloseJobView; draft: CloseDraft };

export function PartsEditor({ close, draft }: Props) {
  const { parts, partsOpen, part } = draft;
  const row = partsRow(parts, close.techName);
  const toggle = partsOpen ? "done" : partsTotals(parts).lines === 0 ? "add" : "edit";
  const off = close.sending;
  return (
    <>
      <DrawerRow
        icon="briefcase"
        title={row.title}
        line={row.line}
        end={
          <RowButton
            icon={TOGGLE_ICONS[toggle]}
            onClick={close.onPartsOpen}
            aria-expanded={partsOpen}
            disabled={off}
          >
            {t(`jobs.close.${toggle}`)}
          </RowButton>
        }
      />
      {partsOpen ? (
        <div
          style={{
            display: "grid",
            gap: "var(--space-sm)",
            paddingBlockEnd: "var(--space-md)",
          }}
        >
          <PartLines close={close} draft={draft} />
          {part ? (
            <AddPart close={close} part={part} />
          ) : (
            <div>
              <Button
                variant="secondary"
                size="sm"
                icon="plus"
                onClick={() => close.onPart({})}
                disabled={off}
              >
                {t("jobs.close.addPart")}
              </Button>
            </div>
          )}
        </div>
      ) : null}
    </>
  );
}

function PartLines({ close, draft }: Props) {
  const off = close.sending;
  return draft.parts.map((part, index) => {
    const { name, count, paidBy } = part;
    const payer = paidBy === "tech" ? close.techName : close.businessName;
    return (
      <DrawerRow
        // biome-ignore lint/suspicious/noArrayIndexKey: a line has no id and moves only by a remove
        key={index}
        title={name}
        line={partEach(part, close.asksWhoPaid ? payer : null)}
        end={
          <>
            <Button
              variant="secondary"
              size="sm"
              icon="minus"
              aria-label={t("jobs.close.less", { name })}
              onClick={() => close.onCount(index, -1)}
              disabled={off || count === 1}
            />
            <span style={{ fontVariantNumeric: "tabular-nums" }}>{count}</span>
            <Button
              variant="secondary"
              size="sm"
              icon="plus"
              aria-label={t("jobs.close.more", { name })}
              onClick={() => close.onCount(index, 1)}
              disabled={off}
            />
            <TextLink
              aria-label={t("jobs.close.removePart", { name })}
              onClick={() => close.onRemovePart(index)}
              disabled={off}
            >
              {t("jobs.close.remove")}
            </TextLink>
          </>
        }
      />
    );
  });
}

/** What is wrong with a part after Add was pressed. */
function partProblems(part: TypedPart) {
  if (!part.tried) return {};
  const name = oneLine(part.name) === "" ? t("jobs.close.partNameNeeded") : undefined;
  const price = partPriceCents(part) === null ? t("jobs.close.partPriceInvalid") : undefined;
  const customerPrice =
    customerPriceCents(part) === null ? t("jobs.close.partCustomerPriceInvalid") : undefined;
  const isRead = !(name || price || customerPrice);
  return { name, price, customerPrice, refused: isRead ? t("jobs.close.partRefused") : undefined };
}

/** Whose money the cost was, as picked under it. */
function costLabel(close: CloseJobView, { paidBy }: TypedPart): string {
  if (!close.asksWhoPaid) return t("jobs.close.partCostYou");
  const name = paidBy === "tech" ? close.techName : close.businessName;
  return t("jobs.close.partCost", { name });
}

/** Under both prices: what the customer gets to see. */
function seenWords(customer: string | null, cents: number | null | undefined): string {
  const name = customer ?? t("jobs.close.theCustomer");
  return cents
    ? t("jobs.close.partSeen", { name, price: dayMoneyText(cents) })
    : t("jobs.close.partNotSeen", { name });
}

function AddPart({ close, part }: { close: CloseJobView; part: TypedPart }) {
  const off = close.sending;
  const problems = partProblems(part);
  const customer = firstNameOf(close.customerName);
  return (
    <DrawerFields>
      <Input
        label={t("jobs.close.partName")}
        maxLength={MAX_PART_NAME}
        autoComplete="off"
        value={part.name}
        onChange={(event) => close.onPart({ name: event.target.value })}
        error={problems.name}
        disabled={off}
      />
      <div style={TWO}>
        <Input
          label={costLabel(close, part)}
          start="$"
          inputMode="decimal"
          autoComplete="off"
          value={part.price}
          onChange={(event) => close.onPart({ price: event.target.value })}
          error={problems.price}
          disabled={off}
        />
        <Input
          label={
            customer
              ? t("jobs.close.partCustomerPrice", { name: customer })
              : t("jobs.close.partCustomerPriceNoName")
          }
          start="$"
          inputMode="decimal"
          autoComplete="off"
          value={part.customerPrice}
          onChange={(event) => close.onPart({ customerPrice: event.target.value })}
          error={problems.customerPrice}
          disabled={off}
        />
      </div>
      <FormNote>{seenWords(customer, customerPriceCents(part))}</FormNote>
      {close.asksWhoPaid ? (
        <Segmented
          field
          label={t("jobs.close.partPaidBy")}
          options={[
            { value: "tech", label: t("jobs.close.paidIt", { name: close.techName }) },
            { value: "business", label: t("jobs.close.paidIt", { name: close.businessName }) },
          ]}
          value={part.paidBy}
          onValueChange={(paidBy) => close.onPart({ paidBy })}
          disabled={off}
        />
      ) : null}
      {problems.refused ? <FormNote tone="error">{problems.refused}</FormNote> : null}
      <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-sm)" }}>
        <Button variant="tertiary" size="sm" onClick={() => close.onPart(null)} disabled={off}>
          {t("jobs.close.clearPart")}
        </Button>
        <Button variant="secondary" size="sm" onClick={close.onAddPart} disabled={off}>
          {t("jobs.close.savePart")}
        </Button>
      </div>
    </DrawerFields>
  );
}
