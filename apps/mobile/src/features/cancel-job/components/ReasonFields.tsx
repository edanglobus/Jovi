// Why it is canceled, and a note: the same for one job and for several.
import { GroupCard, Input, ListRow } from "@jovi/ui";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { NoteRow } from "../../shell";
import { CANCEL_NOTE_MAX, CANCEL_REASONS, type cancelSheetStart } from "../cancel";

type Form = ReturnType<typeof cancelSheetStart>;

export function ReasonFields({
  form,
  onChange,
  disabled,
}: {
  form: Form;
  onChange: (next: Form) => void;
  disabled: boolean;
}) {
  const isNewLook = useIsNewLook();
  const note = {
    label: t("board.cancel.note"),
    value: form.note,
    onChangeText: (text: string) => onChange({ ...form, note: text }),
    maxLength: CANCEL_NOTE_MAX,
    // Free text may be personal: keep it out of keyboard prediction.
    autoCorrect: false,
    autoComplete: "off",
  } as const;
  return (
    <>
      <GroupCard role="radiogroup" aria-label={t("board.cancel.reasonLabel")}>
        {CANCEL_REASONS.map((reason) => (
          <ListRow
            key={reason.value}
            title={t(reason.label)}
            picked={reason.value === form.choice}
            disabled={disabled}
            onPress={() => onChange({ ...form, choice: reason.value })}
          />
        ))}
      </GroupCard>
      {isNewLook ? (
        <NoteRow {...note} readOnly={disabled} />
      ) : (
        <Input {...note} multiline disabled={disabled} />
      )}
    </>
  );
}
