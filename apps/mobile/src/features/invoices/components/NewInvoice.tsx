// The invoice page in the new look (B936, design/v4/servlex-look 32, "One invoice"). ../screens/InvoiceScreen reads
// it; the two looks stand side by side until B920 (ADR 0028).
import { callUrl, type Invoice } from "@jovi/shared";
import {
  AmountCard,
  Button,
  FactRows,
  FormNote,
  GroupCard,
  ListRow,
  type ListRowProps,
} from "@jovi/ui";
import { t } from "../../../i18n";
import { useContactTiles } from "../../job-page";
import {
  centsText,
  DraftFooter,
  DraftNote,
  GoesWith,
  Happened,
  LastPress,
  NewItems,
  PageFrame,
  SaveDraft,
  SentNote,
  Totals,
  whoText,
} from "../../priced";
import type { ReadyPage } from "../hooks/use-invoice-page";
import type { InvoiceFlow, InvoicePageView } from "../invoice-flow";
import { erasedLine, happened, headOf, moneyRows, sentLine } from "../invoice-look";
import { actionRows, noticesOf, otherVersions } from "../invoice-view";

type Props = { view: InvoicePageView; flow: InvoiceFlow; page: ReadyPage; shown: Invoice };

export function NewInvoice(props: Props) {
  return props.view.isEditing ? <Draft {...props} /> : <Sent {...props} />;
}

function Said({ view, flow }: Pick<Props, "view" | "flow">) {
  return (
    <LastPress
      notice={view.notice}
      busy={view.busy !== null}
      conflict={t("invoices.conflict")}
      onShowSaved={flow.showSaved}
    />
  );
}

function Draft({ view, flow, page: { email, timeZone }, shown }: Props) {
  const { busy, changed, hasItems } = view;
  const isOff = busy !== null;
  const who = whoText(shown.billTo?.name);
  return (
    <PageFrame
      {...headOf(view, shown, timeZone)}
      backEnd={
        <SaveDraft
          canSave={!isOff && changed}
          isSaving={busy === "save"}
          onSave={flow.press.save}
        />
      }
      footer={
        <DraftFooter
          view={view}
          who={who}
          said={<Said view={view} flow={flow} />}
          noEmail={email === null ? t("invoices.noEmail") : null}
          canSend={!isOff && hasItems && email !== null}
          isSending={busy === "ask"}
          onSend={flow.press.send}
        />
      }
    >
      <Notices view={view} timeZone={timeZone} />
      <NewItems view={view} flow={flow} openItem={view.openItem} />
      {hasItems ? <Totals view={view} /> : null}
      <GoesWith view={view} email={email} onType={flow.type} />
      <DraftNote view={view} who={who} onType={flow.type} />
      <Rows view={view} flow={flow} />
      <FormNote>{t("invoices.freezes")}</FormNote>
    </PageFrame>
  );
}

function Sent({ view, flow, page: { job, timeZone }, shown }: Props) {
  const { open, hasFailed } = useContactTiles({ phone: null, address: null });
  const phone = shown.status === "sent" ? job.customer?.phone : null;
  const erased = erasedLine(shown);
  const canPay = view.actions.includes("pay");
  const call: Row[] = phone
    ? [
        {
          key: "call",
          icon: "phone",
          title: t("priced.call", { who: whoText(shown.billTo?.name) }),
          onPress: () => open(callUrl(phone)),
        },
      ]
    : [];
  return (
    <PageFrame
      {...headOf(view, shown, timeZone)}
      footer={
        view.notice || canPay ? (
          <>
            <Said view={view} flow={flow} />
            {canPay ? (
              <Button disabled={view.busy !== null} onPress={flow.press.pay}>
                {t("invoices.look.theyPaid")}
              </Button>
            ) : null}
          </>
        ) : undefined
      }
    >
      <AmountCard isOnPage label={t("priced.total")} amount={centsText(shown.totalCents)} />
      <Notices view={view} timeZone={timeZone} />
      {hasFailed ? <FormNote tone="error">{t("techJob.linkFailed")}</FormNote> : null}
      {erased ? <FormNote>{erased}</FormNote> : null}
      <FactRows rows={moneyRows(shown)} />
      <SentNote note={shown.note} />
      <Rows view={view} flow={flow} call={call} sentTo={sentLine(shown, timeZone)} />
      <Happened events={happened(shown, timeZone)} />
    </PageFrame>
  );
}

function Notices({ view, timeZone }: { view: InvoicePageView; timeZone: string }) {
  return noticesOf(view, timeZone).map(({ id, isError, line, body }) => (
    <GroupCard key={id}>
      <ListRow title={line} {...(body && { line: body })} icon={isError ? "warning" : "info"} />
    </GroupCard>
  ));
}

type Row = Pick<ListRowProps, "icon" | "title" | "line" | "onPress"> & { key: string };

const LOOKS = {
  resend: { icon: "message", title: () => t("priced.sendAgain") },
  pdf: { icon: "download", title: () => t("invoices.look.pdf") },
  revise: { icon: "copy", title: () => t("priced.revise") },
  undo: { icon: "undo", title: () => t("invoices.look.undo") },
} as const;
const ORDER = ["resend", "call", "pdf", "revise", "undo"];

/** What can be done beside the page's one button, and the other versions. */
function Rows({
  view,
  flow,
  call = [],
  sentTo,
}: Pick<Props, "view" | "flow"> & { call?: Row[]; sentTo?: string | undefined }) {
  const lines: Partial<Record<keyof typeof LOOKS, string | undefined>> = {
    resend: sentTo,
    revise: t("priced.reviseLine"),
  };
  const actions = actionRows(view).map(({ action }): Row => {
    const line = lines[action];
    return {
      key: action,
      icon: LOOKS[action].icon,
      title: LOOKS[action].title(),
      ...(line && { line }),
      onPress: flow.press[action],
    };
  });
  const rows = [...actions, ...call].sort((a, b) => ORDER.indexOf(a.key) - ORDER.indexOf(b.key));
  const versions = otherVersions(view).map(
    ({ id, title }): Row => ({ key: id, icon: "clock", title, onPress: () => flow.see(id) }),
  );
  if (rows.length + versions.length === 0) return null;
  return (
    <GroupCard>
      {[...rows, ...versions].map(({ key, ...row }) => (
        <ListRow key={key} {...row} disabled={view.busy !== null && key !== "call"} />
      ))}
    </GroupCard>
  );
}
