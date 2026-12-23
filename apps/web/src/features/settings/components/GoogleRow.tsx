// The Google reviews row (B295, a row since B474): search, pick a place, or remove the saved one.
import type { GooglePlace } from "@jovi/shared";
import { Button, Icon, Input } from "@jovi/ui/web";
import { useId, useState } from "react";
import { t } from "../../../i18n";
import { placeCards } from "../business-details";
import { type PlaceSearch, usePlaceSearch } from "../hooks/use-place-search";
import { useRowForm } from "../hooks/use-row-form";
import type { DetailsRowProps } from "./ContactRows";
import { PlaceCard } from "./PlaceCard";
import { EditableRow, RowForm } from "./SettingRow";

function SearchNote({ search }: { search: PlaceSearch }) {
  if (search.kind === "searching") {
    return <p className="settings-note">{t("settings.google.searching")}</p>;
  }
  if (search.kind === "failed") {
    return (
      <p role="status" className="settings-problem">
        {t(search.error)}
      </p>
    );
  }
  if (search.kind === "found" && search.places.length === 0) {
    return <p className="settings-note">{t("settings.google.none")}</p>;
  }
  return null;
}

function GoogleForm({ rows, business, save }: DetailsRowProps) {
  const [searchText, setSearchText] = useState("");
  const search = usePlaceSearch(business.id, searchText);
  const group = useId();
  const form = useRowForm<GooglePlace | null>({
    row: rows,
    start: business.googlePlace,
    isSame: (a, b) => a?.placeId === b?.placeId,
    hasDraft: searchText.trim() !== "",
    send: (googlePlace) => save({ googlePlace }),
  });
  const picked = form.value;
  return (
    <RowForm row={rows} form={form}>
      <Input
        label={t("settings.google.search")}
        autoComplete="off"
        maxLength={200}
        value={searchText}
        readOnly={form.busy}
        onChange={({ target }) => setSearchText(target.value)}
        onKeyDown={(event) => {
          // Enter searches in people's minds; it must not save and close the row.
          if (event.key === "Enter") event.preventDefault();
        }}
        error={form.errorOf("googlePlace")}
      />
      <SearchNote search={search} />
      {placeCards(picked, search.kind === "found" ? search.places : []).map((place) => (
        <PlaceCard
          key={place.placeId}
          place={place}
          group={group}
          picked={picked?.placeId === place.placeId}
          busy={form.busy}
          onPick={() => form.change(place)}
        />
      ))}
      {picked ? (
        <div>
          <Button
            variant="secondary"
            size="sm"
            disabled={form.busy}
            onClick={() => form.change(null)}
          >
            {t("settings.google.remove")}
          </Button>
        </div>
      ) : null}
      <p className="settings-info">
        <Icon name="info" size={16} />
        {t("settings.google.info")}
      </p>
    </RowForm>
  );
}

export function GoogleRow(props: DetailsRowProps) {
  const place = props.business.googlePlace;
  return (
    <EditableRow
      rows={props.rows}
      rowKey="google"
      title={t("settings.google.title")}
      value={place && place.name}
      note={[place?.address, t("settings.google.opens")].filter(Boolean).join(" · ")}
      form={() => <GoogleForm {...props} />}
    />
  );
}
