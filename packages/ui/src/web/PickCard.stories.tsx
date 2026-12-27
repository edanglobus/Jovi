// Web PickCard: everyone free, two people picked, words in place of rows (design/v4/new-job-any-order).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { PickCard, PickPart, type PickRow, PickRows } from "./PickCard";

const meta: Meta = { title: "Web/PickCard" };
export default meta;

const nothing = () => undefined;
const choices = [
  { value: "me", label: "I'll do it", picked: false },
  { value: "none", label: "Decide later", picked: false },
];
const people: PickRow[] = [
  { id: "mike", title: "Mike Tan", line: "Free", checked: false },
  { id: "bo", title: "Bo Lind", line: "On a job now", tone: "warning", checked: false },
];
const everyone = (checked: boolean | null): PickRow => ({
  id: "all",
  title: checked === null ? "Nobody is free now" : "Everyone free",
  line: checked === null ? undefined : "Mike and Dani",
  icon: "users",
  checked,
});
const rest = { title: "Who gets it", choices, onChoose: nothing };

export const States: StoryObj = {
  render: () => (
    <div className="flex w-[512px] flex-col gap-5 bg-bg-page p-6 font-sans">
      <PickCard {...rest} aside="First to accept takes it">
        <PickRows rows={[everyone(true), ...people]} onPress={nothing} />
      </PickCard>
      <PickCard {...rest} aside="Bo is busy then" isAsideWarning>
        <PickRows rows={[everyone(false)]} onPress={nothing} />
        <PickRows
          label="Techs"
          rows={people.map((one) => ({ ...one, checked: true }))}
          onPress={nothing}
        />
      </PickCard>
      <PickCard
        {...rest}
        choices={choices.map((one) => ({ ...one, picked: one.value === "none" }))}
        aside="Waits in Needs you"
      >
        <PickRows rows={[everyone(null)]} onPress={nothing} />
        <PickPart>Invite a tech</PickPart>
      </PickCard>
    </div>
  ),
};
