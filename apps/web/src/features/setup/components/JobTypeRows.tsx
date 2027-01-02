// The ticked list of setup step 3 (B322, design v4/onboarding/web-setup-3-jobs-and-prices).
import type { JobTypeLineCode } from "@jovi/shared";
import { Checkbox, Input, RowButton, TextLink } from "@jovi/ui/web";
import { useEffect, useId, useState } from "react";
import { type TextKey, t } from "../../../i18n";
import { useIsNewLook } from "../../new-look";
import { lineText } from "../../ui";
import type { SetupJobTypesState } from "../hooks/use-setup-job-types";
import type { JobTypeRow } from "../job-types-steps";

type Rows = SetupJobTypesState;

function Line({ id, line }: { id: string; line: JobTypeLineCode | undefined }) {
  return line ? (
    <p id={id} role="alert" className="setup-line" data-wrong="">
      {lineText(line)}
    </p>
  ) : null;
}

function Prices({ row, state, name }: { row: JobTypeRow; state: Rows; name: string }) {
  const lineId = useId();
  const line = state.lines[row.key]?.price;
  const box = (side: "min" | "max", label: TextKey, placeholder: TextKey) => (
    <Input
      hideLabel
      label={t(label, { name })}
      placeholder={t(placeholder)}
      inputMode="decimal"
      autoComplete="off"
      value={row.typed[side]}
      readOnly={state.busy}
      onChange={({ target }) => state.type(row.key, { [side]: target.value })}
      aria-invalid={line ? true : undefined}
      aria-describedby={line ? lineId : undefined}
    />
  );
  return (
    <>
      <div className="setup-prices">
        {box("min", "setUpJobTypes.fromOf", "setUpJobTypes.from")}
        <span>{t("setUpJobTypes.between")}</span>
        {box("max", "setUpJobTypes.toOf", "setUpJobTypes.to")}
      </div>
      <Line id={lineId} line={line} />
    </>
  );
}

/** The new look (B959, picture 42): the two fields come with a press, not 16 empty boxes at once. */
function PriceCell(props: { row: JobTypeRow; state: Rows; name: string }) {
  const { row, state, name } = props;
  const isNewLook = useIsNewLook();
  const [isOpen, setOpen] = useState(false);
  const hasPrice = row.typed.min.trim() !== "" || row.typed.max.trim() !== "";
  // Stays open once there is a price: clearing it to type another must not take the field away.
  if (hasPrice && !isOpen) setOpen(true);
  if (!isNewLook || isOpen || state.lines[row.key]?.price) return <Prices {...props} />;
  return (
    <RowButton
      icon="plus"
      className="setup-add-price"
      aria-label={t("setUpJobTypes.addPriceOf", { name })}
      disabled={state.busy}
      onClick={() => setOpen(true)}
    >
      {t("setUpJobTypes.addPrice")}
    </RowButton>
  );
}

function Row({ row, state }: { row: JobTypeRow; state: Rows }) {
  const id = useId();
  const nameId = `${id}-name`;
  const name = row.typed.name.trim() || t("setUpJobTypes.name");
  const line = state.lines[row.key]?.name;
  const isNew = state.focusKey === row.key;
  // Only a row just added asks for the focus, once, when it shows.
  useEffect(() => {
    if (isNew) document.getElementById(nameId)?.focus();
  }, [isNew, nameId]);
  return (
    <li className="setup-job" data-off={row.isTicked ? undefined : ""}>
      <Checkbox
        className="setup-job-tick"
        label={name}
        hideLabel={row.isOwn}
        checked={row.isTicked}
        readOnly={state.busy}
        onCheckedChange={(isTicked) => state.tick(row.key, isTicked)}
      />
      {row.isOwn ? (
        <div className="setup-job-name">
          <Input
            id={nameId}
            hideLabel
            label={t("setUpJobTypes.name")}
            placeholder={t("setUpJobTypes.name")}
            autoComplete="off"
            value={row.typed.name}
            readOnly={state.busy}
            onChange={({ target }) => state.type(row.key, { name: target.value })}
            aria-invalid={line ? true : undefined}
            aria-describedby={line ? `${id}-line` : undefined}
          />
        </div>
      ) : null}
      {row.isTicked ? <PriceCell row={row} state={state} name={name} /> : null}
      <Line id={`${id}-line`} line={line} />
    </li>
  );
}

export function JobTypeRows({ state }: { state: Rows }) {
  return (
    <>
      <ul className="setup-jobs">
        {state.rows.map((row) => (
          <Row key={row.key} row={row} state={state} />
        ))}
      </ul>
      <TextLink align="start" disabled={state.busy} onClick={state.add}>
        {t("setUpJobTypes.add")}
      </TextLink>
    </>
  );
}
