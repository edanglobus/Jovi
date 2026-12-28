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
  /** Drawn under the first group that can be swiped. */
  hint?: DayHint | null | undefined;
  /** Any row was swiped, the hint here or not. */
  onSwiped?: (() => void) | undefined;
  /** The job whose step is on its way. */
  movingId?: string | null;
};

export function DaySteps<Press = DayPress>({ groups, hint, ...row }: Steps<Press>) {
  const first = hint && groups.find(hasSwipes);
  return groups.map((group) => (
    <Group key={group.id} group={group} hint={group === first ? hint : null} {...row} />
  ));
}

type RowOf<Press> = DayGroup<Press>["rows"][number];

function Group<Press>({
  group: { title, color, end, rows },
  onPress,
  hint,
  onSwiped,
  movingId,
}: Omit<Steps<Press>, "groups"> & { group: DayGroup<Press> }) {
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
            isMoving={row.id === movingId}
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
  isMoving,
  ...hint
}: {
  row: RowOf<Press>;
  onPress: (press: Press) => void;
  isMoving: boolean;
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
      {...(isMoving && !action && { end: { ...words.end, under: t("working.saving") } })}
      action={
        action ? { ...does(action), ...(isMoving && { busy: t("working.saving") }) } : undefined
      }
      onPress={press ? () => onPress(press) : undefined}
      swipe={swipe.map(does)}
      forward={forward ? does(forward) : undefined}
    />
  );
}
