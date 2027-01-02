// The mix gets its name. The same name again replaces the one kept before.
import { Button, Input } from "@jovi/ui";
import { useState } from "react";
import { t } from "../../../i18n";

/** As the contract. */
const MAX_NAME = 60;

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
  const keep = async () => {
    if (name.trim() === "" || isBusy) return;
    setIsBusy(true);
    const wrong = await onKeep(name.trim());
    setIsBusy(false);
    if (wrong === null) onDone();
    else setError(wrong);
  };
  return (
    <>
      <Input
        autoFocus
        isCard
        label={t("customers.filter.keepName")}
        placeholder={t("customers.filter.keepHint")}
        value={name}
        maxLength={MAX_NAME}
        returnKeyType="done"
        {...(error && { error })}
        onChangeText={(text) => {
          setName(text);
          setError(undefined);
        }}
        onSubmitEditing={() => void keep()}
      />
      <Button disabled={name.trim() === ""} loading={isBusy} onPress={() => void keep()}>
        {t("customers.filter.keepSave")}
      </Button>
    </>
  );
}
