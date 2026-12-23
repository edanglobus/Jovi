// Web EmptyRow in a GroupCard: a day with no jobs, all done, and rows to come (design/v4/empty-states).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Button } from "./Button";
import { EmptyRow } from "./EmptyRow";
import { GroupCard } from "./GroupCard";
import { HourLines } from "./HourLines";
import { OutlineRows } from "./OutlineRows";

const meta: Meta = { title: "Web/EmptyRow" };
export default meta;

export const InCards: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-6 bg-bg-page p-6 font-sans">
      <GroupCard
        title="Needs you"
        empty={
          <EmptyRow
            tone="done"
            title="Nothing needs you right now"
            body="Late jobs, jobs with no tech and money to settle show here."
          />
        }
      />
      <GroupCard
        title="Today's schedule"
        empty={
          <>
            <EmptyRow
              title="Your first job goes here"
              body="When a customer calls, add the job and send it to a tech."
            >
              <Button variant="secondary" size="sm" icon="plus">
                New job
              </Button>
            </EmptyRow>
            <HourLines hours={["9 AM", "12 PM", "3 PM", "6 PM"]} />
          </>
        }
      />
      <GroupCard
        title="Customers"
        empty={
          <>
            <EmptyRow icon="users" title="Your first customer shows here" />
            <OutlineRows />
          </>
        }
      />
    </div>
  ),
};
