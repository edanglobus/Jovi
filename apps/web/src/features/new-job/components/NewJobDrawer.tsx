// New job drawer (design jobs-new-job-drawer.png, Figma 212:10536, approved 2026-12-18; Edan,
// issue 183: a drawer, not a page). Customer, Job and Who gets it cards, then Cancel and Create
// job. Specs: agent-os/specs/2026-12-18-0900-web-new-job-drawer, 2026-12-22-1300-web-new-job-fields
import { type BusinessActions, leadSources } from "@jovi/shared";
import type { CSSProperties } from "react";
import { t } from "../../../i18n";
import { Banner, Button, Drawer } from "../../ui";
import { draftLength, foundLine, isLastAddress, pricePlaceholder, whoOptions } from "../form";
import { JOB_EXISTS, type NewJobForm, useNewJob } from "../hooks/use-new-job";
import { CustomFieldInput } from "./CustomFieldInput";
import { Card, ChipGroup, Note, Problem, TextInput } from "./Fields";
import { LengthChips } from "./LengthChips";
import { choiceRow, fieldset, inputStyle, labelText, note, twoColumns } from "./looks";
import { WhenField } from "./WhenField";

const body: CSSProperties = { display: "flex", flexDirection: "column", gap: "var(--space-lg)" };
const column: CSSProperties = { display: "flex", flexDirection: "column", gap: "var(--space-xs)" };
/** Read by screen readers only: the card's title already shows the words. */
const hidden: CSSProperties = {
  position: "absolute",
  inlineSize: 1,
  blockSize: 1,
  overflow: "hidden",
  clipPath: "inset(50%)",
  whiteSpace: "nowrap",
};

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

/** Name and Phone, Email (optional), Address, then the apt note. */
function Customer({ form }: { form: NewJobForm }) {
  const { draft, errors, customer } = form;
  return (
    <Card title={t("newJob.customer")}>
      <div style={twoColumns}>
        <TextInput
          field="customerName"
          name="customerName"
          label={t("newJob.name")}
          value={draft.customerName}
          error={errors.customerName}
          onChange={(value) => form.setField("customerName", value)}
        />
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
      </div>
      <TextInput
        field="customerEmail"
        name="customerEmail"
        label={t("newJob.email")}
        type="email"
        inputMode="email"
        placeholder={t("newJob.email.placeholder")}
        value={draft.email}
        error={errors.customerEmail}
        onChange={(value) => form.setField("email", value)}
      >
        <Note>{t("newJob.email.hint")}</Note>
      </TextInput>
      <Address form={form} />
      <TextInput
        field="aptNote"
        name="aptNote"
        label={t("newJob.aptNote")}
        placeholder={t("newJob.aptNote.placeholder")}
        value={draft.aptNote}
        onChange={(value) => form.setField("aptNote", value)}
      />
    </Card>
  );
}

/** The Job type list, or its loading, failed or empty line in its place. */
function JobTypeSelect({ form }: { form: NewJobForm }) {
  const { draft, errors, jobTypes } = form;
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
  ) : null;
  return (
    <div data-field="jobTypeId" style={column}>
      {state ? (
        <>
          <span style={labelText}>{t("newJob.jobType")}</span>
          {state}
        </>
      ) : (
        <label style={column}>
          <span style={labelText}>{t("newJob.jobType")}</span>
          <select
            name="jobTypeId"
            value={draft.jobTypeId ?? ""}
            aria-invalid={errors.jobTypeId ? true : undefined}
            onChange={(event) => form.setJobType(event.target.value || null)}
            style={inputStyle(Boolean(errors.jobTypeId))}
          >
            <option value="">{t("newJob.jobType.pick")}</option>
            {(jobTypes.data ?? []).map((one) => (
              <option key={one.id} value={one.id}>
                {one.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <Problem path="jobTypeId" message={errors.jobTypeId} />
    </div>
  );
}

/** One checkbox row, off until pressed. */
function Urgent({ form }: { form: NewJobForm }) {
  const { urgent } = form.draft;
  return (
    <label data-field="urgent" style={choiceRow(urgent)}>
      <input
        type="checkbox"
        name="urgent"
        checked={urgent}
        onChange={(event) => form.setField("urgent", event.target.checked)}
      />
      <span style={column}>
        {t("newJob.urgent")}
        <span style={note}>{t("newJob.urgent.hint")}</span>
      </span>
    </label>
  );
}

/** Where the customer found the business; pressing the chosen one clears it. */
function LeadSourceChips({ form }: { form: NewJobForm }) {
  const { draft, errors } = form;
  return (
    <ChipGroup
      field="leadSource"
      legend={t("newJob.leadSource")}
      choices={leadSources.map((source) => ({
        id: source,
        label: t(`jobs.detail.source.${source}`),
        selected: source === draft.leadSource,
      }))}
      onPick={(id) =>
        form.setField(
          "leadSource",
          leadSources.find((source) => source === id && source !== draft.leadSource) ?? null,
        )
      }
      error={errors.leadSource}
    />
  );
}

/** Job type and Price, then Length, the type's own fields, When, Urgent, lead source and notes. */
function Job({ form }: { form: NewJobForm }) {
  const { draft, errors, jobType } = form;
  return (
    <Card title={t("newJob.job")}>
      <div style={twoColumns}>
        <JobTypeSelect form={form} />
        <TextInput
          field="quotedPriceCents"
          name="price"
          path="quotedPriceCents"
          label={t("newJob.price")}
          inputMode="decimal"
          placeholder={pricePlaceholder(jobType)}
          value={draft.price}
          error={errors.quotedPriceCents}
          onChange={(value) => form.setField("price", value)}
        />
      </div>
      {jobType ? (
        // A new job type starts again, so a box left open for the old one closes.
        <LengthChips
          key={jobType.id}
          minutes={draftLength(draft, jobType)}
          error={errors.durationMinutes}
          onChange={(minutes) => form.setField("durationMinutes", minutes)}
        />
      ) : null}
      {jobType && jobType.fields.length > 0 ? (
        <div style={twoColumns}>
          {jobType.fields.map((field) => (
            <CustomFieldInput
              key={field.key}
              field={field}
              value={draft.customFields[field.key]}
              error={errors[`customFields.${field.key}`]}
              onChange={(value) => form.setCustomField(field.key, value)}
            />
          ))}
        </div>
      ) : null}
      <WhenField form={form} />
      <Urgent form={form} />
      <LeadSourceChips form={form} />
      <TextInput
        field="notes"
        name="notes"
        label={t("newJob.notes")}
        value={draft.notes}
        error={errors.notes}
        onChange={(value) => form.setField("notes", value)}
      />
    </Card>
  );
}

/** Send to free techs or Leave unassigned; hidden without `job.assign`. */
function WhoGetsIt({ form }: { form: NewJobForm }) {
  const options = whoOptions({ ...form.can, who: form.draft.who });
  if (options.length === 0) return null;
  return (
    <Card title={t("newJob.whoGetsIt")} line={form.whoLine}>
      <fieldset data-field="who" style={{ ...fieldset, ...column, gap: "var(--space-sm)" }}>
        <legend style={hidden}>{t("newJob.whoGetsIt")}</legend>
        {options.map((one) => (
          <label key={one.id} style={choiceRow(one.selected)}>
            <input
              type="radio"
              name="who"
              value={one.id}
              checked={one.selected}
              onChange={() => form.setField("who", one.id)}
            />
            {t(`newJob.who.${one.id}`)}
          </label>
        ))}
      </fieldset>
    </Card>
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
    case "no_techs":
      return t("newJob.offers.noTechs");
    case "dispatch_offline":
      return t("newJob.offers.offline");
    case "dispatch_failed":
      return t("newJob.offers.failed", { message: outcome.message });
    default:
      return Object.keys(errors).length > 0 ? t("newJob.check") : null;
  }
}

function Footer({ form }: { form: NewJobForm }) {
  const said = outcomeNote(form);
  const kind = form.outcome?.kind;
  const words = (
    <p role="status" style={{ ...note, flex: 1, alignSelf: "center" }}>
      {form.saveFailed ? t("newJob.draftNotSaved") : said}
    </p>
  );
  // The job exists: only the offer is left, so the form's buttons are gone.
  if (kind && JOB_EXISTS.has(kind)) {
    return (
      <>
        {words}
        {kind === "dispatch_offline" ? (
          <Button variant="ghost" disabled={form.sending} onPress={form.tryAgain}>
            {t("newJob.retry")}
          </Button>
        ) : null}
        <Button onPress={form.done}>{t("newJob.done")}</Button>
      </>
    );
  }
  return (
    <>
      {words}
      {/* Cancel keeps the draft in the tab, like the X. */}
      <Button variant="ghost" onPress={form.close}>
        {t("newJob.cancel")}
      </Button>
      <Button disabled={form.sending || !form.jobTypes.isSuccess} onPress={form.submit}>
        {kind === "open_job" ? t("newJob.createAnyway") : t("newJob.create")}
      </Button>
    </>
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
    <Drawer open title={t("newJob.title")} onClose={form.close} footer={<Footer form={form} />}>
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
        <Job form={form} />
        <WhoGetsIt form={form} />
      </div>
    </Drawer>
  );
}
