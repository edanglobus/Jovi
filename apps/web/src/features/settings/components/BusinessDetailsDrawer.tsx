// The Business details drawer (B295, design settings-business-details-google-review-link.png):
// the Business card, the Logo card (B148), the Settle-up day card (B195) and the Google review
// link card, Cancel and Save. Logo changes apply at once; Save sends only the text fields.
import type { GooglePlace } from "@jovi/shared";
import { type CSSProperties, type ReactNode, useId, useRef, useState } from "react";
import { t } from "../../../i18n";
import { Button, Drawer, ErrorState, Icon, LoadingState, TextField, text } from "../../ui";
import { placeCards, settleUpDays } from "../business-details";
import { useBusinessDetails } from "../hooks/use-business-details";
import { fileSize, useBusinessLogo } from "../hooks/use-business-logo";
import { type PlaceSearch, usePlaceSearch } from "../hooks/use-place-search";
import { PlaceCard } from "./PlaceCard";

type Details = ReturnType<typeof useBusinessDetails>;

const card: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "var(--space-md)",
  padding: "var(--space-lg)",
  marginBlockEnd: "var(--space-lg)",
  borderRadius: "var(--radius-lg)",
  background: "var(--color-surface)",
  border: "1px solid var(--color-separator)",
};

const note = (color: string): CSSProperties => ({ ...text("footnote"), margin: 0, color });

function Card({ title, body, children }: { title: string; body: string; children: ReactNode }) {
  return (
    <section style={card}>
      <div>
        <h3 style={{ ...text("headline"), margin: 0, color: "var(--color-ink)" }}>{title}</h3>
        <p style={note("var(--color-ink-muted)")}>{body}</p>
      </div>
      {children}
    </section>
  );
}

/** Mounted only while open, so each opening reads the business and starts a new search. */
export function BusinessDetailsDrawer({
  businessId,
  onClose,
}: {
  businessId: string;
  onClose: () => void;
}) {
  const details = useBusinessDetails(businessId, onClose);
  return (
    <Drawer
      open
      title={t("settings.businessDetails")}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onPress={onClose}>
            {t("settings.cancel")}
          </Button>
          <Button onPress={() => void details.save()} disabled={!details.form || details.busy}>
            {t("settings.save")}
          </Button>
        </>
      }
    >
      {details.state === "loading" ? <LoadingState label={t("settings.loading")} /> : null}
      {details.state === "failed" ? (
        <ErrorState title={t("settings.loadFailed")} onRetry={details.retry} />
      ) : null}
      {details.state === "ready" ? (
        <>
          {details.failure ? (
            <p role="alert" style={note("var(--color-danger)")}>
              {t(details.failure)}
            </p>
          ) : null}
          <BusinessCard details={details} />
          <LogoCard businessId={businessId} />
          <SettleUpCard details={details} />
          <GoogleCard businessId={businessId} details={details} />
        </>
      ) : null}
    </Drawer>
  );
}

function BusinessCard({ details }: { details: Details }) {
  return (
    <Card title={t("settings.business.title")} body={t("settings.business.body")}>
      <TextField
        label={t("settings.business.name")}
        value={details.form?.name ?? ""}
        onChange={details.setName}
        maxLength={80}
        error={details.errors.name}
      />
      <TextField
        label={t("settings.business.phone")}
        value={details.form?.phone ?? ""}
        onChange={details.setPhone}
        inputMode="tel"
        error={details.errors.phone}
      />
      <TextField label={t("settings.business.address")} value={details.address} readOnly />
    </Card>
  );
}

const dropZone = (red: boolean): CSSProperties => ({
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  gap: "var(--space-xs)",
  padding: "var(--space-lg)",
  borderRadius: "var(--radius-md)",
  border: `1px dashed ${red ? "var(--color-danger)" : "var(--color-separator)"}`,
  background: "var(--color-surface)",
  color: red ? "var(--color-danger)" : "var(--color-ink)",
  cursor: "pointer",
  font: "inherit",
});

/** B148 (design 269:13036, 269:13232, 269:13447): add, replace or remove the logo at once. */
function LogoCard({ businessId }: { businessId: string }) {
  const logo = useBusinessLogo(businessId);
  const input = useRef<HTMLInputElement>(null);
  const red = logo.problem?.kind === "bad_file";
  const choose = () => input.current?.click();
  const shown = logo.logo;
  return (
    <Card title={t("settings.logo.title")} body={t("settings.logo.body")}>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) logo.upload(file);
        }}
      />
      {logo.state === "failed" ? (
        <p style={note("var(--color-ink-muted)")}>{t("settings.logo.loadFailed")}</p>
      ) : null}
      {shown ? (
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
          <img
            src={shown.url}
            alt={t("settings.logo.alt")}
            width={48}
            height={48}
            style={{ borderRadius: "var(--radius-md)", objectFit: "contain" }}
          />
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ ...text("body"), margin: 0, color: "var(--color-ink)" }}>
              {shown.fileName}
            </p>
            <p style={note("var(--color-ink-muted)")}>{fileSize(shown.sizeBytes)}</p>
          </div>
          <Button variant="ghost" onPress={choose} disabled={logo.busy}>
            {t("settings.logo.replace")}
          </Button>
          <Button variant="ghost" onPress={logo.remove} disabled={logo.busy}>
            {t("settings.logo.remove")}
          </Button>
        </div>
      ) : null}
      {logo.state === "ready" && (!shown || red) ? (
        <button
          type="button"
          onClick={choose}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            const file = event.dataTransfer.files[0];
            if (file) logo.upload(file);
          }}
          disabled={logo.busy}
          data-state={red ? "error" : undefined}
          aria-invalid={red || undefined}
          style={dropZone(red)}
        >
          <Icon name="plus" size={20} />
          <span style={text("headline")}>{t("settings.logo.upload")}</span>
          <span style={note(red ? "var(--color-danger)" : "var(--color-ink-muted)")}>
            {red && logo.problem ? logo.problem.message : t("settings.logo.rule")}
          </span>
        </button>
      ) : null}
      {logo.busy ? (
        <p role="status" style={note("var(--color-ink-muted)")}>
          {t("settings.logo.uploading")}
        </p>
      ) : null}
      {logo.problem?.kind === "failed" ? (
        <p role="alert" style={note("var(--color-danger)")}>
          {logo.problem.message}
        </p>
      ) : null}
    </Card>
  );
}

/** B195 (design 269:13036): the settle-up weekday; only shown, closing stays manual. */
function SettleUpCard({ details }: { details: Details }) {
  const field = useId();
  const picked = details.form?.settleUpWeekday ?? 0;
  return (
    <Card title={t("settings.settleUp.title")} body={t("settings.settleUp.body")}>
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-xs)" }}>
        <label htmlFor={field} style={{ ...text("subhead"), color: "var(--color-ink-muted)" }}>
          {t("settings.settleUp.day")}
        </label>
        <select
          id={field}
          value={String(picked)}
          onChange={(event) => details.pickDay(Number(event.target.value))}
          style={{
            ...text("body"),
            padding: "var(--space-md)",
            borderRadius: "var(--radius-md)",
            border: "1px solid var(--color-separator)",
            background: "var(--color-surface)",
            color: "var(--color-ink)",
          }}
        >
          {settleUpDays().map((one) => (
            <option key={one.weekday} value={String(one.weekday)}>
              {one.isDefault ? t("settings.settleUp.defaultDay", { day: one.name }) : one.name}
            </option>
          ))}
        </select>
      </div>
      <p style={note("var(--color-ink-muted)")}>
        {t("settings.settleUp.closes", { day: details.closes(picked) })}
      </p>
    </Card>
  );
}

function SearchNote({ search }: { search: PlaceSearch }) {
  if (search.kind === "searching") {
    return <p style={note("var(--color-ink-muted)")}>{t("settings.google.searching")}</p>;
  }
  if (search.kind === "failed") {
    return (
      <p role="status" style={note("var(--color-danger)")}>
        {t(search.error)}
      </p>
    );
  }
  if (search.kind === "found" && search.places.length === 0) {
    return <p style={note("var(--color-ink-muted)")}>{t("settings.google.none")}</p>;
  }
  return null;
}

function GoogleCard({ businessId, details }: { businessId: string; details: Details }) {
  const [searchText, setSearchText] = useState("");
  const search = usePlaceSearch(businessId, searchText);
  const group = useId();
  const picked: GooglePlace | null = details.form?.place ?? null;
  const cards = placeCards(picked, search.kind === "found" ? search.places : []);
  return (
    <Card title={t("settings.google.title")} body={t("settings.google.body")}>
      <TextField
        label={t("settings.google.search")}
        value={searchText}
        onChange={setSearchText}
        maxLength={200}
        error={details.errors.googlePlace}
      />
      <SearchNote search={search} />
      {cards.map((place) => (
        <PlaceCard
          key={place.placeId}
          place={place}
          group={group}
          picked={picked?.placeId === place.placeId}
          onPick={() => details.pick(place)}
        />
      ))}
      {picked ? (
        <div>
          <Button variant="ghost" onPress={() => details.pick(null)}>
            {t("settings.google.remove")}
          </Button>
        </div>
      ) : null}
      <p
        style={{
          ...text("subhead"),
          display: "flex",
          alignItems: "center",
          gap: "var(--space-sm)",
          margin: 0,
          padding: "var(--space-md) var(--space-lg)",
          borderRadius: "var(--radius-md)",
          background: "var(--color-accent-soft)",
          color: "var(--color-ink)",
        }}
      >
        <span style={{ display: "flex", color: "var(--color-accent)" }}>
          <Icon name="info" size={16} />
        </span>
        {t("settings.google.info")}
      </p>
    </Card>
  );
}
