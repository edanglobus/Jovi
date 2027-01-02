// Web PictureChoices (design/v4/backgrounds/web-appearance): one pick from small pictures, the name under
// each. A radio group, as ChoiceTiles: the arrow keys move the pick.
import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import type { ReactNode } from "react";
import type { Choice } from "./ChoiceChips";
import { Icon } from "./Icon";

const GRID =
  "grid grid-cols-3 gap-x-4 gap-y-6 @min-[480px]:flex @min-[480px]:flex-wrap @min-[480px]:gap-x-11";

export type PictureChoice<T extends string> = Choice<T> & {
  /** Fills the frame's width; the frame cuts its corners. Hidden from screen readers. */
  picture: ReactNode;
};

export type PictureChoicesProps<T extends string> = {
  /** For screen readers: the card's title says it to the eye. */
  label: string;
  picked: T;
  onPick: (value: T) => void;
} & (
  | { choices: readonly PictureChoice<T>[]; groups?: undefined }
  /** Many choices: still one pick, each part under its title. */
  | { groups: readonly PictureGroup<T>[]; choices?: undefined }
);

export type PictureGroup<T extends string> = {
  title: string;
  choices: readonly PictureChoice<T>[];
};

export function PictureChoices<T extends string>({
  label,
  choices,
  groups,
  picked,
  onPick,
}: PictureChoicesProps<T>) {
  return (
    <div className="@container font-sans">
      <RadioGroup
        aria-label={label}
        value={picked}
        onValueChange={(value) => onPick(value as T)}
        className={groups ? "flex flex-col gap-7" : GRID}
      >
        {groups ? (
          groups.map((group) => (
            <section key={group.title} aria-label={group.title}>
              <h3 className="m-0 mb-3.5 text-body font-[600] text-text-primary">{group.title}</h3>
              <div className={GRID}>
                <Pictures choices={group.choices} picked={picked} />
              </div>
            </section>
          ))
        ) : (
          <Pictures choices={choices} picked={picked} />
        )}
      </RadioGroup>
    </div>
  );
}

function Pictures<T extends string>({
  choices,
  picked,
}: {
  choices: readonly PictureChoice<T>[];
  picked: T;
}) {
  return choices.map((choice) => (
    <Radio.Root
      key={choice.value}
      value={choice.value}
      className="group m-0 box-border flex min-w-0 cursor-pointer select-none flex-col gap-3 border-0 bg-transparent p-0 text-body-small text-text-secondary outline-none hover:text-text-primary data-checked:font-[600] data-checked:text-text-primary @min-[480px]:w-[134px]"
    >
      <span
        aria-hidden="true"
        className="block overflow-clip rounded-[20px] border border-solid border-border-strong outline-2 outline-offset-2 outline-transparent outline-solid group-focus-visible:ring-4 group-focus-visible:ring-focus-ring group-data-checked:border-transparent group-data-checked:outline-fg-brand"
      >
        {choice.picture}
      </span>
      <span className="flex items-start justify-center gap-1.5 text-center">
        {choice.value === picked ? (
          <span aria-hidden="true" className="flex h-5 shrink-0 items-center text-fg-brand">
            <Icon name="circle-check" size={18} />
          </span>
        ) : null}
        <span className="min-w-0 wrap-anywhere">{choice.label}</span>
      </span>
    </Radio.Root>
  ));
}
