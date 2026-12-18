// New job drawer (design/web/new-job, approved 2026-12-13; Edan, issue 183: a drawer, not a page).
// Same fields and order as the phone sheet, two columns where it fits. Spec:
// agent-os/specs/2026-12-18-0900-web-new-job-drawer
import { type BusinessActions, leadSources } from "@jovi/shared";
import type { CSSProperties } from "react";
import { t } from "../../../i18n";
import { Banner, Button, Drawer } from "../../ui";
import { foundLine, isLastAddress, priceHint, sendLabel, whoOptions } from "../form";
import { JOB_EXISTS, type NewJobForm, useNewJob } from "../hooks/use-new-job";
import { CustomFieldInput } from "./CustomFieldInput";
import { ChipGroup, Note, TextInput } from "./Fields";
import { note, twoColumns } from "./looks";
import { WhenField } from "./WhenField";

const body: CSSProperties = { display: "flex", flexDirection: "column", gap: "var(--space-lg)" };

function Customer({ form }: { form: NewJobForm }) {
  const { draft, errors, customer } = form;
  return (
    <div style={twoColumns}>
      <TextInput
        field="phone"
        name="phone"
        label={t("newJob.phone")}
        type="tel"
        inputMode="tel"
        value={draft.phone}
        error={errors.phone}
        onChange={(value) => form.setField("phone", value)}
      >
        <Note>{customer ? foundLine(customer) : null}</Note>
      </TextInput>
      <TextInput
        field="customerName"
        name="customerName"
        label={t("newJob.name")}
        value={draft.customerName}
        error={errors.customerName}
        onChange={(value) => form.setField("customerName", value)}
      />
    </div>
  );
}

function Address({ form }: { form: NewJobForm }) {
  const { draft, errors, customer, suggestions } = form;
  return (
    <TextInput
      field="address"
      name="address"
      label={t("newJob.address")}
      value={draft.address}
      error={errors.address}
      onChange={form.setAddress}
    >
      {suggestions.length > 0 ? (
        <ul
          aria-label={t("newJob.address.suggestions")}
          style={{
            listStyle: "none",
            margin: 0,
            padding: 0,
            display: "flex",
            flexDirection: "column",
          }}
        >
          {suggestions.map((one) => {
            const full = one.secondaryText ? `${one.mainText}, ${one.secondaryText}` : one.mainText;
            return (
              <li key={one.placeId}>
                <button
                  type="button"
                  data-place={one.placeId}
                  onClick={() => form.pick({ text: full, placeId: one.placeId })}
                  style={{
                    ...note,
                    inlineSize: "100%",
                    textAlign: "start",
                    padding: "var(--space-sm) var(--space-md)",
                    border: "none",
                    borderBlockEnd: "1px solid var(--color-separator)",
                    background: "var(--color-surface)",
                    color: "var(--color-ink)",
                    cursor: "pointer",
                  }}
                >
                  {full}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      <Note>{isLastAddress(draft, customer) ? t("newJob.address.lastUsed") : null}</Note>
    </TextInput>
  );
}

/** Job type chips (or their loading, failed, empty line), then the type's fields and the price. */
function JobType({ form }: { form: NewJobForm }) {
  const { draft, errors, jobTypes, jobType } = form;
  const state = jobTypes.isPending ? (
    <p role="status" style={note}>
      {t("newJob.typesLoading")}
    </p>
  ) : jobTypes.isError ? (
    <div style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
      <p style={note}>{t("newJob.typesFailed")}</p>
      <Button variant="ghost" onPress={() => void jobTypes.refetch()}>
        {t("newJob.retry")}
      </Button>
    </div>
  ) : jobTypes.data.length === 0 ? (
    <p style={note}>{t("newJob.typesEmpty")}</p>
  ) : undefined;
  return (
    <>
      <ChipGroup
        field="jobTypeId"
        legend={t("newJob.jobType")}
        choices={(jobTypes.data ?? []).map((one) => ({
          id: one.id,
          label: one.name,
          selected: one.id === draft.jobTypeId,
        }))}
        onPick={(id) => form.setField("jobTypeId", id)}
        error={errors.jobTypeId}
        state={state}
      />
      <div style={twoColumns}>
        {jobType?.fields.map((field) => (
          <CustomFieldInput
            key={field.key}
            field={field}
            value={draft.customFields[field.key]}
            error={errors[`customFields.${field.key}`]}
            onChange={(value) => form.setCustomField(field.key, value)}
          />
        ))}
        <TextInput
          field="quotedPriceCents"
          name="price"
          path="quotedPriceCents"
          label={t("newJob.price")}
          inputMode="decimal"
          value={draft.price}
          error={errors.quotedPriceCents}
          onChange={(value) => form.setField("price", value)}
        >
          <Note>{priceHint(jobType)}</Note>
        </TextInput>
      </div>
    </>
  );
}

function Source({ form }: { form: NewJobForm }) {
  const picked = form.draft.leadSource;
  return (
    <ChipGroup
      field="leadSource"
      legend={t("newJob.source")}
      choices={leadSources.map((id) => ({
        id,
        label: t(`newJob.source.${id}`),
        selected: id === picked,
      }))}
      // A second press on the picked source clears it: the field is optional.
      onPick={(id) =>
        form.setField("leadSource", id === picked ? null : (id as (typeof leadSources)[number]))
      }
    />
  );
}

function Who({ form }: { form: NewJobForm }) {
  const options = whoOptions({ ...form.can, who: form.draft.who });
  if (options.length === 0) return null;
  return (
    <ChipGroup
      field="who"
      legend={t("newJob.whoGetsIt")}
      choices={options.map((one) => ({ ...one, label: t(`newJob.who.${one.id}`) }))}
      onPick={(id) => form.setField("who", id as "all" | "self")}
    />
  );
}

/** What the last send left to say, or null. */
function outcomeNote(form: NewJobForm): string | null {
  const { outcome, errors } = form;
  switch (outcome?.kind) {
    case "offline":
      return t("newJob.offline");
    case "failed":
      return t("newJob.failed", { message: outcome.message });
    case "invalid":
      return Object.keys(errors).length > 0 ? t("newJob.check") : null;
    case "no_techs":
      return t("newJob.offers.noTechs");
    case "dispatch_offline":
      return t("newJob.offers.offline");
    case "dispatch_failed":
      return t("newJob.offers.failed", { message: outcome.message });
    case "tech_busy":
      return t("newJob.busy");
    default:
      return Object.keys(errors).length > 0 ? t("newJob.check") : null;
  }
}

function Footer({ form, onClose }: { form: NewJobForm; onClose: () => void }) {
  const said = outcomeNote(form);
  const kind = form.outcome?.kind;
  const words = (
    <p role="status" style={{ ...note, flex: 1, alignSelf: "center" }}>
      {form.saveFailed ? t("newJob.draftNotSaved") : said}
    </p>
  );
  // The job exists: only the offer or assign is left, so the form's buttons are gone.
  if (kind && JOB_EXISTS.has(kind)) {
    return (
      <>
        {words}
        {kind === "dispatch_offline" ? (
          <Button variant="ghost" disabled={form.sending} onPress={form.tryAgain}>
            {t("newJob.retry")}
          </Button>
        ) : null}
        {kind === "tech_busy" ? (
          <Button variant="ghost" disabled={form.sending} onPress={form.assignAnyway}>
            {t("newJob.assignAnyway")}
          </Button>
        ) : null}
        <Button onPress={form.done}>{t("newJob.done")}</Button>
      </>
    );
  }
  return (
    <>
      {words}
      <Button variant="ghost" onPress={onClose}>
        {t("newJob.saveDraft")}
      </Button>
      <Button disabled={form.sending || !form.jobTypes.isSuccess} onPress={form.submit}>
        {kind === "open_job" ? t("newJob.createAnyway") : sendLabel(form.can.canAssign)}
      </Button>
    </>
  );
}

/** The drawer's form, without the Drawer frame (so it reads as one list of fields). */
function FormFields({ form }: { form: NewJobForm }) {
  return (
    <div style={body}>
      {form.outcome?.kind === "open_job" ? (
        <Banner
          type="warning"
          title={t("newJob.openJob.title", {
            name: form.customer?.name ?? t("newJob.openJob.someone"),
          })}
          body={t("newJob.openJob.body")}
        />
      ) : null}
      <Customer form={form} />
      <Address form={form} />
      <JobType form={form} />
      <WhenField form={form} />
      <Source form={form} />
      <Who form={form} />
    </div>
  );
}

/** Opened from the sidebar's New job button; the draft stays in the tab when it closes. */
export function NewJobDrawer({
  businesses,
  onClose,
}: {
  businesses: BusinessActions;
  onClose: () => void;
}) {
  const form = useNewJob({ businesses, onClose });
  return (
    <Drawer
      open
      title={t("newJob.title")}
      onClose={onClose}
      footer={<Footer form={form} onClose={onClose} />}
    >
      <FormFields form={form} />
    </Drawer>
  );
}
