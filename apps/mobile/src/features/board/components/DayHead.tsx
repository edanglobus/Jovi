// The one blue card of Today (B899): how much of the day is done, and the most urgent thing of every business.
import { DayCard, FormNote } from "@jovi/ui";
import { type DayOfBoard, dayCard, dayProgress, mostUrgent } from "../day-look";
import { useDayPress } from "../hooks/use-day-press";

export function DayHead({ days, name }: { days: readonly DayOfBoard[]; name: string | null }) {
  const first = mostUrgent(days);
  return first ? <Head first={first} days={days} name={name} /> : null;
}

const nothing = () => undefined;

function Head({
  first,
  days,
  name,
}: {
  first: DayOfBoard;
  days: readonly DayOfBoard[];
  name: string | null;
}) {
  // A job without a page of its own has no button here, and the card only opens, calls or assigns.
  const { press, problem } = useDayPress(first.view.businessId, nothing, nothing);
  const { title, line, action } = dayCard(first, name);
  return (
    <>
      <DayCard
        progress={dayProgress(days)}
        title={title}
        line={line}
        action={
          action && !("job" in action.press)
            ? { label: action.label, spoken: action.spoken, onPress: () => press(action.press) }
            : undefined
        }
      />
      {problem ? <FormNote tone="error">{problem}</FormNote> : null}
    </>
  );
}
