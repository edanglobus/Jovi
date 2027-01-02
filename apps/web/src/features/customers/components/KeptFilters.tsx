// The mixes a person keeps (B1002): one press brings one back, and a name keeps what is picked now.
import { type CustomerMix, isSameMix, type SavedCustomerFilter } from "@jovi/shared";
import { Button, FilterPills, Input } from "@jovi/ui/web";
import { useState } from "react";
import { t } from "../../../i18n";

// As the contract.
const MAX_NAME = 60;

export function KeptFilters({
  kept,
  mix,
  onPick,
}: {
  kept: readonly SavedCustomerFilter[];
  mix: CustomerMix;
  onPick: (next: CustomerMix) => void;
}) {
  const title = t("customers.filter.yours");
  return (
    <>
      <span aria-hidden="true" className="me-2 text-label font-[600] text-text-primary">
        {title}
      </span>
      <FilterPills
        label={title}
        options={kept.map(({ id, name }) => ({ value: id, label: name }))}
        value={kept.find((one) => isSameMix(one, mix))?.id ?? null}
        onValueChange={(id) => {
          const one = kept.find((each) => each.id === id);
          if (one) onPick({ filters: one.filters, order: one.order });
        }}
      />
    </>
  );
}

/** The foot of Filters while the mix gets its name. */
export function KeepFilters({
  onKeep,
  onDone,
}: {
  onKeep: (name: string) => Promise<string | null>;
  onDone: () => void;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);
  return (
    <form
      className="m-0 flex min-w-0 flex-1 items-start gap-3"
      onSubmit={async (event) => {
        event.preventDefault();
        if (name.trim() === "" || isBusy) return;
        setIsBusy(true);
        const wrong = await onKeep(name.trim());
        setIsBusy(false);
        if (wrong === null) onDone();
        else setError(wrong);
      }}
    >
      <div className="min-w-0 flex-1">
        <Input
          autoFocus
          label={t("customers.filter.keepName")}
          hideLabel
          placeholder={t("customers.filter.keepHint")}
          maxLength={MAX_NAME}
          value={name}
          error={error}
          onChange={(event) => {
            setName(event.target.value);
            setError(undefined);
          }}
        />
      </div>
      <Button variant="secondary" size="sm" onClick={onDone}>
        {t("customers.edit.cancel")}
      </Button>
      <Button type="submit" size="sm" disabled={name.trim() === ""} loading={isBusy}>
        {t("customers.filter.keepSave")}
      </Button>
    </form>
  );
}
