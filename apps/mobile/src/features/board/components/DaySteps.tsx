// The day's jobs by step in the new look (B899), and the jobs of later days. Words: ../day-look.ts.
import { JobRow, StepGroup, SwipeHint } from "@jovi/ui";
import { useState } from "react";
import { t } from "../../../i18n";
import { type DayGroup, type DayHint, type DayPress, hasSwipes } from "../day-look";

/** As many jobs of a step show at once, so one busy step doesn't push the others out of sight. */
const SHOWN = 3;

/** `Press`: what a press of this page's rows does; the owner's by default. */
type Steps<Press> = {
  groups: readonly DayGroup<Press>[];
  onPress: (press: Press) => void;
  hint?: DayHint | null | undefined;
};

export function DaySteps<Press = DayPress>({ groups, onPress, hint }: Steps<Press>) {
  const first = hint && groups.find(hasSwipes);
  return groups.map((group) => (
    <Group
      key={group.id}
      group={group}
      onPress={onPress}
      hint={group === first ? hint : null}
      onSwiped={hint?.onDone}
    />
  ));
}

type RowOf<Press> = DayGroup<Press>["rows"][number];

function Group<Press>({
  group: { title, color, end, rows },
  onPress,
  hint,
  onSwiped,
}: {
  group: DayGroup<Press>;
  onPress: (press: Press) => void;
  hint: DayHint | null | undefined;
  onSwiped: (() => void) | undefined;
}) {
  const [showsAll, setShowsAll] = useState(false);
  const hidden = showsAll ? 0 : rows.length - SHOWN;
  const shown = hidden > 0 ? rows.slice(0, SHOWN) : rows;
  const count = Math.max(hidden, 0);
  return (
    <>
      <StepGroup
        title={title}
        color={color}
        end={end}
        more={
          count > 0
            ? { label: t("day.showMore", { count }), onPress: () => setShowsAll(true) }
            : undefined
        }
      >
        {shown.map((row, index) => (
          <Row
            key={row.id}
            row={row}
            onPress={onPress}
            isPeeking={index === 0 && hint?.isPeeking === true}
            onSwiped={onSwiped}
          />
        ))}
      </StepGroup>
      {hint ? (
        <SwipeHint words={hint.words} done={{ label: t("day.gotIt"), onPress: hint.onDone }} />
      ) : null}
    </>
  );
}

function Row<Press>({
  row: { id: _, press, action, swipe, forward, ...words },
  onPress,
  ...hint
}: {
  row: RowOf<Press>;
  onPress: (press: Press) => void;
  isPeeking: boolean;
  onSwiped: (() => void) | undefined;
}) {
  const does = <Button extends { press: Press }>({ press: what, ...button }: Button) => ({
    ...button,
    onPress: () => onPress(what),
  });
  return (
    <JobRow
      {...words}
      {...hint}
      action={action ? does(action) : undefined}
      onPress={press ? () => onPress(press) : undefined}
      swipe={swipe.map(does)}
      forward={forward ? does(forward) : undefined}
    />
  );
}
