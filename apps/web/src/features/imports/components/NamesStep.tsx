// Step 3: who the techs of the file are, and which of the business's job types its words mean.
import type { ImportPicture } from "@jovi/shared";
import { Button, GroupCard, Select, type SelectOption } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { withJobType, withTech } from "../choices";
import type { ImportView } from "../hooks/use-import";
import { jobsText } from "../words";
import { StepFoot } from "./StepFrame";

/** The option for "none of ours": the name stays, or a new type is added. */
const NONE = "";

function NameRow({
  name,
  line,
  value,
  options,
  onPick,
}: {
  name: string;
  line: string;
  value: string | null;
  options: SelectOption[];
  onPick: (id: string | null) => void;
}) {
  return (
    <li className="import-name">
      <span>
        <b>{name}</b>
        <small>{line}</small>
      </span>
      <Select
        className="import-select"
        label={t("imports.goesTo", { column: name })}
        value={value ?? NONE}
        onChange={(event) => onPick(event.target.value === NONE ? null : event.target.value)}
        options={options}
      />
    </li>
  );
}

const optionsOf = (none: string, all: readonly { id: string; name: string }[]): SelectOption[] => [
  { value: NONE, label: none },
  ...all.map((one) => ({ value: one.id, label: one.name })),
];

const chosen = <T extends { name: string }>(all: readonly T[] | undefined, name: string) =>
  all?.find((one) => one.name === name);

export function NamesStep({ view, picture }: { view: ImportView; picture: ImportPicture }) {
  const { techs, jobTypes, team, businessJobTypes } = picture;
  const { choices, change, busy } = view;
  const line = (jobs: number, more: string | null) =>
    more === null ? jobsText(jobs) : `${jobsText(jobs)}, ${more}`;
  return (
    <>
      <div className="import-two">
        {techs.length > 0 ? (
          <GroupCard
            title={t("imports.techs.title")}
            line={t("imports.techs.line", { count: techs.length })}
          >
            {techs.map(({ name, jobs, techId }) => {
              const pick = chosen(choices.techs, name);
              const value = pick ? pick.techId : techId;
              return (
                <NameRow
                  key={name}
                  name={name}
                  line={line(jobs, value === null ? t("imports.techs.none") : null)}
                  value={value}
                  options={optionsOf(t("imports.techs.keep"), team)}
                  onPick={(id) => change((now) => withTech(now, name, id))}
                />
              );
            })}
          </GroupCard>
        ) : null}
        <GroupCard
          title={t("imports.types.title")}
          line={t("imports.types.line", { count: jobTypes.length })}
        >
          {jobTypes.map(({ name, jobs, jobTypeId, newName }) => {
            const pick = chosen(choices.jobTypes, name);
            const value = pick ? pick.jobTypeId : jobTypeId;
            return (
              <NameRow
                key={name}
                name={name || t("imports.types.empty")}
                line={line(jobs, value === null ? t("imports.types.new") : null)}
                value={value}
                options={optionsOf(t("imports.types.add", { name: newName }), businessJobTypes)}
                onPick={(id) => change((now) => withJobType(now, name, id))}
              />
            );
          })}
        </GroupCard>
      </div>
      <StepFoot line={t("imports.techs.foot")} onBack={() => view.goTo("columns")}>
        <Button loading={busy} onClick={() => view.goTo("check")}>
          {t("imports.next")}
        </Button>
      </StepFoot>
    </>
  );
}
