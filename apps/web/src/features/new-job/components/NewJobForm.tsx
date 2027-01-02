// New job (design/v4/new-job-any-order/web.png): what the caller says, in any order, in the shared side panel.
// The rest is under one link.
// Specs: agent-os/specs/2026-12-23-0017-web-new-job-short, 2026-12-27-1120-new-job-any-order
import type { BusinessActions } from "@jovi/shared";
import { Drawer, DrawerFields, useMedia } from "@jovi/ui/web";
import { useEffect, useRef, useState } from "react";
import { t } from "../../../i18n";
import { Banner, type NewJobCustomer, type NewJobSlot, useNow } from "../../ui";
import { type NewJobForm as Form, openingFor, useNewJob } from "../hooks/use-new-job";
import { useWhenAsked } from "../hooks/use-when-asked";
import type { LateJob } from "../outcome";
import { Address, Matches, PhoneAndName } from "./CustomerRows";
import { JobTypeField } from "./JobTypeField";
import { LatestCustomers } from "./LatestCustomers";
import { MorePart } from "./MorePart";
import { footerLine, NewJobFooter, SaidSoFar } from "./NewJobFooter";
import { BESIDE, hasTeam, LaterLink, NewJobSheet } from "./NewJobSheet";
import { PriceAndNote } from "./PriceAndNote";
import { TeamToday } from "./TeamToday";
import { WhenField } from "./WhenField";
import { WhoGetsIt } from "./WhoGetsIt";

/** Brings what stopped a send into view. After a refused one the focus is in the first field with a problem: it may be out of view. */
function useFirstProblem({ refusals, outcome }: Form) {
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (refusals === 0) return;
    // Who goes stands beside the form, not in it.
    const all = body.current?.closest('[role="dialog"]') ?? body.current;
    const at = all?.querySelector("[data-error]")?.parentElement;
    // No problem in a field: nobody is free, and who gets it is still to be said.
    (at ?? all?.querySelector('[data-field="who"]'))
      ?.querySelector<HTMLElement>(
        'input:not([aria-hidden]), select, textarea, [role="radio"], [role="checkbox"]',
      )
      ?.focus();
  }, [refusals]);
  const isWarned = outcome?.kind === "open_job";
  useEffect(() => {
    // The warning is above the first row, and the press was under the last one.
    if (isWarned) body.current?.scrollIntoView?.({ block: "start" });
  }, [isWarned]);
  return body;
}

type Props = {
  businesses: BusinessActions;
  /** Opened for them: their phone, name and address are filled in. */
  customer?: NewJobCustomer | undefined;
  /** Opened from an empty slot of the calendar: its time and tech are filled in. */
  slot?: NewJobSlot | undefined;
  /** Undo: where the job that comes back was. */
  businessId?: string | undefined;
  onClose: () => void;
  /** In the new look closing empties the form; this brings back what was typed. */
  onCleared?: ((bringBack: () => string) => void) | undefined;
  /** The new look (B908). */
  isNewLook?: boolean | undefined;
  /** The page says it: this form went before its send ended (B519). */
  onLate: (late: LateJob) => void;
};

const phoneField = () =>
  document.querySelector<HTMLInputElement>('[role="dialog"] [data-who] [name="phone"]');

/** A new form when the business changes: what was typed for A must never be kept or sent in B. */
export function NewJobForm(props: Props) {
  const { businessId } = openingFor(props.businesses, props);
  return <BusinessForm key={businessId} {...props} />;
}

function Rows({ form }: { form: Form }) {
  return (
    <DrawerFields>
      <LatestCustomers form={form} />
      <PhoneAndName form={form} />
      <Matches form={form} by="person" />
      <Address form={form} />
      <Matches form={form} by="address" />
      <JobTypeField form={form} />
      <WhenField form={form} />
      <WhoGetsIt form={form} />
      <PriceAndNote form={form} />
      <MorePart form={form} />
    </DrawerFields>
  );
}

function BusinessForm({
  businesses,
  customer,
  slot,
  businessId,
  isNewLook = false,
  onClose,
  onCleared,
  onLate,
}: Props) {
  // Closed first, then taken away: the panel gives the focus back only when it closes.
  const [open, setOpen] = useState(true);
  useEffect(() => {
    if (!open) onClose();
  }, [open, onClose]);
  const form = useNewJob({
    ...{ businesses, customer, slot, businessId, onCleared, onLate },
    clears: isNewLook,
    onClose: () => setOpen(false),
  });
  const body = useFirstProblem(form);
  const when = useWhenAsked(form, useNow());
  const isWide = useMedia(BESIDE);
  const beside = isWide && hasTeam(form) ? <TeamToday form={form} when={when} /> : null;
  const said = footerLine(form);
  return (
    <Drawer
      open={open}
      onOpenChange={(next) => {
        if (!next) form.close();
      }}
      title={t("newJob.title")}
      closeLabel={t("newJob.close")}
      {...(isNewLook && {
        isCentered: true,
        side: beside,
        closeWords: t("newJob.cancel"),
        // The place to start is lit. Not in a phone's window: its keyboard would cover the form.
        startAt: () => (isWide ? phoneField() : null),
      })}
      footerNote={said}
      footerLine={isNewLook && !said ? <SaidSoFar form={form} when={when} /> : null}
      footer={<NewJobFooter form={form} {...(isNewLook && { first: <LaterLink form={form} /> })} />}
    >
      <div ref={body}>
        {form.outcome?.kind === "open_job" ? (
          <Banner
            type="warning"
            title={t("newJob.openJob.title", {
              name: form.customer?.name ?? t("newJob.openJob.someone"),
            })}
            body={t("newJob.openJob.body")}
          />
        ) : null}
        {isNewLook ? <NewJobSheet form={form} when={when} /> : <Rows form={form} />}
      </div>
    </Drawer>
  );
}
