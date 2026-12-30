// The parts of the invoice page around its items (B563, design phone-invoice.png): its head, what the person
// must know, the rows of what it offers, the check and the bar.
import { invoiceLook, tokens } from "@jovi/shared";
import {
  Badge,
  Button,
  Card,
  ChoiceChips,
  Dialog,
  FormNote,
  GroupCard,
  HeadCard,
  ListRow,
} from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { centsText, DraftButtons, LastPress } from "../../priced";
import type { InvoiceCheck, InvoiceFlow, InvoicePageView } from "../invoice-flow";
import {
  actionRows,
  type CheckWords,
  checkWords,
  headLine,
  noticesOf,
  otherVersions,
  STATUS_TONES,
} from "../invoice-view";
import { PaySheet } from "./PaySheet";

type Props = { view: InvoicePageView; flow: InvoiceFlow };
/** null: the customer has none; undefined: not known. */
type Email = string | null | undefined;

export function InvoiceHead({
  view,
  email,
  timeZone,
}: {
  view: InvoicePageView;
  email: Email;
  timeZone: string;
}) {
  const { shown, isEditing } = view;
  if (!shown) return null;
  return (
    <HeadCard
      title={t("invoices.numbered", { number: shown.number })}
      // While it is typed over, the saved total is not its total.
      amount={isEditing ? undefined : centsText(shown.totalCents)}
      line={headLine(view, email, timeZone)}
      end={
        <Badge tone={STATUS_TONES[invoiceLook(shown)]}>
          {t(`invoices.status.${invoiceLook(shown)}`)}
        </Badge>
      }
    />
  );
}

export function InvoiceNotices({ view, timeZone }: { view: InvoicePageView; timeZone: string }) {
  const notices = noticesOf(view, timeZone);
  if (notices.length === 0) return null;
  return (
    <Card>
      <View style={styles.stack}>
        {notices.map(({ id, isError, line, body }) => (
          <View key={id}>
            {isError ? <FormNote tone="error">{line}</FormNote> : <FormNote>{line}</FormNote>}
            {body ? <FormNote>{body}</FormNote> : null}
          </View>
        ))}
      </View>
    </Card>
  );
}

export function InvoiceRows({ view, flow }: Props) {
  const isOff = view.busy !== null;
  const rows = actionRows(view);
  const versions = otherVersions(view);
  if (rows.length + versions.length === 0) return null;
  return (
    <GroupCard>
      {rows.map(({ action, ...row }) => (
        <ListRow key={action} {...row} disabled={isOff} onPress={flow.press[action]} />
      ))}
      {versions.map(({ id, title }) => (
        <ListRow
          key={id}
          icon="clock"
          title={title}
          disabled={isOff}
          onPress={() => flow.see(id)}
        />
      ))}
    </GroupCard>
  );
}

/** Before it is sent, marked paid or unpaid again. A list's Mark paid shows the same one. */
export function PageCheck({
  view: { check, busy },
  flow,
  canSend = true,
  name,
}: {
  view: Pick<InvoicePageView, "busy"> & {
    check: (CheckWords & Pick<InvoiceCheck, "way" | "problem">) | null;
  };
  flow: Pick<InvoiceFlow, "confirm" | "cancel" | "pickWay">;
  canSend?: boolean;
  /** Who pays, for the new look's question. */
  name?: string | null | undefined;
}) {
  const isNewLook = useIsNewLook();
  if (!check) return null;
  if (isNewLook && check.kind === "pay") {
    return (
      <PaySheet
        name={name}
        totalCents={check.invoice.totalCents}
        problem={check.problem}
        isBusy={busy !== null}
        canSend={canSend}
        working={check.way}
        onAnswer={(way) => {
          flow.pickWay(way);
          flow.confirm();
        }}
        onClose={flow.cancel}
      />
    );
  }
  const { ways, title, body } = checkWords(check);
  const isBusy = busy !== null;
  return (
    <Dialog
      visible
      title={title}
      body={body}
      failed={check.problem}
      main={{
        label: t("priced.confirm"),
        onPress: flow.confirm,
        loading: isBusy,
        disabled: !canSend || (ways !== null && check.way === null),
      }}
      second={{ label: t("priced.cancel"), onPress: flow.cancel, disabled: isBusy }}
      onClose={flow.cancel}
    >
      {ways ? (
        <ChoiceChips
          label={t("invoices.howPaid")}
          choices={ways}
          picked={check.way}
          onPick={flow.pickWay}
          disabled={isBusy}
        />
      ) : null}
    </Dialog>
  );
}

/** Nothing to say and nothing to press: the page has no bar. */
export const hasFooter = ({ notice, isEditing, actions }: InvoicePageView): boolean =>
  notice !== null || isEditing || actions.includes("pay");

/** Why the last press did nothing, always in sight, over the page's one or two buttons. */
export function InvoiceFooter({ view, flow, hasNoEmail }: Props & { hasNoEmail: boolean }) {
  const { notice, busy, isEditing, changed, hasItems, problems, actions } = view;
  const isOff = busy !== null;
  return (
    <>
      {Object.keys(problems).length > 0 ? (
        <FormNote tone="error">{t("priced.problems")}</FormNote>
      ) : null}
      {isEditing && hasNoEmail ? <FormNote>{t("invoices.noEmail")}</FormNote> : null}
      <LastPress
        notice={notice}
        busy={isOff}
        conflict={t("invoices.conflict")}
        onShowSaved={flow.showSaved}
      />
      {isEditing && !hasItems ? <FormNote>{t("priced.noItems")}</FormNote> : null}
      {isEditing ? (
        <DraftButtons
          isSaving={busy === "save"}
          canSave={!isOff && changed}
          canSend={!isOff && hasItems && !hasNoEmail}
          onSave={flow.press.save}
          onSend={flow.press.send}
        />
      ) : null}
      {actions.includes("pay") ? (
        <Button variant="secondary" icon="check" disabled={isOff} onPress={flow.press.pay}>
          {t("invoices.pay")}
        </Button>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({ stack: { gap: tokens.space[3] } });
