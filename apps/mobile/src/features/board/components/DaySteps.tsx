// The day's jobs by step in the new look (B899), and the jobs of later days. Words: ../day-look.ts.
import { JobRow, StepGroup } from "@jovi/ui";
import { useState } from "react";
import { t } from "../../../i18n";
import type { DayGroup, DayPress } from "../day-look";

/** As many jobs of a step show at once, so one busy step doesn't push the others out of sight. */
const SHOWN = 3;

/** `Press`: what a press of this page's rows does; the owner's by default. */
type Steps<Press> = { groups: readonly DayGroup<Press>[]; onPress: (press: Press) => void };

export function DaySteps<Press = DayPress>({ groups, onPress }: Steps<Press>) {
  return groups.map((group) => <Group key={group.id} group={group} onPress={onPress} />);
}

function Group<Press>({
  group: { title, color, end, rows },
  onPress,
}: {
  group: DayGroup<Press>;
  onPress: (press: Press) => void;
}) {
  const [showsAll, setShowsAll] = useState(false);
  const hidden = showsAll ? 0 : rows.length - SHOWN;
  const shown = hidden > 0 ? rows.slice(0, SHOWN) : rows;
  return (
    <StepGroup
      title={title}
      color={color}
      end={end}
      more={
        hidden > 0
          ? { label: t("day.showMore", { count: hidden }), onPress: () => setShowsAll(true) }
          : undefined
      }
    >
      {shown.map(({ id, press, action, swipe, ...row }) => (
        <JobRow
          key={id}
          {...row}
          action={
            action
              ? {
                  label: action.label,
                  spoken: action.spoken,
                  onPress: () => onPress(action.press),
                }
              : undefined
          }
          onPress={press ? () => onPress(press) : undefined}
          swipe={swipe.map(({ press: does, ...button }) => ({
            ...button,
            onPress: () => onPress(does),
          }))}
        />
      ))}
    </StepGroup>
  );
}
