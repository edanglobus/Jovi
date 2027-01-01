import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { useEffect } from "react";
import { Appearance, View } from "react-native";
import { showLook, useColors } from "../look";
import { DayGrid, type DayGridJob } from "./DayGrid";

// react-native-web follows the browser and has no such call.
Appearance.setColorScheme ??= () => undefined;

const HOURS = ["8 AM", "9 AM", "10 AM", "11 AM", "12 PM", "1 PM", "2 PM", "3 PM", "4 PM", "5 PM"];

type Block = [
  title: string,
  line: string,
  color: DayGridJob["color"],
  start: number,
  minutes?: number,
];
const jobs = (...blocks: Block[]): DayGridJob[] =>
  blocks.map(([title, line, color, start, minutes = 60]) => ({
    ...{ id: title, title, line, color, start, minutes, lane: 0, of: 1 },
    label: `${title}, ${line}`,
    isOver: color === "done",
    onPress: () => undefined,
  }));

function Day({ look = "light", techs = 3 }: { look?: "light" | "dark"; techs?: number }) {
  useEffect(() => {
    showLook({ look, background: "servlex" });
    return () => showLook({ look: "light", background: "clean" });
  }, [look]);
  const { bg } = useColors();
  const people = [
    {
      id: "mike",
      name: "Mike",
      jobs: jobs(["Tom", "Car lockout", "done", 60, 48], ["Lucy", "Rekey", "arrived", 210]),
    },
    {
      id: "chris",
      name: "Chris",
      jobs: jobs(["Alice", "Lockout", "done", 0], ["Owen", "Lockout", "late", 225]),
    },
    {
      id: "dana",
      name: "Dana",
      jobs: jobs(["Harbor", "Lockout", "done", 90], ["Grace", "Lock change", "accepted", 300, 75]),
    },
    { id: "lee", name: "Lee", under: "Off", jobs: [] },
    { id: "you", name: "You", jobs: jobs(["Omar", "Rekey", "onTheWay", 240]) },
  ];
  return (
    <View style={{ height: 720, backgroundColor: bg.page }}>
      <DayGrid
        label="Technician"
        hours={HOURS}
        end="6 PM"
        opensAt={0}
        now={250}
        columns={[
          {
            id: "none",
            name: "No tech",
            color: "needsTech",
            jobs: jobs(["Nina", "Lockout", "needsTech", 375], ["Eva", "Rekey", "needsTech", 480]),
          },
          ...people.slice(0, techs),
        ]}
      />
    </View>
  );
}

const meta: Meta<typeof Day> = {
  title: "Phone/DayGrid",
  component: Day,
  parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof Day>;

export const Techs: Story = {};
export const Dark: Story = { args: { look: "dark" } };
/** More than fit: they go to the side. */
export const Many: Story = { args: { techs: 5 } };
