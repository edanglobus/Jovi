// Web StepSection: two steps with a late job, and what is done closed; wide and narrow.
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Button } from "./Button";
import { GroupCard } from "./GroupCard";
import { ListRow } from "./ListRow";
import { StepSection } from "./StepSection";

export default { title: "Web/StepSection" } satisfies Meta;

function Day() {
  const button = (words: string) => (
    <Button variant="secondary" size="sm">
      {words}
    </Button>
  );
  return (
    <GroupCard title="Today's jobs" line="1 is late">
      <StepSection title="Needs a tech" line="Nobody has it yet" count={1} tone="warning">
        <ListRow
          time="2:15 PM"
          title="Nina Patel · House lockout"
          line="Waiting 20 min"
          tone="warning"
          end={button("Assign")}
          amount="$150.00"
        />
      </StepSection>
      <StepSection title="On the way" line="Driving to the customer" count={1} tone="info" hollow>
        <ListRow
          time="1:00 PM"
          title="Owen Clark · House lockout"
          line="Chris is 1 h 15 min late"
          tone="warning"
          end={button("Call Chris")}
          amount="$140.00"
        />
      </StepSection>
      <StepSection title="Done" line="Closed today" count={5} tone="success" folds>
        <ListRow time="9:00 AM" title="James Carter · Rekey" line="Mike Reyes" />
      </StepSection>
    </GroupCard>
  );
}

export const WideAndNarrow: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-6 bg-bg-page p-6 font-sans">
      <div className="max-w-[720px]">
        <Day />
      </div>
      <div className="w-[342px]">
        <Day />
      </div>
    </div>
  ),
};
