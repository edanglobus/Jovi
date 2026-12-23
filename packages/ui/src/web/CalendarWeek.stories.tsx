// Web CalendarWeek with its DotLegend: the design's week (Figma 405:6825).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { type CalendarCard, CalendarWeek } from "./CalendarWeek";
import { DotLegend } from "./DotLegend";

const nothing = () => undefined;

const STATUS = {
  open: { words: "Needs a tech", tone: "warning" },
  accepted: { words: "Accepted", tone: "neutral" },
  onTheWay: { words: "On the way", tone: "info", hollow: true },
  arrived: { words: "Arrived", tone: "info" },
  done: { words: "Done", tone: "success" },
  canceled: { words: "Canceled", tone: "error" },
} as const;

const card = (
  title: string,
  time: string,
  status: keyof typeof STATUS,
  parts: Partial<CalendarCard> = {},
): CalendarCard => ({
  id: title,
  title,
  time,
  status: STATUS[status],
  look:
    status === "open" ? "open" : status === "done" || status === "canceled" ? "closed" : "taken",
  onOpen: nothing,
  ...(status === "accepted" && {
    move: { name: `Move ${title} to another tech`, onSelect: nothing },
  }),
  ...parts,
});

const DAYS = ["Mon", "Today", "Wed", "Thu", "Fri", "Sat", "Sun"].map((weekday, index) => ({
  id: `2026-12-${21 + index}`,
  weekday,
  date: String(21 + index),
  isToday: index === 1,
  onOpen: nothing,
}));

const meta: Meta = {
  title: "Web/CalendarWeek",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=405-6825",
  },
};
export default meta;

const Week: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-5 bg-bg-page p-6 font-sans">
      <CalendarWeek
        label="December 21 to 27"
        days={DAYS}
        rows={[
          {
            id: "none",
            name: "Needs a tech",
            line: "1 job",
            isPerson: false,
            days: [[], [card("Kevin Brooks", "3:00 PM", "open")], [], [], [], [], []],
          },
          {
            id: "dani",
            name: "Dani Reyes",
            line: "4 jobs",
            isPerson: true,
            days: [
              [card("Ana Lopez", "4:15 PM", "done")],
              [
                card("Sarah Miller", "10:30 AM", "done"),
                card("Omar Haddad", "5:15 PM", "accepted"),
              ],
              [card("Lakeside Dental Group", "9:00 AM", "accepted")],
              [],
              [],
              [],
              [],
            ],
          },
          {
            id: "carlos",
            name: "Carlos Mendez",
            line: "2 jobs",
            isPerson: true,
            days: [
              [card("Tom Becker", "11:00 AM", "canceled")],
              [
                card("Linda Park", "1:30 PM", "onTheWay", {
                  late: "late",
                  move: { name: "Move Linda Park to another tech", onSelect: nothing },
                }),
              ],
              [],
              [],
              [],
              [],
              [],
            ],
          },
        ]}
      />
      <DotLegend items={Object.values(STATUS)} />
    </div>
  ),
};

export const DesignWeek: StoryObj = Week;
export const DesignWeekSmallScreen: StoryObj = { ...Week, tags: ["small-screen"] };
